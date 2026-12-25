import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import type {
  PostedLedgerTransaction,
  WalletTransactionStatus,
  WalletTransactionType,
} from '../ledger/ledger.service';

export interface WalletBalance {
  balanceInPaise: string;
  balanceInRupees: string;
}

export interface MockCreditResult extends PostedLedgerTransaction {
  balanceInRupees: string;
}

export interface AppliedWalletTransaction extends PostedLedgerTransaction {
  status: 'SUCCESS';
}

export interface TransactionHistoryItem {
  id: string;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amountInPaise: string;
  description: string | null;
  createdAt: Date;
}

export interface TransactionHistory {
  data: TransactionHistoryItem[];
  pagination: {
    currentPage: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
  };
}

function formatPaiseAsRupees(amountInPaise: bigint): string {
  const rupees = amountInPaise / 100n;
  const paise = (amountInPaise % 100n).toString().padStart(2, '0');
  return `${rupees}.${paise}`;
}

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerService: LedgerService,
  ) {}

  async getBalance(userId: string): Promise<WalletBalance> {
    const wallet = await this.prisma.client.wallet.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }

    const ledgerTotals = await this.prisma.client.ledgerEntry.aggregate({
      where: { walletId: wallet.id },
      _sum: { delta: true },
    });
    const balanceInPaise = ledgerTotals._sum.delta ?? 0n;

    return {
      balanceInPaise: balanceInPaise.toString(),
      balanceInRupees: formatPaiseAsRupees(balanceInPaise),
    };
  }

  async mockCredit(userId: string, amountInPaise: number): Promise<MockCreditResult> {
    const posted = await this.applyTransaction(
      userId,
      'MOCK_CREDIT',
      BigInt(amountInPaise),
      'CREDIT',
    );

    return {
      transactionId: posted.transactionId,
      amountInPaise: posted.amountInPaise,
      balanceInPaise: posted.balanceInPaise,
      balanceInRupees: formatPaiseAsRupees(BigInt(posted.balanceInPaise)),
    };
  }

  async applyTransaction(
    userId: string,
    type: WalletTransactionType,
    amountInPaise: bigint,
    direction: 'CREDIT' | 'DEBIT',
  ): Promise<AppliedWalletTransaction> {
    if (typeof amountInPaise !== 'bigint' || amountInPaise <= 0n) {
      throw new BadRequestException('amountInPaise must be a positive integer');
    }

    if (direction !== 'CREDIT' && direction !== 'DEBIT') {
      throw new BadRequestException('Invalid transaction direction');
    }

    try {
      const posted = await this.ledgerService.post({
        userId,
        type,
        status: 'SUCCESS',
        amountInPaise,
        direction,
        description:
          type === 'MOCK_CREDIT'
            ? 'Mock wallet credit for testing only'
            : `${direction === 'CREDIT' ? 'Credit' : 'Debit'}: ${type}`,
        action: type === 'MOCK_CREDIT' ? 'MOCK_CREDIT' : `${direction}_${type}`,
      });
      return { ...posted, status: 'SUCCESS' };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }

      this.logger.error(
        'Failed to apply wallet transaction',
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException('Unable to apply wallet transaction');
    }
  }

  async getTransactions(userId: string, page: number, limit: number): Promise<TransactionHistory> {
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) {
      throw new BadRequestException('Pagination values are out of range');
    }

    const wallet = await this.prisma.client.wallet.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }

    const where = { walletId: wallet.id };
    const [transactions, totalRecords] = await Promise.all([
      this.prisma.client.transaction.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
        select: {
          id: true,
          type: true,
          status: true,
          amountInPaise: true,
          description: true,
          createdAt: true,
        },
      }),
      this.prisma.client.transaction.count({ where }),
    ]);

    return {
      data: transactions.map((transaction) => ({
        ...transaction,
        amountInPaise: transaction.amountInPaise.toString(),
      })),
      pagination: {
        currentPage: page,
        pageSize: limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / limit),
      },
    };
  }
}
