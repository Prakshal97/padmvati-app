import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import type { PostedLedgerTransaction } from '../ledger/ledger.service';

export interface WalletBalance {
  balanceInPaise: string;
  balanceInRupees: string;
}

export interface MockCreditResult extends PostedLedgerTransaction {
  balanceInRupees: string;
}

function formatPaiseAsRupees(amountInPaise: bigint): string {
  const rupees = amountInPaise / 100n;
  const paise = (amountInPaise % 100n).toString().padStart(2, '0');
  return `${rupees}.${paise}`;
}

@Injectable()
export class WalletService {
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
    const posted = await this.ledgerService.post({
      userId,
      type: 'MOCK_CREDIT',
      status: 'SUCCESS',
      amountInPaise: BigInt(amountInPaise),
      direction: 'CREDIT',
      description: 'Mock wallet credit for testing only',
      action: 'MOCK_CREDIT',
    });

    return {
      ...posted,
      balanceInRupees: formatPaiseAsRupees(BigInt(posted.balanceInPaise)),
    };
  }
}
