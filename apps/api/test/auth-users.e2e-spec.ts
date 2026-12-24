import { Role } from '@padmavati/database';
import { INVALID_CREDENTIALS_MESSAGE } from '../src/auth/auth.constants';
import { createTestApp, type TestAppContext } from './helpers/test-app';
import { resetTestDatabase, seedTestUser } from './helpers/test-db';

interface AdminUserResponse {
  id: string;
  phone: string;
  name: string;
  role: Role;
  createdAt: string;
  isActive: boolean;
}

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
  expect(typeof body.accessToken).toBe('string');
  return body.accessToken;
}

describe('Auth & user management e2e', () => {
  let ctx: TestAppContext;

  const adminPhone = '9999999999';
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

  describe('OTP authentication (POST /auth/request-otp & /auth/verify-otp)', () => {
    it('succeeds with the requested OTP and returns a usable JWT for protected endpoints', async () => {
      const retailer = await seedTestUser(ctx.prisma, {
        phone: retailerPhone,
        name: 'Test Retailer',
        role: Role.RETAILER,
      });

      const accessToken = await loginWithOtp(ctx, retailerPhone);
      expect(accessToken.split('.')).toHaveLength(3);

      const meRes = await ctx.getJson('/users/me', {
        authorization: `Bearer ${accessToken}`,
      });
      const meBody = (await meRes.json()) as {
        id: string;
        phone: string;
        name: string;
        role: Role;
        createdAt: string;
      };

      expect(meRes.status).toBe(200);
      expect(meBody).toMatchObject({
        id: retailer.id,
        phone: retailerPhone,
        name: 'Test Retailer',
        role: Role.RETAILER,
      });
      expect(meBody.createdAt).toBeDefined();
    });

    it('fails verify-otp with a wrong code and leaves the valid OTP unconsumed', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone });
      await ctx.postJson('/auth/request-otp', { phone: retailerPhone });

      const otpRecord = await ctx.prisma.client.otpCode.findFirst({
        where: { phone: retailerPhone, consumedAt: null },
      });
      expect(otpRecord).not.toBeNull();

      const wrongCode = otpRecord!.code === '000000' ? '111111' : '000000';
      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone: retailerPhone,
        code: wrongCode,
      });
      const body = (await verifyRes.json()) as { message: string };

      expect(verifyRes.status).toBe(400);
      expect(body.message).toBe(INVALID_CREDENTIALS_MESSAGE);

      const stillValid = await ctx.prisma.client.otpCode.findUnique({
        where: { id: otpRecord!.id },
      });
      expect(stillValid?.consumedAt).toBeNull();
    });

    it('fails verify-otp with an expired code', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone });
      await ctx.prisma.client.otpCode.create({
        data: {
          phone: retailerPhone,
          code: '654321',
          expiresAt: new Date(Date.now() - 60_000),
        },
      });

      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone: retailerPhone,
        code: '654321',
      });
      const body = (await verifyRes.json()) as { message: string };

      expect(verifyRes.status).toBe(400);
      expect(body.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });

    it('invalidates a previous unconsumed OTP when a new OTP is requested', async () => {
      await seedTestUser(ctx.prisma, { phone: retailerPhone });

      await ctx.postJson('/auth/request-otp', { phone: retailerPhone });
      const firstOtp = await ctx.prisma.client.otpCode.findFirst({
        where: { phone: retailerPhone, consumedAt: null },
      });
      expect(firstOtp).not.toBeNull();

      await ctx.postJson('/auth/request-otp', { phone: retailerPhone });
      const secondOtp = await ctx.prisma.client.otpCode.findFirst({
        where: { phone: retailerPhone, consumedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      expect(secondOtp).not.toBeNull();

      const firstVerifyRes = await ctx.postJson('/auth/verify-otp', {
        phone: retailerPhone,
        code: firstOtp!.code,
      });
      expect(firstVerifyRes.status).toBe(400);

      const secondVerifyRes = await ctx.postJson('/auth/verify-otp', {
        phone: retailerPhone,
        code: secondOtp!.code,
      });
      expect(secondVerifyRes.status).toBe(200);
    });

    it('rejects missing or tampered Bearer tokens on protected endpoints', async () => {
      const noTokenRes = await ctx.getJson('/users/me');
      expect(noTokenRes.status).toBe(401);

      const badTokenRes = await ctx.getJson('/users/me', {
        authorization: 'Bearer invalid.jwt.token',
      });
      expect(badTokenRes.status).toBe(401);
    });
  });

  describe('User listing (GET /users)', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const response = await ctx.getJson('/users');
      expect(response.status).toBe(401);
    });

    it('rejects a non-admin (RETAILER) with 403', async () => {
      await seedTestUser(ctx.prisma, {
        phone: retailerPhone,
        name: 'Retailer User',
        role: Role.RETAILER,
      });
      const retailerToken = await loginWithOtp(ctx, retailerPhone);

      const response = await ctx.getJson('/users', {
        authorization: `Bearer ${retailerToken}`,
      });
      expect(response.status).toBe(403);
    });

    it('returns the full user list with isActive status for an ADMIN', async () => {
      const admin = await seedTestUser(ctx.prisma, {
        phone: adminPhone,
        name: 'Admin User',
        role: Role.ADMIN,
      });
      const retailer = await seedTestUser(ctx.prisma, {
        phone: retailerPhone,
        name: 'Retailer User',
        role: Role.RETAILER,
      });
      const adminToken = await loginWithOtp(ctx, adminPhone);

      const response = await ctx.getJson('/users', {
        authorization: `Bearer ${adminToken}`,
      });
      const users = (await response.json()) as AdminUserResponse[];

      expect(response.status).toBe(200);
      expect(users).toHaveLength(2);
      expect(users.map((u) => u.id)).toEqual([admin.id, retailer.id]);
      expect(users[0]).toMatchObject({
        id: admin.id,
        phone: adminPhone,
        name: 'Admin User',
        role: Role.ADMIN,
        isActive: true,
      });
      expect(users[1]).toMatchObject({
        id: retailer.id,
        phone: retailerPhone,
        name: 'Retailer User',
        role: Role.RETAILER,
        isActive: true,
      });
    });
  });

  describe('User activation and deactivation (PATCH /users/:id)', () => {
    it('rejects unauthenticated requests with 401 and non-admin requests with 403', async () => {
      const retailer = await seedTestUser(ctx.prisma, {
        phone: retailerPhone,
        name: 'Retailer User',
        role: Role.RETAILER,
      });
      const otherRetailer = await seedTestUser(ctx.prisma, {
        phone: '7777777777',
        name: 'Other Retailer',
        role: Role.RETAILER,
      });

      const unauthRes = await ctx.patchJson(`/users/${otherRetailer.id}`, {
        isActive: false,
      });
      expect(unauthRes.status).toBe(401);

      const retailerToken = await loginWithOtp(ctx, retailer.phone);
      const forbiddenRes = await ctx.patchJson(
        `/users/${otherRetailer.id}`,
        { isActive: false },
        { authorization: `Bearer ${retailerToken}` },
      );
      expect(forbiddenRes.status).toBe(403);

      const unchanged = await ctx.prisma.client.user.findUnique({
        where: { id: otherRetailer.id },
      });
      expect(unchanged?.isActive).toBe(true);
    });

    it('deactivates a user, invalidates their active session, and blocks further OTP login', async () => {
      await seedTestUser(ctx.prisma, {
        phone: adminPhone,
        name: 'Admin User',
        role: Role.ADMIN,
      });
      const retailer = await seedTestUser(ctx.prisma, {
        phone: retailerPhone,
        name: 'Retailer User',
        role: Role.RETAILER,
      });

      const adminToken = await loginWithOtp(ctx, adminPhone);
      const retailerToken = await loginWithOtp(ctx, retailerPhone);

      // Prepare an unexpired OTP before deactivation to prove verify-otp also blocks it.
      await ctx.prisma.client.otpCode.create({
        data: {
          phone: retailerPhone,
          code: '246810',
          expiresAt: new Date(Date.now() + 60_000),
        },
      });

      const patchRes = await ctx.patchJson(
        `/users/${retailer.id}`,
        { isActive: false },
        { authorization: `Bearer ${adminToken}` },
      );
      const patchedUser = (await patchRes.json()) as AdminUserResponse;

      expect(patchRes.status).toBe(200);
      expect(patchedUser).toMatchObject({
        id: retailer.id,
        phone: retailerPhone,
        isActive: false,
      });

      const dbUser = await ctx.prisma.client.user.findUnique({
        where: { id: retailer.id },
      });
      expect(dbUser?.isActive).toBe(false);

      // Previously issued JWT must immediately stop working.
      const meAfterDeactivation = await ctx.getJson('/users/me', {
        authorization: `Bearer ${retailerToken}`,
      });
      expect(meAfterDeactivation.status).toBe(401);

      // Requesting a new OTP returns generic 200 without creating a fresh OTP record.
      const requestOtpRes = await ctx.postJson('/auth/request-otp', {
        phone: retailerPhone,
      });
      expect(requestOtpRes.status).toBe(200);

      const activeOtps = await ctx.prisma.client.otpCode.findMany({
        where: { phone: retailerPhone, consumedAt: null },
      });
      expect(activeOtps).toHaveLength(1);
      expect(activeOtps[0].code).toBe('246810');

      // Even the pre-existing unexpired OTP must be rejected for the deactivated user.
      const verifyRes = await ctx.postJson('/auth/verify-otp', {
        phone: retailerPhone,
        code: '246810',
      });
      const verifyBody = (await verifyRes.json()) as { message: string };
      expect(verifyRes.status).toBe(400);
      expect(verifyBody.message).toBe(INVALID_CREDENTIALS_MESSAGE);
    });

    it('reactivates a deactivated user and restores OTP login', async () => {
      await seedTestUser(ctx.prisma, {
        phone: adminPhone,
        name: 'Admin User',
        role: Role.ADMIN,
      });
      const retailer = await seedTestUser(ctx.prisma, {
        phone: retailerPhone,
        name: 'Retailer User',
        role: Role.RETAILER,
        isActive: false,
      });

      const adminToken = await loginWithOtp(ctx, adminPhone);
      const patchRes = await ctx.patchJson(
        `/users/${retailer.id}`,
        { isActive: true },
        { authorization: `Bearer ${adminToken}` },
      );
      const patchedUser = (await patchRes.json()) as AdminUserResponse;

      expect(patchRes.status).toBe(200);
      expect(patchedUser.isActive).toBe(true);

      const retailerToken = await loginWithOtp(ctx, retailerPhone);
      const meRes = await ctx.getJson('/users/me', {
        authorization: `Bearer ${retailerToken}`,
      });
      expect(meRes.status).toBe(200);
    });

    it('prevents an admin from deactivating themselves', async () => {
      const admin = await seedTestUser(ctx.prisma, {
        phone: adminPhone,
        name: 'Admin User',
        role: Role.ADMIN,
      });
      const adminToken = await loginWithOtp(ctx, adminPhone);

      const patchRes = await ctx.patchJson(
        `/users/${admin.id}`,
        { isActive: false },
        { authorization: `Bearer ${adminToken}` },
      );
      expect(patchRes.status).toBe(400);

      const dbAdmin = await ctx.prisma.client.user.findUnique({
        where: { id: admin.id },
      });
      expect(dbAdmin?.isActive).toBe(true);
    });

    it('returns 404 for an unknown user id and 400 for an invalid payload', async () => {
      const admin = await seedTestUser(ctx.prisma, {
        phone: adminPhone,
        name: 'Admin User',
        role: Role.ADMIN,
      });
      const adminToken = await loginWithOtp(ctx, adminPhone);

      const notFoundRes = await ctx.patchJson(
        '/users/00000000-0000-0000-0000-000000000000',
        { isActive: false },
        { authorization: `Bearer ${adminToken}` },
      );
      expect(notFoundRes.status).toBe(404);

      const invalidBodyRes = await ctx.patchJson(
        `/users/${admin.id}`,
        { isActive: 'not-a-boolean' },
        { authorization: `Bearer ${adminToken}` },
      );
      expect(invalidBodyRes.status).toBe(400);
    });
  });
});
