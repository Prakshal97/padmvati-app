import { BadRequestException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Prisma } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from './ledger.service';

describe('LedgerService', () => {
  let service: LedgerService;

  const tx = {
    wallet: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    ledgerEntry: {
      aggregate: jest.fn(),
      create: jest.fn(),
    },
    transaction: {
      create: jest.fn(),
    },
    activityLog: {
      create: jest.fn(),
    },
  };
  const prismaTransaction = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();
    tx.wallet.upsert.mockResolvedValue({ id: 'wallet-1' });
    tx.wallet.findUnique.mockResolvedValue({ id: 'wallet-1' });
    tx.ledgerEntry.aggregate.mockResolvedValue({ _sum: { delta: 250n } });
    tx.transaction.create.mockResolvedValue({ id: 'transaction-1' });
    tx.ledgerEntry.create.mockResolvedValue({});
    tx.wallet.update.mockResolvedValue({});
    tx.activityLog.create.mockResolvedValue({});
    prismaTransaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LedgerService,
        {
          provide: PrismaService,
          useValue: {
            client: {
              $transaction: prismaTransaction,
            },
          },
        },
      ],
    }).compile();

    service = module.get<LedgerService>(LedgerService);
  });

  it('creates transaction, ledger, balance, and activity atomically from ledger totals', async () => {
    const result = await service.post({
      userId: 'user-1',
      type: 'MOCK_CREDIT',
      status: 'SUCCESS',
      amountInPaise: 125n,
      direction: 'CREDIT',
      description: 'Mock credit',
      action: 'MOCK_CREDIT',
    });

    expect(result).toEqual({
      transactionId: 'transaction-1',
      amountInPaise: '125',
      balanceInPaise: '375',
    });
    expect(prismaTransaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
    expect(tx.transaction.create).toHaveBeenCalledWith({
      data: {
        walletId: 'wallet-1',
        type: 'MOCK_CREDIT',
        status: 'SUCCESS',
        amountInPaise: 125n,
        description: 'Mock credit',
      },
      select: { id: true },
    });
    expect(tx.ledgerEntry.create).toHaveBeenCalledWith({
      data: {
        transactionId: 'transaction-1',
        walletId: 'wallet-1',
        delta: 125n,
        resultingBalance: 375n,
      },
    });
    expect(tx.wallet.update).toHaveBeenCalledWith({
      where: { id: 'wallet-1' },
      data: { balanceInPaise: 375n },
    });
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        walletId: 'wallet-1',
        transactionId: 'transaction-1',
        action: 'MOCK_CREDIT',
        description: 'Mock credit',
      },
    });
    expect(tx.transaction.create.mock.invocationCallOrder[0]).toBeLessThan(
      tx.ledgerEntry.create.mock.invocationCallOrder[0],
    );
    expect(tx.ledgerEntry.create.mock.invocationCallOrder[0]).toBeLessThan(
      tx.wallet.update.mock.invocationCallOrder[0],
    );
    expect(tx.wallet.update.mock.invocationCallOrder[0]).toBeLessThan(
      tx.activityLog.create.mock.invocationCallOrder[0],
    );
  });

  it('rejects non-positive amounts and debits exceeding the ledger balance', async () => {
    await expect(
      service.post({
        userId: 'user-1',
        type: 'DMT',
        status: 'SUCCESS',
        amountInPaise: 0n,
        direction: 'DEBIT',
        action: 'DMT',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prismaTransaction).not.toHaveBeenCalled();

    await expect(
      service.post({
        userId: 'user-1',
        type: 'DMT',
        status: 'SUCCESS',
        amountInPaise: 251n,
        direction: 'DEBIT',
        action: 'DMT',
      }),
    ).rejects.toThrow(new BadRequestException('Insufficient wallet balance'));
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('posts a debit with a negative ledger delta and the reduced resulting balance', async () => {
    const result = await service.post({
      userId: 'user-1',
      type: 'DMT',
      status: 'SUCCESS',
      amountInPaise: 125n,
      direction: 'DEBIT',
      action: 'DEBIT_DMT',
    });

    expect(result.balanceInPaise).toBe('125');
    expect(tx.ledgerEntry.create).toHaveBeenCalledWith({
      data: {
        transactionId: 'transaction-1',
        walletId: 'wallet-1',
        delta: -125n,
        resultingBalance: 125n,
      },
    });
    expect(tx.wallet.update).toHaveBeenCalledWith({
      where: { id: 'wallet-1' },
      data: { balanceInPaise: 125n },
    });
  });

  it('propagates a pipeline failure from the atomic transaction', async () => {
    const state = {
      balance: 250n,
      transactionIds: [] as string[],
      ledgerDeltas: [] as bigint[],
      activityIds: [] as string[],
    };
    tx.ledgerEntry.aggregate.mockImplementation(async () => ({
      _sum: { delta: state.ledgerDeltas.reduce((sum, delta) => sum + delta, 250n) },
    }));
    tx.transaction.create.mockImplementation(async () => {
      state.transactionIds.push('transaction-1');
      return { id: 'transaction-1' };
    });
    tx.ledgerEntry.create.mockImplementation(async ({ data }) => {
      state.ledgerDeltas.push(data.delta);
      return {};
    });
    tx.wallet.update.mockImplementation(async ({ data }) => {
      state.balance = data.balanceInPaise;
      return {};
    });
    tx.activityLog.create.mockRejectedValueOnce(new Error('activity log failed'));
    prismaTransaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => {
        const snapshot = structuredClone(state);
        try {
          return await callback(tx);
        } catch (error) {
          Object.assign(state, snapshot);
          throw error;
        }
      },
    );

    await expect(
      service.post({
        userId: 'user-1',
        type: 'MOCK_CREDIT',
        status: 'SUCCESS',
        amountInPaise: 100n,
        direction: 'CREDIT',
        action: 'MOCK_CREDIT',
      }),
    ).rejects.toThrow('activity log failed');

    expect(prismaTransaction).toHaveBeenCalledTimes(1);
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
    expect(tx.ledgerEntry.create).toHaveBeenCalledTimes(1);
    expect(tx.wallet.update).toHaveBeenCalledTimes(1);
    expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
    expect(state).toEqual({
      balance: 250n,
      transactionIds: [],
      ledgerDeltas: [],
      activityIds: [],
    });
  });

  it('retries PostgreSQL serialization conflicts', async () => {
    const serializationError = new Prisma.PrismaClientKnownRequestError('serialization conflict', {
      code: 'P2034',
      clientVersion: 'test',
    });
    prismaTransaction
      .mockRejectedValueOnce(serializationError)
      .mockImplementationOnce(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      );

    await expect(
      service.post({
        userId: 'user-1',
        type: 'MOCK_CREDIT',
        status: 'SUCCESS',
        amountInPaise: 100n,
        direction: 'CREDIT',
        action: 'MOCK_CREDIT',
      }),
    ).resolves.toMatchObject({ balanceInPaise: '350' });
    expect(prismaTransaction).toHaveBeenCalledTimes(2);
  });
});
