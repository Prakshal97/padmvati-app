import { Role } from '@padmavati/database';
import type {
  AepsResponse,
  ServiceTransactionResponse,
} from '../src/wallet/wallet-services.service';
import type { WalletBalance, WalletStatement } from '../src/wallet/wallet.service';
import { createTestApp, type TestAppContext } from './helpers/test-app';
import { resetTestDatabase, seedRetailerProfile, seedTestUser } from './helpers/test-db';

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

async function creditWallet(
  ctx: TestAppContext,
  token: string,
  amountInPaise: number,
): Promise<{ transactionId: string }> {
  const res = await ctx.postJson(
    '/wallet/me/mock-credit',
    { amountInPaise },
    { authorization: `Bearer ${token}` },
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { transactionId: string };
}

function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const DEBIT_SERVICE_CASES = [
  {
    name: 'recharge',
    path: '/services/recharge',
    body: { operator: 'Jio', phoneNumber: '9876543210', amountInPaise: 1000 },
  },
  {
    name: 'bbps',
    path: '/services/bbps',
    body: { billerId: 'ELECTRICITY_001', amountInPaise: 1500 },
  },
  {
    name: 'dmt',
    path: '/services/dmt',
    body: {
      beneficiaryAccountNumber: '123456789012',
      beneficiaryIfsc: 'HDFC0001234',
      amountInPaise: 2000,
    },
  },
  {
    name: 'aeps withdrawal',
    path: '/services/aeps',
    body: { operation: 'WITHDRAWAL', amountInPaise: 2500 },
  },
] as const;

describe('Retailer services, KYC gating & wallet statement e2e', () => {
  let ctx: TestAppContext;
  const retailerPhone = '8888888888';

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetTestDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await resetTestDatabase(ctx.prisma);
    await ctx.close();
  });

  describe('KYC gating across /services/* endpoints', () => {
    it('rejects a retailer with PENDING KYC (403) from every debiting service and changes nothing', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedRetailerProfile(ctx.prisma, user.id, { kycStatus: 'PENDING' });
      const token = await loginWithOtp(ctx, retailerPhone);
      await creditWallet(ctx, token, 10_000);

      for (const service of DEBIT_SERVICE_CASES) {
        const res = await ctx.postJson(service.path, service.body, {
          authorization: `Bearer ${token}`,
        });
        expect(res.status).toBe(403);
      }

      const balance = (await (
        await ctx.getJson('/wallet/me/balance', { authorization: `Bearer ${token}` })
      ).json()) as WalletBalance;
      expect(balance.balanceInPaise).toBe('10000');
      expect(await ctx.prisma.client.transaction.count()).toBe(1);
      expect(await ctx.prisma.client.ledgerEntry.count()).toBe(1);
      expect(await ctx.prisma.client.activityLog.count()).toBe(1);
    });

    it('rejects REJECTED KYC and missing retailer profiles (403) on all debiting services', async () => {
      const rejectedUser = await seedTestUser(ctx.prisma, {
        phone: '8888888881',
        role: Role.RETAILER,
      });
      await seedRetailerProfile(ctx.prisma, rejectedUser.id, { kycStatus: 'REJECTED' });
      const rejectedToken = await loginWithOtp(ctx, '8888888881');

      await seedTestUser(ctx.prisma, { phone: '8888888882', role: Role.RETAILER });
      const noProfileToken = await loginWithOtp(ctx, '8888888882');

      for (const token of [rejectedToken, noProfileToken]) {
        for (const service of DEBIT_SERVICE_CASES) {
          const res = await ctx.postJson(service.path, service.body, {
            authorization: `Bearer ${token}`,
          });
          expect(res.status).toBe(403);
        }
      }
    });

    it('currently allows non-debit AEPS BALANCE_ENQUIRY and MINI_STATEMENT for PENDING KYC without changing balance', async () => {
      // NOTE: Logged in docs/qa-checklist.md — WalletServicesService.aeps() only calls
      // requireVerifiedKyc() on WITHDRAWAL, not on BALANCE_ENQUIRY or MINI_STATEMENT.
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedRetailerProfile(ctx.prisma, user.id, { kycStatus: 'PENDING' });
      const token = await loginWithOtp(ctx, retailerPhone);
      await creditWallet(ctx, token, 5000);

      const enquiryRes = await ctx.postJson(
        '/services/aeps',
        { operation: 'BALANCE_ENQUIRY' },
        { authorization: `Bearer ${token}` },
      );
      expect(enquiryRes.status).toBe(201);

      const miniRes = await ctx.postJson(
        '/services/aeps',
        { operation: 'MINI_STATEMENT' },
        { authorization: `Bearer ${token}` },
      );
      expect(miniRes.status).toBe(201);

      const wallet = await ctx.prisma.client.wallet.findUnique({ where: { userId: user.id } });
      expect(wallet?.balanceInPaise).toBe(5000n);
      expect(await ctx.prisma.client.transaction.count()).toBe(1);
    });
  });

  describe('VERIFIED retailer service transactions (HTTP debit paths)', () => {
    it('executes recharge, BBPS, DMT, and AEPS withdrawal and keeps wallet, ledger, and activity consistent', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedRetailerProfile(ctx.prisma, user.id, { kycStatus: 'VERIFIED' });
      const token = await loginWithOtp(ctx, retailerPhone);
      await creditWallet(ctx, token, 10_000);

      const rechargeRes = await ctx.postJson(
        '/services/recharge',
        { operator: 'Jio', phoneNumber: '9876543210', amountInPaise: 1000 },
        { authorization: `Bearer ${token}` },
      );
      const rechargeBody = (await rechargeRes.json()) as ServiceTransactionResponse;
      expect(rechargeRes.status).toBe(201);
      expect(rechargeBody.success).toBe(true);
      expect(rechargeBody.data).toMatchObject({
        type: 'RECHARGE',
        operator: 'Jio',
        phoneNumber: '9876543210',
        amountInPaise: 1000,
        status: 'SUCCESS',
      });

      const bbpsRes = await ctx.postJson(
        '/services/bbps',
        { billerId: 'ELECTRICITY_001', amountInPaise: 1500 },
        { authorization: `Bearer ${token}` },
      );
      const bbpsBody = (await bbpsRes.json()) as ServiceTransactionResponse;
      expect(bbpsRes.status).toBe(201);
      expect(bbpsBody.data).toMatchObject({
        type: 'BBPS',
        billerId: 'ELECTRICITY_001',
        amountInPaise: 1500,
        status: 'SUCCESS',
      });

      const dmtRes = await ctx.postJson(
        '/services/dmt',
        {
          beneficiaryAccountNumber: '123456789012',
          beneficiaryIfsc: 'HDFC0001234',
          amountInPaise: 2000,
        },
        { authorization: `Bearer ${token}` },
      );
      const dmtBody = (await dmtRes.json()) as ServiceTransactionResponse;
      expect(dmtRes.status).toBe(201);
      expect(dmtBody.data).toMatchObject({
        type: 'DMT',
        amountInPaise: 2000,
        status: 'SUCCESS',
      });

      const aepsRes = await ctx.postJson(
        '/services/aeps',
        { operation: 'WITHDRAWAL', amountInPaise: 2500 },
        { authorization: `Bearer ${token}` },
      );
      const aepsBody = (await aepsRes.json()) as AepsResponse;
      expect(aepsRes.status).toBe(201);
      expect(aepsBody.data).toMatchObject({
        operation: 'WITHDRAWAL',
        type: 'AEPS',
        amountInPaise: 2500,
        status: 'SUCCESS',
      });

      // 10000 - (1000 + 1500 + 2000 + 2500) = 3000 paise (30.00 rupees)
      const balance = (await (
        await ctx.getJson('/wallet/me/balance', { authorization: `Bearer ${token}` })
      ).json()) as WalletBalance;
      expect(balance).toEqual({
        balanceInPaise: '3000',
        balanceInRupees: '30.00',
      });

      const wallet = await ctx.prisma.client.wallet.findUnique({ where: { userId: user.id } });
      const ledgerSum = await ctx.prisma.client.ledgerEntry.aggregate({
        where: { walletId: wallet!.id },
        _sum: { delta: true },
      });
      expect(wallet?.balanceInPaise).toBe(3000n);
      expect(ledgerSum._sum.delta).toBe(3000n);
      expect(await ctx.prisma.client.transaction.count({ where: { walletId: wallet!.id } })).toBe(
        5,
      );
      expect(await ctx.prisma.client.ledgerEntry.count({ where: { walletId: wallet!.id } })).toBe(
        5,
      );
      expect(await ctx.prisma.client.activityLog.count({ where: { walletId: wallet!.id } })).toBe(
        5,
      );
    });

    it('rejects an over-limit HTTP recharge debit (400) and leaves balance and records unchanged', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedRetailerProfile(ctx.prisma, user.id, { kycStatus: 'VERIFIED' });
      const token = await loginWithOtp(ctx, retailerPhone);
      await creditWallet(ctx, token, 1000);

      const res = await ctx.postJson(
        '/services/recharge',
        { operator: 'Airtel', phoneNumber: '9876543210', amountInPaise: 1001 },
        { authorization: `Bearer ${token}` },
      );
      expect(res.status).toBe(400);

      const balance = (await (
        await ctx.getJson('/wallet/me/balance', { authorization: `Bearer ${token}` })
      ).json()) as WalletBalance;
      expect(balance).toEqual({ balanceInPaise: '1000', balanceInRupees: '10.00' });
      expect(await ctx.prisma.client.transaction.count()).toBe(1);
      expect(await ctx.prisma.client.ledgerEntry.count()).toBe(1);
      expect(await ctx.prisma.client.activityLog.count()).toBe(1);
    });
  });

  describe('AEPS non-debit operations', () => {
    it('does not change wallet balance or create ledger/transaction rows for BALANCE_ENQUIRY and MINI_STATEMENT', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedRetailerProfile(ctx.prisma, user.id, { kycStatus: 'VERIFIED' });
      const token = await loginWithOtp(ctx, retailerPhone);
      await creditWallet(ctx, token, 7250);

      const enquiryRes = await ctx.postJson(
        '/services/aeps',
        { operation: 'BALANCE_ENQUIRY' },
        { authorization: `Bearer ${token}` },
      );
      const enquiryBody = (await enquiryRes.json()) as AepsResponse;
      expect(enquiryRes.status).toBe(201);
      expect(enquiryBody.data).toEqual({
        operation: 'BALANCE_ENQUIRY',
        simulated: true,
        balanceInPaise: '7250',
        balanceInRupees: '72.50',
      });

      const miniRes = await ctx.postJson(
        '/services/aeps',
        { operation: 'MINI_STATEMENT' },
        { authorization: `Bearer ${token}` },
      );
      const miniBody = (await miniRes.json()) as AepsResponse;
      expect(miniRes.status).toBe(201);
      expect(miniBody.data).toEqual({
        operation: 'MINI_STATEMENT',
        simulated: true,
        transactions: [],
      });

      const balance = (await (
        await ctx.getJson('/wallet/me/balance', { authorization: `Bearer ${token}` })
      ).json()) as WalletBalance;
      expect(balance).toEqual({ balanceInPaise: '7250', balanceInRupees: '72.50' });
      expect(await ctx.prisma.client.transaction.count()).toBe(1);
      expect(await ctx.prisma.client.ledgerEntry.count()).toBe(1);
      expect(await ctx.prisma.client.activityLog.count()).toBe(1);
    });
  });

  describe('GET /wallet/me/statement totals and date filtering', () => {
    it('rejects unauthenticated requests (401), missing wallets (404), and invalid date ranges (400)', async () => {
      const today = utcDateString(new Date());
      const unauthRes = await ctx.getJson(`/wallet/me/statement?from=${today}&to=${today}`);
      expect(unauthRes.status).toBe(401);

      await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      const token = await loginWithOtp(ctx, retailerPhone);

      const noWalletRes = await ctx.getJson(`/wallet/me/statement?from=${today}&to=${today}`, {
        authorization: `Bearer ${token}`,
      });
      expect(noWalletRes.status).toBe(404);

      const badRangeRes = await ctx.getJson('/wallet/me/statement?from=2026-12-20&to=2026-12-10', {
        authorization: `Bearer ${token}`,
      });
      expect(badRangeRes.status).toBe(400);

      const badFormatRes = await ctx.getJson(
        '/wallet/me/statement?from=2026-12-20T00:00:00Z&to=2026-12-21',
        { authorization: `Bearer ${token}` },
      );
      expect(badFormatRes.status).toBe(400);
    });

    it('matches exact credits, debits, and net change for seeded transactions within the period', async () => {
      const user = await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
      await seedRetailerProfile(ctx.prisma, user.id, { kycStatus: 'VERIFIED' });
      const token = await loginWithOtp(ctx, retailerPhone);

      const todayDate = new Date();
      const today = utcDateString(todayDate);
      const yesterdayDate = new Date(todayDate);
      yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);

      // Out-of-period credit (should NOT be counted in today's statement totals)
      const oldCredit = await creditWallet(ctx, token, 9999);
      await ctx.prisma.client.transaction.update({
        where: { id: oldCredit.transactionId },
        data: { createdAt: yesterdayDate },
      });

      // Known in-period credits: 5000 + 2000 = 7000
      await creditWallet(ctx, token, 5000);
      await creditWallet(ctx, token, 2000);

      // Known in-period debits: 1000 + 1500 + 500 + 1000 = 4000
      expect(
        (
          await ctx.postJson(
            '/services/recharge',
            { operator: 'Jio', phoneNumber: '9876543210', amountInPaise: 1000 },
            { authorization: `Bearer ${token}` },
          )
        ).status,
      ).toBe(201);
      expect(
        (
          await ctx.postJson(
            '/services/bbps',
            { billerId: 'WATER_001', amountInPaise: 1500 },
            { authorization: `Bearer ${token}` },
          )
        ).status,
      ).toBe(201);
      expect(
        (
          await ctx.postJson(
            '/services/dmt',
            {
              beneficiaryAccountNumber: '123456789012',
              beneficiaryIfsc: 'SBIN0001234',
              amountInPaise: 500,
            },
            { authorization: `Bearer ${token}` },
          )
        ).status,
      ).toBe(201);
      expect(
        (
          await ctx.postJson(
            '/services/aeps',
            { operation: 'WITHDRAWAL', amountInPaise: 1000 },
            { authorization: `Bearer ${token}` },
          )
        ).status,
      ).toBe(201);

      const statementRes = await ctx.getJson(`/wallet/me/statement?from=${today}&to=${today}`, {
        authorization: `Bearer ${token}`,
      });
      const statement = (await statementRes.json()) as WalletStatement;

      expect(statementRes.status).toBe(200);
      expect(statement.period).toEqual({ from: today, to: today });
      expect(statement.summary).toEqual({
        totalCreditsInPaise: '7000',
        totalDebitsInPaise: '4000',
        netChangeInPaise: '3000',
      });
      expect(statement.transactions).toHaveLength(6);
      expect(statement.transactions.filter((t) => t.direction === 'CREDIT')).toHaveLength(2);
      expect(statement.transactions.filter((t) => t.direction === 'DEBIT')).toHaveLength(4);
      expect(statement.transactions.find((t) => t.id === oldCredit.transactionId)).toBeUndefined();
    });
  });
});
