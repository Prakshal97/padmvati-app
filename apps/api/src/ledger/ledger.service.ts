import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';

export type WalletTransactionType =
  Prisma.TransactionGetPayload<Prisma.TransactionDefaultArgs>['type'];

export type WalletTransactionStatus = 'INITIATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED';

export interface PostLedgerTransactionInput {
  userId: string;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amountInPaise: bigint;
  direction: 'CREDIT' | 'DEBIT';
  description?: string;
  action: string;
}

export interface PostedLedgerTransaction {
  transactionId: string;
  amountInPaise: string;
  balanceInPaise: string;
}

const MAX_TRANSACTION_ATTEMPTS = 10;

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async post(input: PostLedgerTransactionInput): Promise<PostedLedgerTransaction> {
    if (typeof input.amountInPaise !== 'bigint' || input.amountInPaise <= 0n) {
      throw new BadRequestException('amountInPaise must be a positive integer');
    }

    if (input.direction !== 'CREDIT' && input.direction !== 'DEBIT') {
      throw new BadRequestException('Invalid transaction direction');
    }

    const delta = input.direction === 'CREDIT' ? input.amountInPaise : -input.amountInPaise;

    for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      try {
        // Keep posting atomic and serialize ledger snapshots so concurrent debits cannot overdraw.
        return await this.prisma.client.$transaction(
          async (transactionClient) => {
            const wallet =
              input.direction === 'CREDIT'
                ? await transactionClient.wallet.upsert({
                    where: { userId: input.userId },
                    create: { user: { connect: { id: input.userId } } },
                    update: {},
                    select: { id: true },
                  })
                : await transactionClient.wallet.findUnique({
                    where: { userId: input.userId },
                    select: { id: true },
                  });

            if (!wallet) {
              throw new NotFoundException('Wallet not found');
            }

            const ledgerTotals = await transactionClient.ledgerEntry.aggregate({
              where: { walletId: wallet.id },
              _sum: { delta: true },
            });
            const currentBalance = ledgerTotals._sum.delta ?? 0n;
            const resultingBalance = currentBalance + delta;

            if (resultingBalance < 0n) {
              throw new BadRequestException('Insufficient wallet balance');
            }

            const transaction = await transactionClient.transaction.create({
              data: {
                walletId: wallet.id,
                type: input.type,
                status: input.status,
                amountInPaise: input.amountInPaise,
                description: input.description,
              },
              select: { id: true },
            });

            await transactionClient.ledgerEntry.create({
              data: {
                transactionId: transaction.id,
                walletId: wallet.id,
                delta,
                resultingBalance,
              },
            });

            await transactionClient.wallet.update({
              where: { id: wallet.id },
              data: { balanceInPaise: resultingBalance },
            });

            await transactionClient.activityLog.create({
              data: {
                walletId: wallet.id,
                transactionId: transaction.id,
                action: input.action,
                description: input.description ?? 'Wallet transaction posted',
              },
            });

            return {
              transactionId: transaction.id,
              amountInPaise: input.amountInPaise.toString(),
              balanceInPaise: resultingBalance.toString(),
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (!this.isSerializationConflict(error) || attempt === MAX_TRANSACTION_ATTEMPTS) {
          throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 10, 100)));
      }
    }

    throw new Error('Ledger transaction retry loop exited unexpectedly');
  }

  private isSerializationConflict(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
  }
}
