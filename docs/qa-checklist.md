# Padmavati QA Checklist Template

> **Living document** — copy this template into each QA review / PR comment and extend sections as new features ship.

## 1. Quick Context (For New Reviewers)

Padmavati is a retail fintech platform for **Customer Service Points (CSPs / retail agents)** offering AEPS (cash withdrawal, balance enquiry, mini statement), DMT (domestic money transfer), BBPS/recharges, and prepaid agent wallets with commission and day-end settlement.

- **Key roles**: `ADMIN` (back-office management, agent activation) and `RETAILER` (CSP agent performing transactions).
- **Monorepo layout**: `apps/api` (NestJS backend + Prisma/PostgreSQL), `apps/retailer-web` (agent portal), `apps/admin-web` (admin portal), `packages/database` (Prisma schema & migrations).
- **API e2e suite**: run against the dedicated **`padmavati_test`** database (never `padmavati_dev`):
  ```bash
  npx jest --config apps/api/test/jest-e2e.json
  ```
  See [`apps/api/test/README.md`](../apps/api/test/README.md) for one-time test DB creation and migrations.

---

## 2. Review Header

- **Feature / Task**: `<name>`
- **PR Link / Branch**: `<url / branch>`
- **Reviewer / Date**: `<name / YYYY-MM-DD>`
- **Scope**: `[ ] API` `[ ] Retailer Web` `[ ] Admin Web` `[ ] Database`
- **Result**: `[ ] PASS` `[ ] PASS WITH NOTES` `[ ] FAIL`

---

## 3. API Endpoint Checklist

Verify against the running API (and add/run e2e tests in `apps/api/test/`):

- [ ] **Happy path**: Correct HTTP status code and exact documented response JSON shape.
- [ ] **Auth & roles**: Unauthenticated requests return `401`; wrong role returns `403`; inactive users cannot authenticate or transact.
- [ ] **Input validation**: Missing, wrong-type, negative, zero, oversized, or extra fields return `400` with clear validation errors (`ValidationPipe`).
- [ ] **Error consistency**: Errors do not leak stack traces, SQL errors, or whether a phone/account exists (e.g., generic login failure message).
- [ ] **Database state**: Expected rows are created/updated in PostgreSQL; no unintended writes on failed requests.
- [ ] **Idempotency & concurrency** _(money/OTP paths)_: Retrying the same request does not double-debit, double-credit, or reuse a consumed OTP/token.
- [ ] **Fintech / Padmavati invariants** _(if applicable)_: Exact arithmetic (no floating-point drift), wallet cannot go negative unless specified, commission matches rule, ledger entries balance.
- [ ] **Security & privacy**: Sensitive data (Aadhaar, PAN, bank account numbers, OTPs, JWT secrets) is never leaked in responses, URLs, or logs.

---

## 4. Money-Moving Endpoint Checklist (Required for Wallet / AEPS / DMT / BBPS / Settlement)

> A bug in a money-moving endpoint is a **real financial bug** (lost or fabricated money), never cosmetic. Any failure below is an automatic **FAIL**.

- [ ] **Insufficient-balance regression _(MOST CRITICAL)_**: Attempting a debit even `1` paisa above the current balance is rejected (`400` `Insufficient wallet balance`) and changes **nothing** — verify `Wallet.balanceInPaise`, `GET /wallet/me/balance`, `Transaction` count, `LedgerEntry` count, `ActivityLog` count, and `SUM(LedgerEntry.delta)` are all identical before and after the failed attempt.
- [ ] **KYC gating _(REQUIRED FOR COMPLIANCE)_**: Every money-moving `/services/*` endpoint rejects retailers with `PENDING` KYC, `REJECTED` KYC, or no `RetailerProfile` with `403` (`Verified retailer KYC is required`) and writes nothing to wallet/transactions/ledger/activity logs. Only `VERIFIED` retailers may transact. Confirm explicitly whether read-only/non-debit service operations (e.g., AEPS `BALANCE_ENQUIRY` / `MINI_STATEMENT`) should also require `VERIFIED` KYC.
- [ ] **Exact-balance boundary**: Debiting the exact remaining balance succeeds and leaves `0` paise (`0.00`), with a matching negative `LedgerEntry`; a subsequent `1`-paisa debit is then rejected.
- [ ] **Cross-table atomicity on success**: Every successful credit/debit updates `Wallet.balanceInPaise`, creates a `Transaction`, creates a matching `LedgerEntry` (`delta` and `resultingBalance`), and writes an `ActivityLog` entry inside a single DB transaction.
- [ ] **No negative or non-integer amounts**: `0`, negative numbers, decimals/floats, and values above the configured max are rejected with `400` before creating any wallet or ledger rows.
- [ ] **Ledger reconciliation**: `SUM(LedgerEntry.delta)` for a wallet always equals `Wallet.balanceInPaise` and `GET /wallet/me/balance`.
- [ ] **Concurrency / double-spend protection**: Concurrent debits whose sum exceeds the balance cannot both succeed (only the safe subset commits under `Serializable` isolation; final balance never goes negative).
- [ ] **Exact integer arithmetic**: All money is stored and computed in integer paise (`BigInt`), formatted to rupees only for display — no floating-point math.
- [ ] **User isolation**: One authenticated user can never read or move funds in another user's wallet.
- [ ] **Auth & active-account gating**: Unauthenticated (`401`) and deactivated users (`401`) cannot access balances, history, or credit/debit operations.

