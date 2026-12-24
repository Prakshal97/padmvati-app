import type { AddressInfo } from 'node:net';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { assertConnectedToTestDatabase, assertTestDatabaseUrl } from './test-db';

export interface CreateTestAppOptions {
  /**
   * Optional hook for tests that need extra middleware/filters beyond what
   * apps/api/src/main.ts currently registers.
   */
  configure?: (app: INestApplication) => void;
}

export interface TestAppContext {
  app: INestApplication;
  prisma: PrismaService;
  baseUrl: string;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  getJson: (path: string, headers?: HeadersInit) => Promise<Response>;
  postJson: (path: string, body: unknown, headers?: HeadersInit) => Promise<Response>;
  patchJson: (path: string, body: unknown, headers?: HeadersInit) => Promise<Response>;
  close: () => Promise<void>;
}

/**
 * Mirrors apps/api/src/main.ts middleware and global config.
 *
 * Current state of apps/api/src/main.ts:
 * - Global ValidationPipe({ whitelist: true, transform: true }) is registered.
 * - Exception handling uses NestJS's default built-in HTTP exception filter.
 * - cookie-parser is NOT currently registered in main.ts (and not installed in package.json).
 *
 * When cookie-parser or a custom exception filter is added to apps/api/src/main.ts,
 * register the exact same middleware/filter here so e2e tests match production wiring.
 */
export function applyAppMiddleware(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
}

export async function createTestApp(options: CreateTestAppOptions = {}): Promise<TestAppContext> {
  assertTestDatabaseUrl(process.env.DATABASE_URL);

  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication({
    logger: false,
  });

  applyAppMiddleware(app);
  options.configure?.(app);

  // Bind to an ephemeral localhost port so tests never collide with a running dev server.
  await app.listen(0, '127.0.0.1');

  const address = app.getHttpServer().address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const prisma = app.get(PrismaService);
  await assertConnectedToTestDatabase(prisma);

  const request = async (path: string, init: RequestInit = {}): Promise<Response> => {
    return fetch(`${baseUrl}${path}`, init);
  };

  const getJson = async (path: string, headers?: HeadersInit): Promise<Response> => {
    return request(path, {
      method: 'GET',
      headers,
    });
  };

  const postJson = async (
    path: string,
    body: unknown,
    headers?: HeadersInit,
  ): Promise<Response> => {
    return request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    });
  };

  const patchJson = async (
    path: string,
    body: unknown,
    headers?: HeadersInit,
  ): Promise<Response> => {
    return request(path, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    });
  };

  const close = async (): Promise<void> => {
    await app.close();
  };

  return {
    app,
    prisma,
    baseUrl,
    request,
    getJson,
    postJson,
    patchJson,
    close,
  };
}
