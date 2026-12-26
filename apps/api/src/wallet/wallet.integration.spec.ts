import { ValidationPipe } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Role, type User } from '@padmavati/database';
import type { INestApplication } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { WalletModule } from './wallet.module';
import { WalletService } from './wallet.service';

const integrationDescribe = process.env.WALLET_INTEGRATION_TESTS === '1' ? describe : describe.skip;

interface WalletApiResult {
  transactionId?: string;
  amountInPaise?: string;
  balanceInPaise: string;
  balanceInRupees: string;
}

interface TransactionHistoryResult {
  data: Array<{
    id: string;
    type: string;
    status: string;
    amountInPaise: string;
    description: string | null;
    createdAt: string;
  }>;
  pagination: {
    currentPage: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
  };
}

interface WalletStatementResult {
  summary: {
    totalCreditsInPaise: string;
    totalDebitsInPaise: string;
    netChangeInPaise: string;
  };
  transactions: Array<{
    id: string;
    type: string;
    status: string;
    direction: 'CREDIT' | 'DEBIT';
    amountInPaise: string;
    createdAt: string;
  }>;
  period: { from: string; to: string };
}

const SERVICE_CASES = [
  {
    path: 'recharge',
    type: 'RECHARGE',
    amountInPaise: 1000,
    body: {
      operator: 'Jio',
      phoneNumber: '9876543210',
      amountInPaise: 1000,
    },
    responseFields: { operator: 'Jio', phoneNumber: '9876543210' },
  },
  {
    path: 'bbps',
    type: 'BBPS',
    amountInPaise: 1200,
    body: { billerId: 'ELECTRICITY_001', amountInPaise: 1200 },
    responseFields: { billerId: 'ELECTRICITY_001' },
  },
  {
    path: 'dmt',
    type: 'DMT',
    amountInPaise: 1500,
    body: {
      beneficiaryAccountNumber: '123456789012',
      beneficiaryIfsc: 'HDFC0001234',
      amountInPaise: 1500,
    },
    responseFields: {},
  },
] as const;

