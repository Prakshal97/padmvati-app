import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AppliedWalletTransaction } from './wallet.service';
import { WalletService } from './wallet.service';
import type { RechargeDto } from './dto/recharge.dto';
import type { BbpsDto } from './dto/bbps.dto';
import type { DmtDto } from './dto/dmt.dto';

export interface ServiceTransactionResponse {
  success: true;
  message: string;
  data: {
    transactionId: string;
    type: 'RECHARGE' | 'BBPS' | 'DMT';
    amountInPaise: number;
    status: AppliedWalletTransaction['status'];
    operator?: string;
    phoneNumber?: string;
    billerId?: string;
  };
}

@Injectable()
export class WalletServicesService {
  private readonly logger = new Logger(WalletServicesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
  ) {}

  async recharge(userId: string, dto: RechargeDto): Promise<ServiceTransactionResponse> {
    await this.requireVerifiedKyc(userId);
    const transaction = await this.walletService.applyTransaction(
      userId,
      'RECHARGE',
      BigInt(dto.amountInPaise),
      'DEBIT',
    );

    return {
      success: true,
      message: 'Recharge completed successfully',
      data: {
        transactionId: transaction.transactionId,
        type: 'RECHARGE',
        operator: dto.operator,
        phoneNumber: dto.phoneNumber,
        amountInPaise: dto.amountInPaise,
        status: transaction.status,
      },
    };
  }

  async payBbps(userId: string, dto: BbpsDto): Promise<ServiceTransactionResponse> {
    await this.requireVerifiedKyc(userId);
    const transaction = await this.walletService.applyTransaction(
      userId,
      'BBPS',
      BigInt(dto.amountInPaise),
      'DEBIT',
    );

    return {
      success: true,
      message: 'BBPS payment completed successfully',
      data: {
        transactionId: transaction.transactionId,
        type: 'BBPS',
        billerId: dto.billerId,
        amountInPaise: dto.amountInPaise,
        status: transaction.status,
      },
    };
  }

  async transferDmt(userId: string, dto: DmtDto): Promise<ServiceTransactionResponse> {
    await this.requireVerifiedKyc(userId);
    const transaction = await this.walletService.applyTransaction(
      userId,
      'DMT',
      BigInt(dto.amountInPaise),
      'DEBIT',
    );

    return {
      success: true,
      message: 'Money transfer completed successfully',
      data: {
        transactionId: transaction.transactionId,
        type: 'DMT',
        amountInPaise: dto.amountInPaise,
        status: transaction.status,
      },
    };
  }

  private async requireVerifiedKyc(userId: string): Promise<void> {
    let profiles: Array<{ kycStatus: string }>;
    try {
      profiles = await this.prisma.client.$queryRaw<Array<{ kycStatus: string }>>`
        SELECT "kycStatus"
        FROM "RetailerProfile"
        WHERE "userId" = ${userId}
        LIMIT 1
      `;
    } catch (error) {
      this.logger.error(
        'Unable to verify retailer KYC',
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException('Unable to verify retailer KYC');
    }

    if (profiles[0]?.kycStatus !== 'VERIFIED') {
      throw new ForbiddenException('Verified retailer KYC is required');
    }
  }
}
