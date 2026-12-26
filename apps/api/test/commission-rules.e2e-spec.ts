import { Role } from '@padmavati/database';
import type { CommissionRuleView } from '../src/commission/commission.service';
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

describe('Commission rules e2e (/commission/rules)', () => {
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

  it('enforces authentication and ADMIN-only write access', async () => {
    await seedTestUser(ctx.prisma, { phone: retailerPhone, role: Role.RETAILER });
    const retailerToken = await loginWithOtp(ctx, retailerPhone);

    const unauthGet = await ctx.getJson('/commission/rules');
    expect(unauthGet.status).toBe(401);

    const retailerGet = await ctx.getJson('/commission/rules', {
      authorization: `Bearer ${retailerToken}`,
    });
    expect(retailerGet.status).toBe(200);

    const retailerCreate = await ctx.postJson(
      '/commission/rules',
      { serviceType: 'RECHARGE', type: 'FIXED', value: { amountPaise: 250 } },
      { authorization: `Bearer ${retailerToken}` },
    );
    expect(retailerCreate.status).toBe(403);

    const retailerPatch = await ctx.patchJson(
      '/commission/rules/00000000-0000-0000-0000-000000000000',
      { isActive: false },
      { authorization: `Bearer ${retailerToken}` },
    );
    expect(retailerPatch.status).toBe(403);
  });

  it('keeps at most one active rule per serviceType when creating and updating rules', async () => {
    await seedTestUser(ctx.prisma, { phone: adminPhone, role: Role.ADMIN });
    const adminToken = await loginWithOtp(ctx, adminPhone);

    const firstRes = await ctx.postJson(
      '/commission/rules',
      { serviceType: 'RECHARGE', type: 'FIXED', value: { amountPaise: 200 } },
      { authorization: `Bearer ${adminToken}` },
    );
    const firstRule = (await firstRes.json()) as CommissionRuleView;
    expect(firstRes.status).toBe(201);
    expect(firstRule.isActive).toBe(true);

    const secondRes = await ctx.postJson(
      '/commission/rules',
      { serviceType: 'RECHARGE', type: 'PERCENTAGE', value: { percent: 1.5 } },
      { authorization: `Bearer ${adminToken}` },
    );
    const secondRule = (await secondRes.json()) as CommissionRuleView;
    expect(secondRes.status).toBe(201);
    expect(secondRule.isActive).toBe(true);

    const listRes = await ctx.getJson('/commission/rules?serviceType=RECHARGE', {
      authorization: `Bearer ${adminToken}`,
    });
    const rules = (await listRes.json()) as CommissionRuleView[];
    expect(listRes.status).toBe(200);
    expect(rules).toHaveLength(2);
    expect(rules.find((r) => r.id === firstRule.id)?.isActive).toBe(false);
    expect(rules.find((r) => r.id === secondRule.id)?.isActive).toBe(true);

    // Re-activating the first rule must deactivate the second.
    const reactivateRes = await ctx.patchJson(
      `/commission/rules/${firstRule.id}`,
      { isActive: true },
      { authorization: `Bearer ${adminToken}` },
    );
    expect(reactivateRes.status).toBe(200);

    const afterPatch = (await (
      await ctx.getJson('/commission/rules?serviceType=RECHARGE', {
        authorization: `Bearer ${adminToken}`,
      })
    ).json()) as CommissionRuleView[];
    expect(afterPatch.find((r) => r.id === firstRule.id)?.isActive).toBe(true);
    expect(afterPatch.find((r) => r.id === secondRule.id)?.isActive).toBe(false);
  });

  it('rejects invalid commission rule payloads, empty updates, and unknown rule ids', async () => {
    await seedTestUser(ctx.prisma, { phone: adminPhone, role: Role.ADMIN });
    const adminToken = await loginWithOtp(ctx, adminPhone);

    const invalidPercent = await ctx.postJson(
      '/commission/rules',
      { serviceType: 'BBPS', type: 'PERCENTAGE', value: { percent: 150 } },
      { authorization: `Bearer ${adminToken}` },
    );
    expect(invalidPercent.status).toBe(400);

    const validRuleRes = await ctx.postJson(
      '/commission/rules',
      { serviceType: 'BBPS', type: 'FIXED', value: { amountPaise: 100 } },
      { authorization: `Bearer ${adminToken}` },
    );
    const validRule = (await validRuleRes.json()) as CommissionRuleView;
    expect(validRuleRes.status).toBe(201);

    const emptyPatch = await ctx.patchJson(
      `/commission/rules/${validRule.id}`,
      {},
      { authorization: `Bearer ${adminToken}` },
    );
    expect(emptyPatch.status).toBe(400);

    const notFoundPatch = await ctx.patchJson(
      '/commission/rules/00000000-0000-0000-0000-000000000000',
      { isActive: false },
      { authorization: `Bearer ${adminToken}` },
    );
    expect(notFoundPatch.status).toBe(404);
  });
});
