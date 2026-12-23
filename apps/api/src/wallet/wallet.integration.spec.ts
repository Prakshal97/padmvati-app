import { ValidationPipe } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Role, type User } from '@padmavati/database';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../app.module';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaService } from '../prisma/prisma.service';

const integrationDescribe = process.env.WALLET_INTEGRATION_TESTS === '1' ? describe : describe.skip;

interface WalletApiResult {
  transactionId?: string;
  amountInPaise?: string;
  balanceInPaise: string;
  balanceInRupees: string;
}

integrationDescribe('Wallet API integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let ledgerService: LedgerService;
  let baseUrl: string;
  const testUsers: User[] = [];

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
    ledgerService = app.get(LedgerService);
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

  it('rejects unauthenticated balance and credit requests', async () => {
    const balanceResponse = await fetch(`${baseUrl}/wallet/me/balance`);
    const creditResponse = await fetch(`${baseUrl}/wallet/me/mock-credit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amountInPaise: 100 }),
    });

    expect(balanceResponse.status).toBe(401);
    expect(creditResponse.status).toBe(401);
  });

  it('returns 404 for an authenticated user without a wallet', async () => {
    const { token } = await createAuthenticatedUser();
    const response = await fetch(`${baseUrl}/wallet/me/balance`, {
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(404);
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
});
