import { Role } from '@padmavati/database';
import { INVALID_CREDENTIALS_MESSAGE } from '../src/auth/auth.constants';
import { createTestApp, type TestAppContext } from './helpers/test-app';
import { resetTestDatabase, seedTestUser } from './helpers/test-db';

describe('API e2e (health & auth)', () => {
  let ctx: TestAppContext;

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

  describe('GET /health', () => {
    it('returns 200 with { status: "ok" }', async () => {
      const response = await ctx.getJson('/health');
      const body = (await response.json()) as { status: string };

      expect(response.status).toBe(200);
      expect(body).toEqual({ status: 'ok' });
    });
  });

  describe('OTP login flow', () => {
    const phone = '8888888888';

    it('succeeds with a valid OTP and issues a working Bearer accessToken', async () => {
      const user = await seedTestUser(ctx.prisma, {
        phone,
        name: 'Test Retailer',
        role: Role.RETAILER,
      });

      const requestOtpRes = await ctx.postJson('/auth/request-otp', { phone });
      const requestOtpBody = (await requestOtpRes.json()) as { message: string };

      expect(requestOtpRes.status).toBe(200);
      expect(requestOtpBody).toEqual({ message: 'OTP sent' });

      const otpRecord = await ctx.prisma.client.otpCode.findFirst({
        where: { phone, consumedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      expect(otpRecord).not.toBeNull();
      expect(otpRecord?.code).toMatch(/^\d{6}$/);

      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone,
        code: otpRecord!.code,
      });
      const verifyBody = (await verifyRes.json()) as { accessToken: string };

      expect(verifyRes.status).toBe(200);
      expect(typeof verifyBody.accessToken).toBe('string');
      expect(verifyBody.accessToken.split('.')).toHaveLength(3);

      const consumedRecord = await ctx.prisma.client.otpCode.findUnique({
        where: { id: otpRecord!.id },
      });
      expect(consumedRecord?.consumedAt).not.toBeNull();

      const meRes = await ctx.getJson('/users/me', {
        authorization: `Bearer ${verifyBody.accessToken}`,
      });
      const meBody = (await meRes.json()) as {
        id: string;
        phone: string;
        role: string;
      };

      expect(meRes.status).toBe(200);
      expect(meBody.id).toBe(user.id);
      expect(meBody.phone).toBe(phone);
      expect(meBody.role).toBe(Role.RETAILER);
    });

    it('fails with 400 when given the wrong OTP code', async () => {
      await seedTestUser(ctx.prisma, { phone });
      await ctx.postJson('/auth/request-otp', { phone });

      const otpRecord = await ctx.prisma.client.otpCode.findFirst({
        where: { phone, consumedAt: null },
      });
      expect(otpRecord).not.toBeNull();

      const wrongCode = otpRecord!.code === '000000' ? '111111' : '000000';
      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone,
        code: wrongCode,
      });
      const verifyBody = (await verifyRes.json()) as { message: string };

      expect(verifyRes.status).toBe(400);
      expect(verifyBody.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });

    it('fails with the same generic 400 message for an unknown phone number', async () => {
      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone: '7777777777',
        code: '123456',
      });
      const verifyBody = (await verifyRes.json()) as { message: string };

      expect(verifyRes.status).toBe(400);
      expect(verifyBody.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });

    it('rejects reusing an already-consumed OTP', async () => {
      await seedTestUser(ctx.prisma, { phone });
      await ctx.postJson('/auth/request-otp', { phone });

      const otpRecord = await ctx.prisma.client.otpCode.findFirst({
        where: { phone, consumedAt: null },
      });
      expect(otpRecord).not.toBeNull();

      const firstAttempt = await ctx.postJson('/auth/verify-otp', {
        phone,
        code: otpRecord!.code,
      });
      expect(firstAttempt.status).toBe(200);

      const secondAttempt = await ctx.postJson('/auth/verify-otp', {
        phone,
        code: otpRecord!.code,
      });
      const secondBody = (await secondAttempt.json()) as { message: string };

      expect(secondAttempt.status).toBe(400);
      expect(secondBody.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });

    it('rejects an expired OTP', async () => {
      await seedTestUser(ctx.prisma, { phone });
      await ctx.prisma.client.otpCode.create({
        data: {
          phone,
          code: '654321',
          expiresAt: new Date(Date.now() - 60_000),
        },
      });

      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone,
        code: '654321',
      });
      const verifyBody = (await verifyRes.json()) as { message: string };

      expect(verifyRes.status).toBe(400);
      expect(verifyBody.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });

    it('does not issue OTPs or allow login for an inactive user', async () => {
      await seedTestUser(ctx.prisma, { phone, isActive: false });
      await ctx.prisma.client.otpCode.create({
        data: {
          phone,
          code: '123456',
          expiresAt: new Date(Date.now() + 60_000),
        },
      });

      const requestOtpRes = await ctx.postJson('/auth/request-otp', { phone });
      expect(requestOtpRes.status).toBe(200);

      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone,
        code: '123456',
      });
      const verifyBody = (await verifyRes.json()) as { message: string };

      expect(verifyRes.status).toBe(400);
      expect(verifyBody.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });
  });

  describe('middleware & auth guards', () => {
    it('enforces global ValidationPipe on invalid phone input', async () => {
      const response = await ctx.postJson('/auth/request-otp', { phone: '123' });
      expect(response.status).toBe(400);
    });

    it('rejects /users/me without a Bearer token', async () => {
      const response = await ctx.getJson('/users/me');
      expect(response.status).toBe(401);
    });
  });
});
