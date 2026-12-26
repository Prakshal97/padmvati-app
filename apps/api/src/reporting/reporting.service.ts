import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { type Prisma, Role } from '@padmavati/database';
import { CommissionService } from '../commission/commission.service';
import { calculateCommission, type CommissionRuleInput } from '../commission/index';
import { PrismaService } from '../prisma/prisma.service';
import type { ReportingTransactionsQueryDto } from './dto/reporting-transactions-query.dto';
import { getIstDayRange, IST_TIMEZONE, parseIstDate } from './ist-day.util';
import {
  REAL_SERVICE_TYPES,
  REPORTING_TRANSACTION_SELECT,
  type ServiceType,
} from './reporting.constants';

export interface ReportingOverviewResponse {
  date: string;
  timezone: typeof IST_TIMEZONE;
  totalRetailers: number;
  totalVerifiedRetailers: number;
  transactions: {
    totalCount: number;
    successfulCount: number;
  };
  totalTransactionVolumeInPaise: string;
  totalCommissionPaidInPaise: string;
  commissionBasis: 'RECOMPUTED_FROM_ACTIVE_RULES';
}

export interface ReportingTransactionItem {
  id: string;
  type: string;
  status: string;
  amountInPaise: string;
  description: string | null;
  createdAt: Date;
  retailer: {
    userId: string;
    name: string;
    phone: string;
    shopName: string | null;
  };
}

export interface ReportingTransactionsResponse {
  items: ReportingTransactionItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

@Injectable()
export class ReportingService {
  private readonly logger = new Logger(ReportingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
  ) {}

  async getOverview(): Promise<ReportingOverviewResponse> {
    const { start, end, dateString } = getIstDayRange();
    const realServiceList = [...REAL_SERVICE_TYPES];

    const [totalRetailers, totalVerifiedRetailers, totalCount, successfulRows] = await Promise.all([
      this.prisma.user.count({
        where: { role: Role.RETAILER },
      }),
      this.prisma.client.retailerProfile.count({
        where: {
          kycStatus: 'VERIFIED',
          user: { role: Role.RETAILER },
        },
      }),
      this.prisma.client.transaction.count({
        where: {
          type: { in: realServiceList },
          createdAt: { gte: start, lt: end },
        },
      }),
      this.prisma.client.transaction.findMany({
        where: {
          type: { in: realServiceList },
          status: 'SUCCESS',
          createdAt: { gte: start, lt: end },
        },
        select: {
          id: true,
          type: true,
          amountInPaise: true,
        },
      }),
    ]);

    const distinctTypes = Array.from(new Set(successfulRows.map((row) => row.type as ServiceType)));
    const activeRuleCache = new Map<ServiceType, CommissionRuleInput | null>();

    await Promise.all(
      distinctTypes.map(async (serviceType) => {
        const rule = await this.commissionService.getActiveRule(serviceType);
        activeRuleCache.set(serviceType, rule);
      }),
    );

    let totalVolume = 0n;
    let totalCommission = 0n;

    for (const row of successfulRows) {
      totalVolume += row.amountInPaise;

      const rule = activeRuleCache.get(row.type as ServiceType);
      if (!rule) {
        continue;
      }

      const amountAsNumber = Number(row.amountInPaise);
      if (!Number.isSafeInteger(amountAsNumber)) {
        this.logger.warn(
          `Skipping commission calculation for transaction ${row.id}: amountInPaise exceeds safe integer range`,
        );
        continue;
      }

      try {
        totalCommission += BigInt(calculateCommission(rule, amountAsNumber));
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to calculate commission for transaction ${row.id}: ${message}`);
      }
    }

    return {
      date: dateString,
      timezone: IST_TIMEZONE,
      totalRetailers,
      totalVerifiedRetailers,
      transactions: {
        totalCount,
        successfulCount: successfulRows.length,
      },
      totalTransactionVolumeInPaise: totalVolume.toString(),
      totalCommissionPaidInPaise: totalCommission.toString(),
      commissionBasis: 'RECOMPUTED_FROM_ACTIVE_RULES',
    };
  }

  async getTransactions(
    query: ReportingTransactionsQueryDto,
  ): Promise<ReportingTransactionsResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    let fromRange: { start: Date; end: Date } | undefined;
    let toRange: { start: Date; end: Date } | undefined;

    if (query.from !== undefined) {
      try {
        fromRange = parseIstDate(query.from);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Invalid from date';
        throw new BadRequestException(message);
      }
    }

    if (query.to !== undefined) {
      try {
        toRange = parseIstDate(query.to);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Invalid to date';
        throw new BadRequestException(message);
      }
    }

    if (fromRange && toRange && fromRange.start.getTime() > toRange.start.getTime()) {
      throw new BadRequestException('from date must not be after to date');
    }

    const where: Prisma.TransactionWhereInput = {};
    if (fromRange || toRange) {
      where.createdAt = {
        ...(fromRange ? { gte: fromRange.start } : {}),
        ...(toRange ? { lt: toRange.end } : {}),
      };
    }

    if (query.serviceType !== undefined) {
      where.type = query.serviceType;
    }

    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      this.prisma.client.transaction.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
        select: REPORTING_TRANSACTION_SELECT,
      }),
      this.prisma.client.transaction.count({ where }),
    ]);

    const items: ReportingTransactionItem[] = rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      amountInPaise: row.amountInPaise.toString(),
      description: row.description,
      createdAt: row.createdAt,
      retailer: {
        userId: row.wallet.user.id,
        name: row.wallet.user.name,
        phone: row.wallet.user.phone,
        shopName: row.wallet.user.retailerProfile?.shopName ?? null,
      },
    }));

    return {
      items,
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }
}
