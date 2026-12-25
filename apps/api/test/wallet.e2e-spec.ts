import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Role } from '@padmavati/database';
import { MAX_MOCK_CREDIT_IN_PAISE } from '../src/wallet/wallet.constants';
import {
  type MockCreditResult,
  type TransactionHistory,
  type WalletBalance,
  WalletService,
} from '../src/wallet/wallet.service';
import { createTestApp, type TestAppContext } from './helpers/test-app';
import { resetTestDatabase, seedTestUser } from './helpers/test-db';

async function loginWithOtp(ctx: TestAppContext, phone: string): Promise<string> {
  const requestRes = await ctx.postJson('/auth/request-otp', { phone });
  expect(requestRes.status).toBe(200);

  const otpRecord = await ctx.prisma.client.otpCode.findFirst({
    where: { phone, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  expect(otpRecord).not.toBeNull();

  const verifyRes = await ctx.postJson('/auth/verify-otp', {
    phone,
    code: otpRecord!.code,
  });
  expect(verifyRes.status).toBe(200);

  const body = (await verifyRes.json()) as { accessToken: string };
  return body.accessToken;
}

describe('Wallet & transaction pipeline e2e', () => {
  let ctx: TestAppContext;
  let walletService: WalletService;

  const retailerPhone = '8888888888';
  const otherRetailerPhone = '7777777777';

  beforeAll(async () => {
    ctx = await createTestApp();
    walletService = ctx.app.get(WalletService);
  });

  beforeEach(async () => {
    await resetTestDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await resetTestDatabase(ctx.prisma);
    await ctx.close();
  });

  describe('POST /wallet/me/mock-credit & balance consistency', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const response = await ctx.postJson('/wallet/me/mock-credit', { amountInPaise: 500 });
      expect(response.status).toBe(401);

      const balanceRes = await ctx.getJson('/wallet/me/balance');
      expect(balanceRes.status).toBe(401);
    });

    it('rejects invalid credit amounts and writes nothing to the database', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const invalidAmounts = [0, -100, 12.5, MAX_MOCK_CREDIT_IN_PAISE + 1];
      for (const amountInPaise of invalidAmounts) {
        const res = await ctx.postJson(
          '/wallet/me/mock-credit',
          { amountInPaise },
          { authorization: `Bearer ${token}` },
        );
        expect(res.status).toBe(400);
      }

      const wallet = await ctx.prisma.client.wallet.findUnique({ where: { userId: user.id } });
      expect(wallet).toBeNull();
      expect(await ctx.prisma.client.transaction.count()).toBe(0);
      expect(await ctx.prisma.client.ledgerEntry.count()).toBe(0);
      expect(await ctx.prisma.client.activityLog.count()).toBe(0);
    });

    it('updates balance, creates a transaction, matching ledger entry, and activity log on credit', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const creditRes = await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 15000 },
        { authorization: `Bearer ${token}` },
      );
      const creditBody = (await creditRes.json()) as MockCreditResult;

      expect(creditRes.status).toBe(201);
      expect(creditBody.amountInPaise).toBe('15000');
      expect(creditBody.balanceInPaise).toBe('15000');
      expect(creditBody.balanceInRupees).toBe('150.00');
      expect(typeof creditBody.transactionId).toBe('string');

      const wallet = await ctx.prisma.client.wallet.findUnique({ where: { userId: user.id } });
      expect(wallet).not.toBeNull();
      expect(wallet?.balanceInPaise).toBe(15000n);

      const transaction = await ctx.prisma.client.transaction.findUnique({
        where: { id: creditBody.transactionId },
      });
      expect(transaction).not.toBeNull();
      expect(transaction).toMatchObject({
        walletId: wallet!.id,
        type: 'MOCK_CREDIT',
        status: 'SUCCESS',
        amountInPaise: 15000n,
      });

      const ledgerEntry = await ctx.prisma.client.ledgerEntry.findUnique({
        where: { transactionId: creditBody.transactionId },
      });
      expect(ledgerEntry).not.toBeNull();
      expect(ledgerEntry).toMatchObject({
        walletId: wallet!.id,
        delta: 15000n,
        resultingBalance: 15000n,
      });

      const activityLog = await ctx.prisma.client.activityLog.findFirst({
        where: { transactionId: creditBody.transactionId },
      });
      expect(activityLog).not.toBeNull();
      expect(activityLog?.walletId).toBe(wallet!.id);
      expect(activityLog?.action).toBe('MOCK_CREDIT');

      const balanceRes = await ctx.getJson('/wallet/me/balance', {
        authorization: `Bearer ${token}`,
      });
      const balanceBody = (await balanceRes.json()) as WalletBalance;
      expect(balanceRes.status).toBe(200);
      expect(balanceBody).toEqual({
        balanceInPaise: '15000',
        balanceInRupees: '150.00',
      });
    });

    it('accumulates multiple credits accurately and keeps ledger sum equal to wallet balance', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const firstRes = await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 15000 },
        { authorization: `Bearer ${token}` },
      );
      expect(firstRes.status).toBe(201);

      const secondRes = await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 2550 },
        { authorization: `Bearer ${token}` },
      );
      const secondBody = (await secondRes.json()) as MockCreditResult;

      expect(secondRes.status).toBe(201);
      expect(secondBody.balanceInPaise).toBe('17550');
      expect(secondBody.balanceInRupees).toBe('175.50');

      const wallet = await ctx.prisma.client.wallet.findUnique({ where: { userId: user.id } });
      const ledgerSum = await ctx.prisma.client.ledgerEntry.aggregate({
        where: { walletId: wallet!.id },
        _sum: { delta: true },
      });

      expect(wallet?.balanceInPaise).toBe(17550n);
      expect(ledgerSum._sum.delta).toBe(17550n);
      expect(await ctx.prisma.client.transaction.count({ where: { walletId: wallet!.id } })).toBe(
        2,
      );
    });
  });

  describe('Debit rules & insufficient-balance regression protection', () => {
    it('rejects a debit larger than the balance and leaves wallet, transactions, ledger, and activity log unchanged', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const creditRes = await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 5000 },
        { authorization: `Bearer ${token}` },
      );
      expect(creditRes.status).toBe(201);

      const walletBefore = await ctx.prisma.client.wallet.findUnique({
        where: { userId: user.id },
      });
      const txCountBefore = await ctx.prisma.client.transaction.count({
        where: { walletId: walletBefore!.id },
      });
      const ledgerCountBefore = await ctx.prisma.client.ledgerEntry.count({
        where: { walletId: walletBefore!.id },
      });
      const activityCountBefore = await ctx.prisma.client.activityLog.count({
        where: { walletId: walletBefore!.id },
      });

      await expect(
        walletService.applyTransaction(user.id, 'RECHARGE', 5001n, 'DEBIT'),
      ).rejects.toThrow(BadRequestException);

      // Verify every single record and the API balance endpoint are untouched.
      const balanceAfterRes = await ctx.getJson('/wallet/me/balance', {
        authorization: `Bearer ${token}`,
      });
      const balanceAfterBody = (await balanceAfterRes.json()) as WalletBalance;
      expect(balanceAfterRes.status).toBe(200);
      expect(balanceAfterBody).toEqual({
        balanceInPaise: '5000',
        balanceInRupees: '50.00',
      });

      const walletAfter = await ctx.prisma.client.wallet.findUnique({
        where: { userId: user.id },
      });
      const ledgerSumAfter = await ctx.prisma.client.ledgerEntry.aggregate({
        where: { walletId: walletAfter!.id },
        _sum: { delta: true },
      });

      expect(walletAfter?.balanceInPaise).toBe(walletBefore?.balanceInPaise);
      expect(ledgerSumAfter._sum.delta).toBe(5000n);
      expect(
        await ctx.prisma.client.transaction.count({ where: { walletId: walletAfter!.id } }),
      ).toBe(txCountBefore);
      expect(
        await ctx.prisma.client.ledgerEntry.count({ where: { walletId: walletAfter!.id } }),
      ).toBe(ledgerCountBefore);
      expect(
        await ctx.prisma.client.activityLog.count({ where: { walletId: walletAfter!.id } }),
      ).toBe(activityCountBefore);
    });

    it('allows debiting the exact remaining balance to zero, then rejects a 1-paisa debit', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 5000 },
        { authorization: `Bearer ${token}` },
      );

      const debitResult = await walletService.applyTransaction(user.id, 'BBPS', 5000n, 'DEBIT');
      expect(debitResult.balanceInPaise).toBe('0');

      const ledgerEntry = await ctx.prisma.client.ledgerEntry.findUnique({
        where: { transactionId: debitResult.transactionId },
      });
      expect(ledgerEntry?.delta).toBe(-5000n);
      expect(ledgerEntry?.resultingBalance).toBe(0n);

      await expect(
        walletService.applyTransaction(user.id, 'RECHARGE', 1n, 'DEBIT'),
      ).rejects.toThrow(BadRequestException);

      const balanceRes = await ctx.getJson('/wallet/me/balance', {
        authorization: `Bearer ${token}`,
      });
      expect((await balanceRes.json()) as WalletBalance).toEqual({
        balanceInPaise: '0',
        balanceInRupees: '0.00',
      });
    });

    it('prevents concurrent debits from overdrawing the wallet', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 5000 },
        { authorization: `Bearer ${token}` },
      );

      const results = await Promise.allSettled([
        walletService.applyTransaction(user.id, 'DMT', 3000n, 'DEBIT'),
        walletService.applyTransaction(user.id, 'DMT', 3000n, 'DEBIT'),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(BadRequestException);

      const balanceRes = await ctx.getJson('/wallet/me/balance', {
        authorization: `Bearer ${token}`,
      });
      expect((await balanceRes.json()) as WalletBalance).toEqual({
        balanceInPaise: '2000',
        balanceInRupees: '20.00',
      });
    });

    it('rejects debit when wallet does not exist or amount is non-positive', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });

      await expect(
        walletService.applyTransaction(user.id, 'RECHARGE', 100n, 'DEBIT'),
      ).rejects.toThrow(NotFoundException);

      await expect(
        walletService.applyTransaction(user.id, 'RECHARGE', 0n, 'DEBIT'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('GET /wallet/me/transactions pagination & isolation', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await ctx.getJson('/wallet/me/transactions');
      expect(res.status).toBe(401);
    });

    it('returns 404 when the authenticated user has no wallet yet', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const res = await ctx.getJson('/wallet/me/transactions', {
        authorization: `Bearer ${token}`,
      });
      expect(res.status).toBe(404);
    });

    it('rejects invalid pagination query parameters with 400', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      for (const query of ['page=0&limit=10', 'page=1&limit=0', 'page=1&limit=101']) {
        const res = await ctx.getJson(`/wallet/me/transactions?${query}`, {
          authorization: `Bearer ${token}`,
        });
        expect(res.status).toBe(400);
      }
    });

    it('paginates newest-first across pages without gaps or duplicates', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const amounts = [100, 200, 300, 400, 500];
      const createdIds: string[] = [];
      for (const amountInPaise of amounts) {
        const res = await ctx.postJson(
          '/wallet/me/mock-credit',
          { amountInPaise },
          { authorization: `Bearer ${token}` },
        );
        expect(res.status).toBe(201);
        const body = (await res.json()) as MockCreditResult;
        createdIds.push(body.transactionId);
      }

      const page1Res = await ctx.getJson('/wallet/me/transactions?page=1&limit=2', {
        authorization: `Bearer ${token}`,
      });
      const page1 = (await page1Res.json()) as TransactionHistory;
      expect(page1Res.status).toBe(200);
      expect(page1.pagination).toEqual({
        currentPage: 1,
        pageSize: 2,
        totalRecords: 5,
        totalPages: 3,
      });
      expect(page1.data.map((t) => t.amountInPaise)).toEqual(['500', '400']);

      const page2Res = await ctx.getJson('/wallet/me/transactions?page=2&limit=2', {
        authorization: `Bearer ${token}`,
      });
      const page2 = (await page2Res.json()) as TransactionHistory;
      expect(page2Res.status).toBe(200);
      expect(page2.pagination).toEqual({
        currentPage: 2,
        pageSize: 2,
        totalRecords: 5,
        totalPages: 3,
      });
      expect(page2.data.map((t) => t.amountInPaise)).toEqual(['300', '200']);

      const page3Res = await ctx.getJson('/wallet/me/transactions?page=3&limit=2', {
        authorization: `Bearer ${token}`,
      });
      const page3 = (await page3Res.json()) as TransactionHistory;
      expect(page3Res.status).toBe(200);
      expect(page3.pagination).toEqual({
        currentPage: 3,
        pageSize: 2,
        totalRecords: 5,
        totalPages: 3,
      });
      expect(page3.data.map((t) => t.amountInPaise)).toEqual(['100']);

      const page4Res = await ctx.getJson('/wallet/me/transactions?page=4&limit=2', {
        authorization: `Bearer ${token}`,
      });
      const page4 = (await page4Res.json()) as TransactionHistory;
      expect(page4Res.status).toBe(200);
      expect(page4.data).toEqual([]);
      expect(page4.pagination).toEqual({
        currentPage: 4,
        pageSize: 2,
        totalRecords: 5,
        totalPages: 3,
      });

      const seenIds = [...page1.data, ...page2.data, ...page3.data].map((t) => t.id);
      expect(new Set(seenIds).size).toBe(5);
      expect(seenIds).toEqual([...createdIds].reverse());
    });

    it('isolates wallet balance and transactions between users', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedTestUser(ctx.prisma, { phone: otherRetailerPhone, role: Role.RETAILER });

      const tokenA = await loginWithOtp(ctx, retailerPhone);
      const tokenB = await loginWithOtp(ctx, otherRetailerPhone);

      await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 9000 },
        { authorization: `Bearer ${tokenA}` },
      );
      await ctx.postJson(
        '/wallet/me/mock-credit',
        { amountInPaise: 1200 },
        { authorization: `Bearer ${tokenB}` },
      );

      const balanceB = (await (
        await ctx.getJson('/wallet/me/balance', { authorization: `Bearer ${tokenB}` })
      ).json()) as WalletBalance;
      expect(balanceB).toEqual({ balanceInPaise: '1200', balanceInRupees: '12.00' });

      const txB = (await (
        await ctx.getJson('/wallet/me/transactions', { authorization: `Bearer ${tokenB}` })
      ).json()) as TransactionHistory;
      expect(txB.pagination.totalRecords).toBe(1);
      expect(txB.data[0].amountInPaise).toBe('1200');
    });
  });
});
