# padmavati-backend

Backend monorepo for Padmavati (retail fintech: AEPS/DMT/BBPS/recharge), managed with **npm workspaces**.

## Prerequisites

- **Node.js** `>= 20` (recommended: `22`, see [`.nvmrc`](.nvmrc))
- **npm** (workspaces are managed with npm only — do not use pnpm, yarn, or turborepo)
- **Docker** with Docker Compose (for local PostgreSQL 16)

## Setup

Run these commands from the repository root in order:

```bash
# 1. Create the single root environment file
cp .env.example .env
# (PowerShell: Copy-Item .env.example .env)

# 2. Install workspace dependencies
npm install

# 3. Start local PostgreSQL 16
npm run db:up

# 4. Run database migrations (first time: pass -- --name init)
npm run db:migrate -- --name init

# 5. Seed the two initial users (idempotent)
npm run db:seed

# 6. Generate Prisma client, build @padmavati/database, and start @padmavati/api in watch mode
npm run dev
```

Seeded users:

- `9999999999` — `Admin User` (`ADMIN`)
- `8888888888` — `Test Retailer` (`RETAILER`)

Set `JWT_SECRET` in `.env` to a strong random value before running outside local development.

## Folder Structure

```text
padmavati-backend/
├── .env.example                 # Template for the single root .env
├── .gitignore
├── .nvmrc                       # Node 22
├── .prettierignore
├── .prettierrc                  # Root Prettier config
├── eslint.config.mjs            # Root-only ESLint flat config
├── package.json                 # npm workspaces & root scripts
├── tsconfig.base.json           # Shared TypeScript base config
├── docker/
│   └── docker-compose.yml       # Local PostgreSQL 16 only
├── packages/
│   └── database/                # @padmavati/database
│       ├── package.json
│       ├── prisma.config.ts     # Prisma 7 CLI config (loads root .env)
│       ├── tsconfig.json        # Extends ../../tsconfig.base.json
│       ├── prisma/
│       │   ├── schema.prisma    # Role enum + User model only
│       │   └── seed.ts          # Idempotent user seed script
│       └── src/
│           ├── generated/       # Git-ignored Prisma client output (CJS)
│           └── index.ts         # Exports prisma, PrismaClient, Prisma, Role, User
└── apps/
    └── api/                     # @padmavati/api (NestJS v11)
        ├── jest.config.js       # ts-jest (CommonJS)
        ├── nest-cli.json
        ├── package.json
        ├── tsconfig.json        # Extends ../../tsconfig.base.json
        ├── tsconfig.build.json  # Extends ./tsconfig.json
        └── src/
            ├── app.module.ts    # Root module (loads root .env via ConfigModule)
            ├── main.ts          # Bootstrap + global ValidationPipe
            ├── prisma/          # @Global() PrismaModule + PrismaService
            ├── health/          # GET /health
            ├── auth/            # OTP stub + JWT issuing + JwtAuthGuard + @CurrentUser
            └── users/           # GET /users/me
```

## Conventions for Adding a New Feature

1. **One folder per feature** under `apps/api/src/<feature>/`:
   - `<feature>.module.ts`
   - `<feature>.controller.ts`
   - `<feature>.service.ts`
   - `dto/` for request DTOs validated with `class-validator` / `class-transformer`
   - `*.spec.ts` unit tests next to the files they test
2. **Register the module** in `apps/api/src/app.module.ts`.
3. **Reuse auth**: import `AuthModule` in your feature module and protect routes with `@UseGuards(JwtAuthGuard)` and `@CurrentUser()`.
4. **Append-only schema changes**: add new models/fields/migrations cleanly in `packages/database/prisma/schema.prisma` without destructively rewriting applied migrations. After editing the schema:
   ```bash
   npm run db:migrate
   npm run db:generate
   npm run build --workspace=@padmavati/database
   ```
5. **Root configs only**: do not add ESLint, Prettier, or standalone TypeScript base configs inside `apps/*` or `packages/*`. Every workspace `tsconfig.json` must extend `../../tsconfig.base.json`.
6. **Stay on CommonJS / NestJS v11**: keep `@nestjs/*` on v11 (`@nestjs/config` on v4, `@nestjs/jwt` on v11) and `moduleFormat = "cjs"` in `schema.prisma` so Jest (`ts-jest`) stays compatible.

## API Endpoints

| Method | Path                | Auth           | Request Body                                  | Success Response                                     | Error Responses                                           |
| ------ | ------------------- | -------------- | --------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| `GET`  | `/health`           | Public         | —                                             | `200 { "status": "ok" }`                             | —                                                         |
| `POST` | `/auth/request-otp` | Public         | `{ "phone": "8888888888" }` _(10 digits)_     | `200 { "message": "OTP sent" }`                      | `400` validation error                                    |
| `POST` | `/auth/verify-otp`  | Public         | `{ "phone": "8888888888", "code": "123456" }` | `200 { "accessToken": "<jwt>" }`                     | `400` invalid phone/OTP (generic message)                 |
| `GET`  | `/users/me`         | `Bearer <jwt>` | —                                             | `200 { "id", "phone", "name", "role", "createdAt" }` | `401` missing/invalid/expired token, `404` user not found |

## Decisions

- **UUID primary keys**: `User.id` uses `@default(uuid())` so identifiers are non-sequential and safe to expose externally.
- **Stub OTP from env**: `POST /auth/request-otp` sends no SMS, writes nothing to the DB, and logs no sensitive data; `POST /auth/verify-otp` compares against `STUB_OTP` from the root `.env`.
- **`accessToken` response shape**: `POST /auth/verify-otp` returns `{ "accessToken": "<jwt>" }`.
- **`400` for wrong code or unknown phone**: both failure cases return the exact same `BadRequestException` message (`"Invalid phone number or OTP"`) so callers cannot enumerate registered phone numbers.
- **JWT payload**: `{ sub: user.id, phone: user.phone, role: user.role }`, signed with `JWT_SECRET` and expiring per `JWT_EXPIRES_IN` (default `1d`).
- **Single root `.env`**: one `.env` at the repository root is the source of truth, loaded by explicit path in `packages/database/prisma.config.ts`, `packages/database/prisma/seed.ts`, `packages/database/src/index.ts`, and Nest `ConfigModule`.
- **Scope guardrails**: `schema.prisma` contains only `enum Role` and `model User`; no `wallet/` or `ledger/` folders, no admin endpoints, and no roles guard exist in this scaffold.

## Root Scripts

| Script                              | Description                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run dev`                       | Generate Prisma client, build `@padmavati/database`, and start `@padmavati/api` in watch mode |
| `npm run build`                     | Build `@padmavati/database` then `@padmavati/api`                                             |
| `npm run start`                     | Start compiled API (`node dist/main`)                                                         |
| `npm run lint` / `npm run lint:fix` | Run ESLint across the monorepo                                                                |
| `npm run format`                    | Format all non-ignored files with Prettier                                                    |
| `npm test`                          | Run Jest tests across workspaces                                                              |
| `npm run db:up` / `npm run db:down` | Start / stop local PostgreSQL via Docker Compose                                              |
| `npm run db:generate`               | Generate Prisma client into `packages/database/src/generated/prisma`                          |
| `npm run db:migrate`                | Run `prisma migrate dev` (pass `-- --name <name>` to name a migration)                        |
| `npm run db:seed`                   | Run `prisma db seed` (`tsx prisma/seed.ts`)                                                   |
