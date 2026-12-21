import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { PrismaClient, Role } from '../src/generated/prisma/client';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set. Ensure .env exists at the repository root.');
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

const seedUsers = [
  { phone: '9999999999', name: 'Admin User', role: Role.ADMIN },
  { phone: '8888888888', name: 'Test Retailer', role: Role.RETAILER },
] as const;

async function main(): Promise<void> {
  for (const user of seedUsers) {
    await prisma.user.upsert({
      where: { phone: user.phone },
      update: { name: user.name, role: user.role },
      create: { phone: user.phone, name: user.name, role: user.role },
    });
  }

  console.log(`Seeded ${seedUsers.length} users.`);
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