---

## 5. New Page / UI Checklist (`retailer-web` / `admin-web`)

- [ ] **Loads & routes cleanly**: No 404s, broken links, hydration errors, or uncaught console/network errors.
- [ ] **Auth gating**: Logged-out users are redirected to login; `RETAILER` cannot access `ADMIN` pages and vice versa.
- [ ] **States handled**: Loading indicator, empty state, success feedback, and readable API error messages all work.
- [ ] **Forms & validation**: Inline validation blocks invalid submits; submit button prevents double-clicking while in flight.
- [ ] **Real data wired**: Displays actual API data (no leftover hardcoded mock data where live endpoints exist).
- [ ] **Layout & usability**: Usable on desktop and mobile widths; clear labels, currency formatting (`₹`), and masked sensitive values.

---

## 6. Passing vs. Failing Review Criteria

| Verdict             | Criteria                                                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PASS**            | All acceptance criteria verified; all relevant API/UI checks pass; e2e/unit tests and lint pass; zero data-integrity, auth, or security issues.                                                                                                   |
| **PASS WITH NOTES** | Core flow works and is safe to merge; only minor polish items remain (copy tweaks, low-risk formatting, non-blocking follow-ups tracked in the review).                                                                                           |
| **FAIL**            | Any acceptance criterion missing; crash or `500` on normal/edge input; broken auth/role guard; wrong money/wallet/commission math; DB corruption or double-processing; leaked secret/PII; failing tests or unapproved changes outside task scope. |

---

## 7. Known Baseline Gaps (Track as Features Evolve)

- `apps/api/src/main.ts` currently registers `ValidationPipe` only — `cookie-parser` and a custom global exception filter are not yet added. Update `apps/api/test/helpers/test-app.ts` once they land in `main.ts`.
- `AuthService.requestOtp` currently logs generated OTPs (`Logger.log`) for local development; ensure production SMS delivery removes OTP values from logs.

---

## 8. Findings / Defect Log

| #   | Area                               | Severity (`Blocker` / `Major` / `Minor`) | Steps to Reproduce                                                                                               | Expected vs. Actual                                                                                                                                                                                   | Status |
| --- | ---------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | `POST /services/aeps` (KYC gating) | `Major` (confirm intent)                 | Seed a retailer with `kycStatus: 'PENDING'`, call `POST /services/aeps` with `BALANCE_ENQUIRY`/`MINI_STATEMENT`. | Task expects `403` across every `/services/*` endpoint; currently only `WITHDRAWAL` calls `requireVerifiedKyc()`. `BALANCE_ENQUIRY` and `MINI_STATEMENT` return `201` (simulated, no balance change). | Open   |

---

## 9. Completed Feature Checklists

### Auth & User Management (`apps/api/test/auth-users.e2e-spec.ts`)

- **Verdict**: `PASS`
- **Database**: `padmavati_test` (migrated with all current Prisma migrations, isolated from `padmavati_dev`)
- **Automated e2e checks verified**:
  - [x] `POST /auth/request-otp` → `POST /auth/verify-otp` with the generated 6-digit OTP returns `200` and a usable Bearer JWT (`GET /users/me` returns `200` with matching `id`, `phone`, `name`, `role`, `createdAt`).
  - [x] `POST /auth/verify-otp` with a wrong OTP code returns `400` (`Invalid phone number or OTP`) and leaves the valid OTP unconsumed.
  - [x] `POST /auth/verify-otp` with an expired OTP returns `400` (`Invalid phone number or OTP`).
  - [x] Requesting a second OTP for the same phone invalidates the previous unconsumed OTP.
  - [x] Missing or tampered Bearer tokens on `GET /users/me` return `401`.
  - [x] `GET /users` returns `401` when unauthenticated, `403` for a `RETAILER`, and `200` with the user list (`isActive` included, ordered by `createdAt`) for an `ADMIN`.
  - [x] `PATCH /users/:id` returns `401` when unauthenticated and `403` for a `RETAILER` (target user remains active in DB).
  - [x] `PATCH /users/:id` with `{ isActive: false }` by an `ADMIN` returns `200`, persists `isActive: false`, immediately invalidates the user's existing JWT (`GET /users/me` → `401`), prevents new OTPs from being generated, and rejects even a pre-existing unexpired OTP (`400`).
  - [x] `PATCH /users/:id` with `{ isActive: true }` by an `ADMIN` reactivates the user and restores OTP login.
  - [x] Self-deactivation (`PATCH /users/<adminId>` `{ isActive: false }`) is rejected with `400` and leaves the admin active.
  - [x] Unknown user ID returns `404`; non-boolean `isActive` payload returns `400` via `ValidationPipe`.

