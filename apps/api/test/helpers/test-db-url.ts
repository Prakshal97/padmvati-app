export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://padmavati:padmavati@localhost:5432/padmavati_test?schema=public';

export function resolveTestDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }

  if (process.env.DATABASE_URL) {
    const parsed = new URL(process.env.DATABASE_URL);
    const dbName = parsed.pathname.replace(/^\//, '');
    if (dbName.endsWith('_test')) {
      return parsed.toString();
    }
    parsed.pathname = '/padmavati_test';
    return parsed.toString();
  }

  return DEFAULT_TEST_DATABASE_URL;
}

export function extractDatabaseName(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  return parsed.pathname.replace(/^\//, '');
}

export function assertTestDatabaseUrl(databaseUrl: string | undefined): void {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set for e2e tests.');
  }

  const dbName = extractDatabaseName(databaseUrl);
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run e2e tests against non-test database "${dbName}". ` +
        'Set TEST_DATABASE_URL or DATABASE_URL to a database whose name ends with "_test" (e.g. padmavati_test).',
    );
  }
}