integrationDescribe('Wallet API integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let ledgerService: LedgerService;
  let walletService: WalletService;
  let baseUrl: string;
  const testUsers: User[] = [];

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: path.resolve(__dirname, '../../../../.env'),
        }),
        PrismaModule,
        AuthModule,
        WalletModule,
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
    ledgerService = app.get(LedgerService);
    walletService = app.get(WalletService);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(async () => {
    for (const user of testUsers.splice(0)) {
      const wallet = await prisma.client.wallet.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });

      if (wallet) {
        await prisma.client.activityLog.deleteMany({ where: { walletId: wallet.id } });
        await prisma.client.ledgerEntry.deleteMany({ where: { walletId: wallet.id } });
        await prisma.client.transaction.deleteMany({ where: { walletId: wallet.id } });
        await prisma.client.wallet.delete({ where: { id: wallet.id } });
      }

      await prisma.client.$executeRaw`
        DELETE FROM "RetailerProfile"
        WHERE "userId" = ${user.id}
      `;
      await prisma.client.user.delete({ where: { id: user.id } });
    }
  });

  async function createAuthenticatedUser(): Promise<{ user: User; token: string }> {
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1_000_000)}`.slice(-10);
    const user = await prisma.client.user.create({
      data: {
        phone: suffix,
        name: `Wallet integration ${suffix}`,
        role: Role.RETAILER,
      },
    });
    testUsers.push(user);

    const token = await jwtService.signAsync({
      sub: user.id,
      phone: user.phone,
      role: user.role,
    });

    return { user, token };
  }

  async function createVerifiedRetailer(): Promise<{ user: User; token: string }> {
    const authenticatedUser = await createAuthenticatedUser();
    await prisma.client.$executeRaw`
      INSERT INTO "RetailerProfile"
        ("id", "userId", "shopName", "address", "kycStatus", "createdAt", "updatedAt")
      VALUES
        (${randomUUID()}, ${authenticatedUser.user.id}, 'Integration Retailer',
         'Test address', 'VERIFIED'::"KycStatus", NOW(), NOW())
    `;
    return authenticatedUser;
  }

  async function postService(
    path: string,
    token: string | undefined,
    body: unknown,
  ): Promise<Response> {
    return fetch(`${baseUrl}/services/${path}`, {
      method: 'POST',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  }

  it('rejects unauthenticated balance and credit requests', async () => {
    const balanceResponse = await fetch(`${baseUrl}/wallet/me/balance`);
    const creditResponse = await fetch(`${baseUrl}/wallet/me/mock-credit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amountInPaise: 100 }),
    });
    const transactionsResponse = await fetch(`${baseUrl}/wallet/me/transactions`);
    const statementResponse = await fetch(
      `${baseUrl}/wallet/me/statement?from=2026-12-01&to=2026-12-02`,
    );

    expect(balanceResponse.status).toBe(401);
    expect(creditResponse.status).toBe(401);
    expect(transactionsResponse.status).toBe(401);
    expect(statementResponse.status).toBe(401);
  });

  it('rejects unauthenticated AEPS requests', async () => {
    const response = await fetch(`${baseUrl}/services/aeps`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ operation: 'MINI_STATEMENT' }),
    });

    expect(response.status).toBe(401);
  });

  it('validates AEPS operation and withdrawal amount', async () => {
    const { token } = await createAuthenticatedUser();
    const invalidBodies = [
      {},
      { operation: 'UNKNOWN' },
      { operation: 'WITHDRAWAL' },
      { operation: 'WITHDRAWAL', amountInPaise: 0 },
      { operation: 'WITHDRAWAL', amountInPaise: -1 },
      { operation: 'WITHDRAWAL', amountInPaise: 1.5 },
      { operation: 'WITHDRAWAL', amountInPaise: 10_000_001 },
    ];

    for (const body of invalidBodies) {
      const response = await fetch(`${baseUrl}/services/aeps`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
    }
  });

  it('allows verified AEPS withdrawal and records the debit in wallet history', async () => {
    const { user, token } = await createVerifiedRetailer();
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 100_000n, 'CREDIT');

    const response = await fetch(`${baseUrl}/services/aeps`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ operation: 'WITHDRAWAL', amountInPaise: 50_000 }),
    });
    const result = (await response.json()) as {
      data: { transactionId: string; type: string; amountInPaise: number; status: string };
    };
    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const ledgerEntry = await prisma.client.ledgerEntry.findUniqueOrThrow({
      where: { transactionId: result.data.transactionId },
    });
    const historyResponse = await fetch(`${baseUrl}/wallet/me/transactions`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const history = (await historyResponse.json()) as TransactionHistoryResult;

    expect(response.status).toBe(201);
    expect(result.data).toMatchObject({
      transactionId: expect.any(String),
      type: 'AEPS',
      amountInPaise: 50_000,
      status: 'SUCCESS',
    });
    expect(wallet.balanceInPaise).toBe(50_000n);
    expect(ledgerEntry.delta).toBe(-50_000n);
    expect(ledgerEntry.resultingBalance).toBe(50_000n);
    expect(history.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: result.data.transactionId,
          type: 'AEPS',
          amountInPaise: '50000',
        }),
      ]),
    );
  });

  it.each([
    { profile: 'missing' },
    { profile: 'pending', kycStatus: 'PENDING' },
    { profile: 'rejected', kycStatus: 'REJECTED' },
  ])('rejects AEPS withdrawal when KYC is $profile', async ({ kycStatus }) => {
    const { user, token } = await createAuthenticatedUser();
    if (kycStatus) {
      await prisma.client.$executeRaw`
        INSERT INTO "RetailerProfile"
          ("id", "userId", "shopName", "address", "kycStatus", "createdAt", "updatedAt")
        VALUES
          (${randomUUID()}, ${user.id}, 'Test Retailer', 'Test address',
           ${kycStatus}::"KycStatus", NOW(), NOW())
      `;
    }
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 1000n, 'CREDIT');

    const response = await fetch(`${baseUrl}/services/aeps`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ operation: 'WITHDRAWAL', amountInPaise: 500 }),
    });
    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });

    expect(response.status).toBe(403);
    await expect(prisma.client.transaction.count({ where: { walletId: wallet.id } })).resolves.toBe(
      1,
    );
    await expect(
      prisma.client.ledgerEntry.aggregate({
        where: { walletId: wallet.id },
        _sum: { delta: true },
      }),
    ).resolves.toMatchObject({ _sum: { delta: 1000n } });
    await expect(prisma.client.activityLog.count({ where: { walletId: wallet.id } })).resolves.toBe(
      1,
    );
  });

  it('rejects AEPS withdrawal exceeding balance without creating records', async () => {
    const { user, token } = await createVerifiedRetailer();
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 1000n, 'CREDIT');

    const response = await fetch(`${baseUrl}/services/aeps`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ operation: 'WITHDRAWAL', amountInPaise: 1001 }),
    });
    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });

    expect(response.status).toBe(400);
    await expect(prisma.client.transaction.count({ where: { walletId: wallet.id } })).resolves.toBe(
      1,
    );
    await expect(
      prisma.client.ledgerEntry.aggregate({
        where: { walletId: wallet.id },
        _sum: { delta: true },
      }),
    ).resolves.toMatchObject({ _sum: { delta: 1000n } });
    await expect(prisma.client.activityLog.count({ where: { walletId: wallet.id } })).resolves.toBe(
      1,
    );
  });

  it.each([
    {
      operation: 'BALANCE_ENQUIRY',
      expected: { balanceInPaise: '2500', balanceInRupees: '25.00' },
    },
    {
      operation: 'MINI_STATEMENT',
      expected: { transactions: [] },
    },
  ])('does not post financial records for AEPS $operation', async ({ operation, expected }) => {
    const { user, token } = await createAuthenticatedUser();
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 2500n, 'CREDIT');
    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const transactionsBefore = await prisma.client.transaction.count({
      where: { walletId: wallet.id },
    });
    const ledgerBefore = await prisma.client.ledgerEntry.count({ where: { walletId: wallet.id } });

    const response = await fetch(`${baseUrl}/services/aeps`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ operation }),
    });
    const result = (await response.json()) as {
      success: boolean;
      data: Record<string, unknown>;
    };

    expect(response.status).toBe(201);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ operation, simulated: true, ...expected });
    await expect(prisma.client.transaction.count({ where: { walletId: wallet.id } })).resolves.toBe(
      transactionsBefore,
    );
    await expect(prisma.client.ledgerEntry.count({ where: { walletId: wallet.id } })).resolves.toBe(
      ledgerBefore,
    );
    await expect(
      prisma.client.wallet.findUniqueOrThrow({ where: { id: wallet.id } }),
    ).resolves.toMatchObject({ balanceInPaise: 2500n });
  });

  it.each(SERVICE_CASES)('rejects unauthenticated $path requests', async (serviceCase) => {
    const response = await postService(serviceCase.path, undefined, serviceCase.body);
    expect(response.status).toBe(401);
  });

  it.each(SERVICE_CASES)(
    'rejects $path without a retailer profile and performs no debit',
    async (serviceCase) => {
      const { user, token } = await createAuthenticatedUser();
      await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 5000n, 'CREDIT');

      const response = await postService(serviceCase.path, token, serviceCase.body);
      const wallet = await prisma.client.wallet.findUniqueOrThrow({
        where: { userId: user.id },
      });

      expect(response.status).toBe(403);
      await expect(
        prisma.client.transaction.count({ where: { walletId: wallet.id } }),
      ).resolves.toBe(1);
      await expect(
        prisma.client.ledgerEntry.aggregate({
          where: { walletId: wallet.id },
          _sum: { delta: true },
        }),
      ).resolves.toMatchObject({ _sum: { delta: 5000n } });
      await expect(
        prisma.client.activityLog.count({ where: { walletId: wallet.id } }),
      ).resolves.toBe(1);
    },
  );

  it.each(SERVICE_CASES)(
    'rejects $path with pending KYC and performs no debit',
    async (serviceCase) => {
      const { user, token } = await createAuthenticatedUser();
      await prisma.client.$executeRaw`
        INSERT INTO "RetailerProfile"
          ("id", "userId", "shopName", "address", "kycStatus", "createdAt", "updatedAt")
        VALUES
          (${randomUUID()}, ${user.id}, 'Pending Retailer',
           'Test address', 'PENDING'::"KycStatus", NOW(), NOW())
      `;
      await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 5000n, 'CREDIT');

      const response = await postService(serviceCase.path, token, serviceCase.body);
      const wallet = await prisma.client.wallet.findUniqueOrThrow({
        where: { userId: user.id },
      });

      expect(response.status).toBe(403);
      await expect(
        prisma.client.transaction.count({ where: { walletId: wallet.id } }),
      ).resolves.toBe(1);
      await expect(
        prisma.client.ledgerEntry.aggregate({
          where: { walletId: wallet.id },
          _sum: { delta: true },
        }),
      ).resolves.toMatchObject({ _sum: { delta: 5000n } });
      await expect(
        prisma.client.activityLog.count({ where: { walletId: wallet.id } }),
      ).resolves.toBe(1);
    },
  );

  it.each(SERVICE_CASES)(
    'processes $path through the shared debit pipeline for verified KYC',
    async (serviceCase) => {
      const { user, token } = await createVerifiedRetailer();
      await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 5000n, 'CREDIT');

      const response = await postService(serviceCase.path, token, serviceCase.body);
      const result = (await response.json()) as {
        success: boolean;
        message: string;
        data: {
          transactionId: string;
          type: string;
          amountInPaise: number;
          status: string;
          operator?: string;
          phoneNumber?: string;
          billerId?: string;
        };
      };
      const wallet = await prisma.client.wallet.findUniqueOrThrow({
        where: { userId: user.id },
      });
      const transaction = await prisma.client.transaction.findUniqueOrThrow({
        where: { id: result.data.transactionId },
      });
      const ledgerEntry = await prisma.client.ledgerEntry.findUniqueOrThrow({
        where: { transactionId: transaction.id },
      });
      const activity = await prisma.client.activityLog.findFirstOrThrow({
        where: { transactionId: transaction.id },
      });
      const historyResponse = await fetch(`${baseUrl}/wallet/me/transactions`, {
        headers: { authorization: `Bearer ${token}` },
      });
      const history = (await historyResponse.json()) as TransactionHistoryResult;

      expect(response.status).toBe(201);
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({
        transactionId: transaction.id,
        type: serviceCase.type,
        amountInPaise: serviceCase.amountInPaise,
        status: 'SUCCESS',
        ...serviceCase.responseFields,
      });
      expect(transaction.type).toBe(serviceCase.type);
      expect(transaction.amountInPaise).toBe(BigInt(serviceCase.amountInPaise));
      expect(ledgerEntry.delta).toBe(-BigInt(serviceCase.amountInPaise));
      expect(ledgerEntry.resultingBalance).toBe(5000n - BigInt(serviceCase.amountInPaise));
      expect(wallet.balanceInPaise).toBe(ledgerEntry.resultingBalance);
      expect(activity.action).toBe(`DEBIT_${serviceCase.type}`);
      expect(historyResponse.status).toBe(200);
      expect(history.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: transaction.id,
            type: serviceCase.type,
            amountInPaise: String(serviceCase.amountInPaise),
            status: 'SUCCESS',
          }),
        ]),
      );
    },
  );

  it.each(SERVICE_CASES)(
    'rejects $path overdraw without partial transaction records',
    async (serviceCase) => {
      const { user, token } = await createVerifiedRetailer();
      await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 1000n, 'CREDIT');

      const response = await postService(serviceCase.path, token, {
        ...serviceCase.body,
        amountInPaise: 1001,
      });
      const wallet = await prisma.client.wallet.findUniqueOrThrow({
        where: { userId: user.id },
      });

      expect(response.status).toBe(400);
      await expect(
        prisma.client.transaction.count({ where: { walletId: wallet.id } }),
      ).resolves.toBe(1);
      await expect(
        prisma.client.ledgerEntry.aggregate({
          where: { walletId: wallet.id },
          _sum: { delta: true },
        }),
      ).resolves.toMatchObject({ _sum: { delta: 1000n } });
      await expect(
        prisma.client.activityLog.count({ where: { walletId: wallet.id } }),
      ).resolves.toBe(1);
    },
  );

  it.each([
    {
      path: 'recharge',
      body: { operator: '', phoneNumber: '12345', amountInPaise: 0 },
    },
    {
      path: 'recharge',
      body: { phoneNumber: '9876543210', amountInPaise: -1 },
    },
    { path: 'bbps', body: { billerId: '', amountInPaise: 1 } },
    { path: 'bbps', body: { billerId: 'BILLER', amountInPaise: -1 } },
    {
      path: 'dmt',
      body: {
        beneficiaryAccountNumber: '12345',
        beneficiaryIfsc: 'INVALID',
        amountInPaise: 1,
      },
    },
    {
      path: 'dmt',
      body: {
        beneficiaryAccountNumber: '123456789',
        beneficiaryIfsc: 'HDFC0001234',
        amountInPaise: 0,
      },
    },
  ])('rejects invalid $path request fields before creating a transaction', async (testCase) => {
    const { user, token } = await createVerifiedRetailer();
    const response = await postService(testCase.path, token, testCase.body);

    expect(response.status).toBe(400);
    await expect(
      prisma.client.wallet.findUnique({ where: { userId: user.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.client.transaction.count({ where: { wallet: { is: { userId: user.id } } } }),
    ).resolves.toBe(0);
  });

  it('returns 404 for an authenticated user without a wallet', async () => {
    const { token } = await createAuthenticatedUser();
    const response = await fetch(`${baseUrl}/wallet/me/balance`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const historyResponse = await fetch(`${baseUrl}/wallet/me/transactions`, {
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(404);
    expect(historyResponse.status).toBe(404);
  });

  it('posts the four-step mock-credit pipeline and returns exact paise and rupees', async () => {
    const { user, token } = await createAuthenticatedUser();
    const response = await fetch(`${baseUrl}/wallet/me/mock-credit`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ amountInPaise: 12345 }),
    });
    const result = (await response.json()) as WalletApiResult;
    const balanceResponse = await fetch(`${baseUrl}/wallet/me/balance`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const balance = (await balanceResponse.json()) as WalletApiResult;

    expect(response.status).toBe(201);
    expect(result).toMatchObject({
      amountInPaise: '12345',
      balanceInPaise: '12345',
      balanceInRupees: '123.45',
    });
    expect(balanceResponse.status).toBe(200);
    expect(balance).toEqual({
      balanceInPaise: '12345',
      balanceInRupees: '123.45',
    });

    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const transactions = await prisma.client.transaction.findMany({
      where: { walletId: wallet.id },
    });
    const entries = await prisma.client.ledgerEntry.findMany({
      where: { walletId: wallet.id },
    });
    const activityLogs = await prisma.client.activityLog.findMany({
      where: { walletId: wallet.id },
    });

    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      id: result.transactionId,
      type: 'MOCK_CREDIT',
      status: 'SUCCESS',
      amountInPaise: 12345n,
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      transactionId: result.transactionId,
      delta: 12345n,
      resultingBalance: 12345n,
    });
    expect(activityLogs).toHaveLength(1);
    expect(activityLogs[0]).toMatchObject({
      transactionId: result.transactionId,
      action: 'MOCK_CREDIT',
    });
    expect(wallet.balanceInPaise).toBe(entries.reduce((sum, entry) => sum + entry.delta, 0n));
  });

  it.each([0, -1, 1.5, 10_000_001])('rejects invalid mock-credit amount %s', async (amount) => {
    const { user, token } = await createAuthenticatedUser();
    const response = await fetch(`${baseUrl}/wallet/me/mock-credit`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ amountInPaise: amount }),
    });

    expect(response.status).toBe(400);
    expect(await prisma.client.wallet.findUnique({ where: { userId: user.id } })).toBeNull();
  });

  it('uses the authenticated user ID rather than a client-supplied user ID', async () => {
    const first = await createAuthenticatedUser();
    const second = await createAuthenticatedUser();
    const creditResponse = await fetch(`${baseUrl}/wallet/me/mock-credit`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${first.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ amountInPaise: 500, userId: second.user.id }),
    });
    const secondBalance = await fetch(`${baseUrl}/wallet/me/balance`, {
      headers: { authorization: `Bearer ${second.token}` },
    });

    expect(creditResponse.status).toBe(201);
    expect(secondBalance.status).toBe(404);
    await expect(
      prisma.client.wallet.findUnique({ where: { userId: second.user.id } }),
    ).resolves.toBeNull();
  });

  it('returns the authenticated user transaction history in descending order with pagination', async () => {
    const first = await createAuthenticatedUser();
    const second = await createAuthenticatedUser();
    await walletService.applyTransaction(first.user.id, 'MOCK_CREDIT', 100n, 'CREDIT');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await walletService.applyTransaction(first.user.id, 'MOCK_CREDIT', 200n, 'CREDIT');
    await walletService.applyTransaction(second.user.id, 'MOCK_CREDIT', 900n, 'CREDIT');

    const pageOneResponse = await fetch(`${baseUrl}/wallet/me/transactions?page=1&limit=1`, {
      headers: { authorization: `Bearer ${first.token}` },
    });
    const pageOne = (await pageOneResponse.json()) as TransactionHistoryResult;
    const pageTwoResponse = await fetch(`${baseUrl}/wallet/me/transactions?page=2&limit=1`, {
      headers: { authorization: `Bearer ${first.token}` },
    });
    const pageTwo = (await pageTwoResponse.json()) as TransactionHistoryResult;
    const defaultResponse = await fetch(`${baseUrl}/wallet/me/transactions`, {
      headers: { authorization: `Bearer ${first.token}` },
    });
    const defaultPage = (await defaultResponse.json()) as TransactionHistoryResult;

    expect(pageOneResponse.status).toBe(200);
    expect(pageOne.data).toHaveLength(1);
    expect(pageOne.data[0].amountInPaise).toBe('200');
    expect(pageOne.pagination).toEqual({
      currentPage: 1,
      pageSize: 1,
      totalRecords: 2,
      totalPages: 2,
    });
    expect(pageTwoResponse.status).toBe(200);
    expect(pageTwo.data).toHaveLength(1);
    expect(pageTwo.data[0].amountInPaise).toBe('100');
    expect(pageTwo.pagination.currentPage).toBe(2);
    expect(pageTwo.pagination.totalRecords).toBe(2);
    expect(defaultPage.data).toHaveLength(2);
    expect(defaultPage.pagination).toEqual({
      currentPage: 1,
      pageSize: 10,
      totalRecords: 2,
      totalPages: 1,
    });
  });

  it('returns an authenticated-user statement with inclusive UTC date boundaries and correct totals', async () => {
    const first = await createAuthenticatedUser();
    const second = await createAuthenticatedUser();
    const credit = await walletService.applyTransaction(
      first.user.id,
      'MOCK_CREDIT',
      10_000n,
      'CREDIT',
    );
    const debit = await walletService.applyTransaction(first.user.id, 'DMT', 2000n, 'DEBIT');
    const outsideRange = await walletService.applyTransaction(
      first.user.id,
      'MOCK_CREDIT',
      3000n,
      'CREDIT',
    );
    const otherUserCredit = await walletService.applyTransaction(
      second.user.id,
      'MOCK_CREDIT',
      9000n,
      'CREDIT',
    );

    await prisma.client.transaction.update({
      where: { id: credit.transactionId },
      data: { createdAt: new Date('2026-12-01T00:00:00.000Z') },
    });
    await prisma.client.transaction.update({
      where: { id: debit.transactionId },
      data: { createdAt: new Date('2026-12-02T23:59:59.999Z') },
    });
    await prisma.client.transaction.update({
      where: { id: outsideRange.transactionId },
      data: { createdAt: new Date('2026-12-03T00:00:00.000Z') },
    });
    await prisma.client.transaction.update({
      where: { id: otherUserCredit.transactionId },
      data: { createdAt: new Date('2026-12-02T12:00:00.000Z') },
    });

    const response = await fetch(`${baseUrl}/wallet/me/statement?from=2026-12-01&to=2026-12-02`, {
      headers: { authorization: `Bearer ${first.token}` },
    });
    const statement = (await response.json()) as WalletStatementResult;

    expect(response.status).toBe(200);
    expect(statement.summary).toEqual({
      totalCreditsInPaise: '10000',
      totalDebitsInPaise: '2000',
      netChangeInPaise: '8000',
    });
    expect(statement.period).toEqual({ from: '2026-12-01', to: '2026-12-02' });
    expect(statement.transactions).toHaveLength(2);
    expect(statement.transactions.map((transaction) => transaction.id)).toEqual([
      debit.transactionId,
      credit.transactionId,
    ]);
    expect(statement.transactions.map((transaction) => transaction.direction)).toEqual([
      'DEBIT',
      'CREDIT',
    ]);
    expect(statement.transactions.map((transaction) => transaction.id)).not.toContain(
      outsideRange.transactionId,
    );
    expect(statement.transactions.map((transaction) => transaction.id)).not.toContain(
      otherUserCredit.transactionId,
    );
  });

  it('returns zero totals and no transactions for an empty statement date range', async () => {
    const { user, token } = await createAuthenticatedUser();
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 100n, 'CREDIT');

    const response = await fetch(`${baseUrl}/wallet/me/statement?from=2026-12-01&to=2026-12-02`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const statement = (await response.json()) as WalletStatementResult;

    expect(response.status).toBe(200);
    expect(statement.summary).toEqual({
      totalCreditsInPaise: '0',
      totalDebitsInPaise: '0',
      netChangeInPaise: '0',
    });
    expect(statement.transactions).toEqual([]);
  });

  it.each([
    'from=not-a-date&to=2026-12-02',
    'from=2026-02-30&to=2026-12-02',
    'from=2026-12-03&to=2026-12-02',
    'from=2026-12-01',
  ])('rejects invalid wallet statement query %s', async (query) => {
    const { token } = await createAuthenticatedUser();
    const response = await fetch(`${baseUrl}/wallet/me/statement?${query}`, {
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(400);
  });

  it.each(['page=0', 'page=1.5', 'page=abc', 'limit=0', 'limit=101'])(
    'rejects invalid transaction-history pagination: %s',
    async (query) => {
      const { token } = await createAuthenticatedUser();
      const response = await fetch(`${baseUrl}/wallet/me/transactions?${query}`, {
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.status).toBe(400);
    },
  );

  it('applies a debit through the shared service and rejects overdraw without writes', async () => {
    const { user } = await createAuthenticatedUser();
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 1000n, 'CREDIT');

    const debit = await walletService.applyTransaction(user.id, 'DMT', 300n, 'DEBIT');
    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const debitEntry = await prisma.client.ledgerEntry.findUniqueOrThrow({
      where: { transactionId: debit.transactionId },
    });
    const transactionCountBeforeOverdraw = await prisma.client.transaction.count({
      where: { walletId: wallet.id },
    });

    expect(debitEntry.delta).toBe(-300n);
    expect(debitEntry.resultingBalance).toBe(700n);
    expect(wallet.balanceInPaise).toBe(700n);

    await expect(
      walletService.applyTransaction(user.id, 'DMT', 701n, 'DEBIT'),
    ).rejects.toMatchObject({ status: 400 });

    await expect(prisma.client.transaction.count({ where: { walletId: wallet.id } })).resolves.toBe(
      transactionCountBeforeOverdraw,
    );
    await expect(
      prisma.client.ledgerEntry.aggregate({
        where: { walletId: wallet.id },
        _sum: { delta: true },
      }),
    ).resolves.toMatchObject({ _sum: { delta: 700n } });
    await expect(prisma.client.activityLog.count({ where: { walletId: wallet.id } })).resolves.toBe(
      transactionCountBeforeOverdraw,
    );
  });

  it('rolls back wallet, transaction, and ledger writes when activity logging fails', async () => {
    const { user } = await createAuthenticatedUser();

    await expect(
      ledgerService.post({
        userId: user.id,
        type: 'MOCK_CREDIT',
        status: 'SUCCESS',
        amountInPaise: 500n,
        direction: 'CREDIT',
        description: 'Rollback verification',
        action: '\u0000',
      }),
    ).rejects.toThrow();

    await expect(
      prisma.client.wallet.findUnique({ where: { userId: user.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.client.transaction.count({ where: { wallet: { is: { userId: user.id } } } }),
    ).resolves.toBe(0);
  });

  it('serializes concurrent credits without losing ledger or wallet balance updates', async () => {
    const { user, token } = await createAuthenticatedUser();
    const amountInPaise = 1000;
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        fetch(`${baseUrl}/wallet/me/mock-credit`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ amountInPaise }),
        }),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(8).fill(201));

    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const entries = await prisma.client.ledgerEntry.findMany({
      where: { walletId: wallet.id },
    });
    const ledgerTotal = entries.reduce((sum, entry) => sum + entry.delta, 0n);
    const resultingBalances = entries
      .map((entry) => entry.resultingBalance)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

    expect(entries).toHaveLength(8);
    expect(wallet.balanceInPaise).toBe(ledgerTotal);
    expect(ledgerTotal).toBe(8000n);
    expect(resultingBalances).toEqual([1000n, 2000n, 3000n, 4000n, 5000n, 6000n, 7000n, 8000n]);
  });

  it('prevents concurrent debits from overspending or creating partial transactions', async () => {
    const { user } = await createAuthenticatedUser();
    await walletService.applyTransaction(user.id, 'MOCK_CREDIT', 1000n, 'CREDIT');

    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        walletService.applyTransaction(user.id, 'DMT', 200n, 'DEBIT'),
      ),
    );
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    const wallet = await prisma.client.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const entries = await prisma.client.ledgerEntry.findMany({
      where: { walletId: wallet.id },
    });
    const transactions = await prisma.client.transaction.findMany({
      where: { walletId: wallet.id },
    });
    const activityCount = await prisma.client.activityLog.count({
      where: { walletId: wallet.id },
    });

    expect(fulfilled).toHaveLength(5);
    expect(rejected).toHaveLength(3);
    expect(
      rejected.every(
        (result) =>
          result.status === 'rejected' &&
          result.reason instanceof Error &&
          'status' in result.reason &&
          result.reason.status === 400,
      ),
    ).toBe(true);
    expect(wallet.balanceInPaise).toBe(0n);
    expect(entries.reduce((sum, entry) => sum + entry.delta, 0n)).toBe(0n);
    expect(entries.every((entry) => entry.resultingBalance >= 0n)).toBe(true);
    expect(transactions).toHaveLength(6);
    expect(activityCount).toBe(6);
  });
});
