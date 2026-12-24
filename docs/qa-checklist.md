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

## 4. New Page / UI Checklist (`retailer-web` / `admin-web`)

- [ ] **Loads & routes cleanly**: No 404s, broken links, hydration errors, or uncaught console/network errors.
- [ ] **Auth gating**: Logged-out users are redirected to login; `RETAILER` cannot access `ADMIN` pages and vice versa.
- [ ] **States handled**: Loading indicator, empty state, success feedback, and readable API error messages all work.
- [ ] **Forms & validation**: Inline validation blocks invalid submits; submit button prevents double-clicking while in flight.
- [ ] **Real data wired**: Displays actual API data (no leftover hardcoded mock data where live endpoints exist).
- [ ] **Layout & usability**: Usable on desktop and mobile widths; clear labels, currency formatting (`₹`), and masked sensitive values.

---

## 5. Passing vs. Failing Review Criteria

| Verdict             | Criteria                                                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PASS**            | All acceptance criteria verified; all relevant API/UI checks pass; e2e/unit tests and lint pass; zero data-integrity, auth, or security issues.                                                                                                   |
| **PASS WITH NOTES** | Core flow works and is safe to merge; only minor polish items remain (copy tweaks, low-risk formatting, non-blocking follow-ups tracked in the review).                                                                                           |
| **FAIL**            | Any acceptance criterion missing; crash or `500` on normal/edge input; broken auth/role guard; wrong money/wallet/commission math; DB corruption or double-processing; leaked secret/PII; failing tests or unapproved changes outside task scope. |

---

## 6. Known Baseline Gaps (Track as Features Evolve)

- `apps/api/src/main.ts` currently registers `ValidationPipe` only — `cookie-parser` and a custom global exception filter are not yet added. Update `apps/api/test/helpers/test-app.ts` once they land in `main.ts`.
- `AuthService.requestOtp` currently logs generated OTPs (`Logger.log`) for local development; ensure production SMS delivery removes OTP values from logs.

---

## 7. Findings / Defect Log

| #   | Area | Severity (`Blocker` / `Major` / `Minor`) | Steps to Reproduce | Expected vs. Actual | Status |
| --- | ---- | ---------------------------------------- | ------------------ | ------------------- | ------ |
| 1   |      |                                          |                    |                     |        |

---

## 8. Completed Feature Checklists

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
