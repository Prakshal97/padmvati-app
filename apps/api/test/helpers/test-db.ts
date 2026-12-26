import { type Prisma, Role, type User } from '@padmavati/database';
import type { PrismaService } from '../../src/prisma/prisma.service';
import {
  DEFAULT_TEST_DATABASE_URL,
  assertTestDatabaseUrl,
  extractDatabaseName,
  resolveTestDatabaseUrl,
} from './test-db-url';

export {
  DEFAULT_TEST_DATABASE_URL,
  assertTestDatabaseUrl,
  extractDatabaseName,
  resolveTestDatabaseUrl,
};

export async function assertConnectedToTestDatabase(prisma: PrismaService): Promise<void> {
  assertTestDatabaseUrl(process.env.DATABASE_URL);

  const rows = await prisma.client.$queryRaw<Array<{ db: string }>>`
    SELECT current_database() AS db
  `;
  const activeDb = rows[0]?.db;
  if (!activeDb || !activeDb.endsWith('_test')) {
    throw new Error(
      `Refusing to run e2e tests: active PostgreSQL connection is "${activeDb ?? 'unknown'}", not a *_test database.`,
    );
  }
}

export async function resetTestDatabase(prisma: PrismaService): Promise<void> {
  await assertConnectedToTestDatabase(prisma);

  await prisma.client.commissionRule.deleteMany();
  await prisma.client.activityLog.deleteMany();
  await prisma.client.ledgerEntry.deleteMany();
  await prisma.client.transaction.deleteMany();
  await prisma.client.wallet.deleteMany();
  await prisma.client.retailerProfile.deleteMany();
  await prisma.client.otpCode.deleteMany();
  await prisma.client.user.deleteMany();
}

export interface SeedTestUserOptions {
  phone?: string;
  name?: string;
  role?: Role;
  isActive?: boolean;
}

export async function seedTestUser(
  prisma: PrismaService,
  options: SeedTestUserOptions = {},
): Promise<User> {
  await assertConnectedToTestDatabase(prisma);

  return prisma.client.user.create({
    data: {
      phone: options.phone ?? '8888888888',
      name: options.name ?? 'Test Retailer',
      role: options.role ?? Role.RETAILER,
      isActive: options.isActive ?? true,
    },
  });
}

export type RetailerKycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface SeedRetailerProfileOptions {
  shopName?: string;
  address?: string;
  kycStatus?: RetailerKycStatus;
}

export async function seedRetailerProfile(
  prisma: PrismaService,
  userId: string,
  options: SeedRetailerProfileOptions = {},
): Promise<Prisma.RetailerProfileGetPayload<Prisma.RetailerProfileDefaultArgs>> {
  await assertConnectedToTestDatabase(prisma);

  return prisma.client.retailerProfile.create({
    data: {
      userId,
      shopName: options.shopName ?? 'Test Kirana Store',
      address: options.address ?? '12 Main Market, Jaipur',
      kycStatus: options.kycStatus ?? 'PENDING',
    },
  });
}
