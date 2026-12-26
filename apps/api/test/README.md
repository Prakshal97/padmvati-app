# API E2E Tests

End-to-end tests for `@padmavati/api` run against a dedicated **`padmavati_test`** PostgreSQL database (never `padmavati_dev`).

## Prerequisites

1. Start PostgreSQL:
   ```bash
   npm run db:up
   ```
2. Create the dedicated test database once:
   ```bash
   docker exec padmavati-postgres psql -U padmavati -d padmavati_dev -c "CREATE DATABASE padmavati_test;"
   ```
3. Apply Prisma migrations to `padmavati_test`:
   ```bash
   DATABASE_URL="postgresql://padmavati:padmavati@localhost:5432/padmavati_test?schema=public" npx --workspace=@padmavati/database prisma migrate deploy
   ```

## Running Tests

From the repository root:

```bash
npx jest --config apps/api/test/jest-e2e.json
```

Optional overrides:

- `TEST_DATABASE_URL`: explicit connection string for the test DB (must end with `_test`).
- If unset, `setup-env.ts` derives `padmavati_test` from `.env`'s `DATABASE_URL` and throws if the resolved database name does not end with `_test`.

## Files

- `jest-e2e.json`: Jest config for `test/*.e2e-spec.ts` (`maxWorkers: 1` for DB isolation).
- `tsconfig.e2e.json`: TypeScript config extending root `tsconfig.base.json`.
- `setup-env.ts`: Forces `DATABASE_URL` to `padmavati_test` before `@padmavati/database` is imported.
- `helpers/test-db-url.ts`: Zero-dependency test DB URL resolver and guard.
- `helpers/test-db.ts`: Live `current_database()` safety check, reset, and user-seeding helpers.
- `helpers/test-app.ts`: Shared helper booting the real `AppModule` with `main.ts`'s middleware on an ephemeral localhost port, exposing native `fetch` helpers.
- `app.e2e-spec.ts`: Smoke tests covering `/health`, OTP login success/failure paths, validation, and auth guards.
- `auth-users.e2e-spec.ts`: Full e2e coverage for OTP authentication, `GET /users` RBAC, and `PATCH /users/:id` activation/deactivation.
- `wallet.e2e-spec.ts`: E2E coverage for wallet credits, ledger/balance/activity consistency, insufficient-balance and concurrent debit protection, and `GET /wallet/me/transactions` pagination and user isolation.
- `services.e2e-spec.ts`: E2E coverage for KYC gating (`PENDING`/`REJECTED`/missing profile), verified `recharge`/`bbps`/`dmt`/`aeps` HTTP paths, non-debit AEPS operations, and `GET /wallet/me/statement` date filtering and totals.
- `commission-rules.e2e-spec.ts`: E2E coverage for `/commission/rules` RBAC, single-active-rule invariant, and validation.

## Design Decisions

- **No `package.json` changes**: Scope for this harness stays inside `apps/api/test` and `docs/`, so requests use Node's built-in `fetch` (`engines.node >= 20`) instead of adding `supertest`.
- **Middleware parity**: `apps/api/src/main.ts` currently only registers `ValidationPipe({ whitelist: true, transform: true })` and uses NestJS's default exception filter — `cookie-parser` is not yet installed or registered. `applyAppMiddleware()` mirrors `main.ts` directly and provides a `configure` hook in `createTestApp()` so new middleware/filters can be mirrored cleanly when added to `main.ts`.
