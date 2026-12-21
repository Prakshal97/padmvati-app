import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { PrismaClient, Prisma, Role } from './generated/prisma/client';
import type { User } from './generated/prisma/client';

const rootEnvPath = path.resolve(__dirname, '../../../.env');
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: rootEnvPath });
}

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

export const prisma = new PrismaClient({ adapter });

export { PrismaClient, Prisma, Role };
export type { User };
