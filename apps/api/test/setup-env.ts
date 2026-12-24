import path from 'node:path';
import dotenv from 'dotenv';
// IMPORTANT: keep this import zero-dependency so @padmavati/database is NOT loaded
// before process.env.DATABASE_URL is overridden to the test database below.
import { assertTestDatabaseUrl, resolveTestDatabaseUrl } from './helpers/test-db-url';

// Load root .env first without overriding variables already supplied by the shell/CI.
const rootEnvPath = path.resolve(__dirname, '../../../.env');
dotenv.config({ path: rootEnvPath, quiet: true });

// Force DATABASE_URL to the dedicated test database BEFORE @padmavati/database
// is imported anywhere, since packages/database/src/index.ts instantiates its
// PrismaClient eagerly at module load time.
const testDatabaseUrl = resolveTestDatabaseUrl();
assertTestDatabaseUrl(testDatabaseUrl);
process.env.DATABASE_URL = testDatabaseUrl;

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'padmavati-e2e-test-jwt-secret';
}

if (!process.env.JWT_EXPIRES_IN) {
  process.env.JWT_EXPIRES_IN = '1h';
}