### Wallet & Transaction Pipeline (`apps/api/test/wallet.e2e-spec.ts`)

- **Verdict**: `PASS`
- **Database**: `padmavati_test` (isolated from `padmavati_dev`)
- **Automated e2e checks verified**:
  - [x] `POST /wallet/me/mock-credit` and `GET /wallet/me/balance` reject unauthenticated requests (`401`).
  - [x] Invalid `amountInPaise` (`0`, negative, decimal, over `MAX_MOCK_CREDIT_IN_PAISE`) returns `400` and writes zero wallet/transaction/ledger/activity rows.
  - [x] Successful credit creates/updates `Wallet.balanceInPaise`, creates a `SUCCESS` `MOCK_CREDIT` `Transaction`, a matching positive `LedgerEntry`, and an `ActivityLog` entry; `GET /wallet/me/balance` matches exactly.
  - [x] Sequential credits accumulate accurately in integer paise and keep `SUM(LedgerEntry.delta)` equal to `Wallet.balanceInPaise`.
  - [x] **Insufficient-balance regression**: Debit of `balance + 1` paisa via `WalletService.applyTransaction()` fails with `BadRequestException` and leaves `Wallet.balanceInPaise`, `GET /wallet/me/balance`, `Transaction` count, `LedgerEntry` count, `ActivityLog` count, and ledger sum completely unchanged.
  - [x] Exact-balance debit drains to `0` (`0.00`) with a matching negative `LedgerEntry`; a subsequent `1`-paisa debit is rejected.
  - [x] Concurrent debits whose sum exceeds the balance only allow one to succeed (`Serializable` isolation), leaving balance positive (`2000` paise out of `5000`).
  - [x] Debit for a user with no wallet returns `NotFoundException`; non-positive debit returns `BadRequestException`.
  - [x] `GET /wallet/me/transactions` rejects unauthenticated (`401`), missing wallet (`404`), and invalid `page`/`limit` (`400`), paginates newest-first with accurate totals and zero gaps/duplicates, returns empty `data` past the final page, and isolates balances/transactions between users.
- **Note**: No public HTTP debit endpoint existed when `wallet.e2e-spec.ts` was written (PR #14), so those debit cases invoke `WalletService.applyTransaction()` directly. Real HTTP debit paths (`/services/recharge`, `/services/bbps`, `/services/dmt`, `/services/aeps`) are now covered in `services.e2e-spec.ts`.

### Retailer Services, KYC Gating & Wallet Statement (`apps/api/test/services.e2e-spec.ts`)

- **Verdict**: `PASS WITH NOTES` (see Finding #1 on AEPS non-debit KYC gating)
- **Database**: `padmavati_test` (migrated through `20261225082204_add_commission_rule`)
- **Automated e2e checks verified**:
  - [x] `PENDING` KYC retailer receives `403` from `POST /services/recharge`, `POST /services/bbps`, `POST /services/dmt`, and `POST /services/aeps` (`WITHDRAWAL`), with zero balance/transaction/ledger/activity changes.
  - [x] `REJECTED` KYC and retailers with no `RetailerProfile` receive `403` on all four debiting service endpoints.
  - [x] `VERIFIED` retailer successfully executes recharge, BBPS, DMT, and AEPS withdrawal over HTTP; final balance, ledger sum, transaction count, ledger count, and activity count all reconcile exactly.
  - [x] Over-limit HTTP debit (`POST /services/recharge` with `balance + 1` paisa) returns `400` and leaves balance and DB counts unchanged.
  - [x] AEPS `BALANCE_ENQUIRY` and `MINI_STATEMENT` return simulated responses and make zero changes to wallet balance or DB rows.
  - [x] `GET /wallet/me/statement` rejects unauthenticated (`401`), missing wallet (`404`), and invalid date range/format (`400`), excludes out-of-range transactions, and matches exact `totalCreditsInPaise`, `totalDebitsInPaise`, and `netChangeInPaise`.
  - [x] Documented current `PENDING` KYC behavior on AEPS `BALANCE_ENQUIRY` and `MINI_STATEMENT` (Finding #1 above).

### Commission Rules (`apps/api/test/commission-rules.e2e-spec.ts`)

- **Verdict**: `PASS`
- **Automated e2e checks verified**:
  - [x] `GET /commission/rules` rejects unauthenticated (`401`) and allows authenticated `RETAILER`/`ADMIN` (`200`); `POST` and `PATCH` reject `RETAILER` (`403`).
  - [x] Creating or reactivating a rule for a `serviceType` automatically deactivates the previously active rule for that `serviceType`.
  - [x] Invalid values (`percent: 150`), empty `PATCH` bodies (`400`), and unknown rule IDs (`404`) are handled cleanly.
- **Note**: Commission rules are currently standalone CRUD + calculation logic and are not yet auto-credited during `/services/*` transactions.
