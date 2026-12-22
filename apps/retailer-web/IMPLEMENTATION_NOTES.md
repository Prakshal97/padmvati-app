# Retailer Portal Implementation Notes

Frontend scaffold for the Padmavati Retailer Portal (`apps/retailer-web`), built with Next.js (App Router), TypeScript, Tailwind CSS v4, React, and Lucide React.

## Project Structure

```text
apps/retailer-web/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── page.tsx                       # Redirects to /dashboard or /login based on session
│   ├── login/
│   │   └── page.tsx                   # OTP login route (renders components/LoginForm.tsx)
│   └── dashboard/
│       ├── layout.tsx                 # Protected shell wrapper (renders DashboardLayout)
│       ├── page.tsx                   # Home overview, backend health check, service shortcuts
│       ├── wallet/page.tsx            # Coming Soon placeholder
│       ├── recharge/page.tsx          # Coming Soon placeholder
│       ├── dmt/page.tsx               # Coming Soon placeholder
│       ├── bbps/page.tsx              # Coming Soon placeholder
│       ├── aeps/page.tsx              # Coming Soon placeholder
│       ├── reports/page.tsx           # Coming Soon placeholder
│       └── transactions/page.tsx      # Coming Soon placeholder
├── components/
│   ├── BrandMark.tsx                  # Reusable geometric Padmavati mark
│   ├── ConnectionStatus.tsx           # Dynamic GET /health indicator
│   ├── DashboardLayout.tsx            # Auth guard, /users/me fetch, shell layout
│   ├── Header.tsx                     # Breadcrumb, page title, user profile, logout
│   ├── LoginForm.tsx                  # Two-step OTP login UI and validation
│   ├── ServicePlaceholder.tsx         # Shared Coming Soon template for 7 service routes
│   └── Sidebar.tsx                    # Responsive desktop/mobile dark navy navigation
├── lib/
│   ├── api.ts                         # Configurable API client & typed backend endpoints
│   ├── auth.ts                        # Browser token storage helpers & expiry check
│   └── services.ts                    # Centralized navigation & service metadata
├── public/
├── .env.example
├── .gitignore
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── postcss.config.mjs
├── tsconfig.json
└── IMPLEMENTATION_NOTES.md
```

## Installing Dependencies

All changes are strictly scoped to `apps/retailer-web/`. Because the monorepo root defines `"workspaces": ["apps/*", "packages/*"]`, running a standard `npm install` would normally update the root `package-lock.json`.

To install dependencies locally inside `apps/retailer-web` without modifying any root-level files:

```bash
cd apps/retailer-web
npm install --workspaces=false
```

## Running the Frontend

```bash
cd apps/retailer-web

# Copy environment template
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local

# Development server (port 3001 to avoid conflicting with backend port 3000)
npm run dev

# Type checking
npm run typecheck

# ESLint
npm run lint

# Production build & start (port 3001)
npm run build
npm run start
```

The dev and start scripts run on **`http://localhost:3001`** because `@padmavati/api` defaults to **`http://localhost:3000`** (`apps/api/src/main.ts` reads `PORT` with fallback `3000`).

## Environment Variables

Defined in `apps/retailer-web/.env.example`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000` | Base URL of the Padmavati NestJS API (`@padmavati/api`). |
| `NEXT_PUBLIC_USE_API_PROXY` | `true` | Routes browser requests through `/api/*` via Next.js rewrites to avoid CORS errors against the unmodified backend. Set to `false` only if backend CORS is enabled. |

## Backend API Endpoints Used

Verified against `apps/api/src/`:

| Method | Path | Request Body / Auth | Response | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Public | `200 { "status": "ok" }` | Checked automatically on dashboard load and on Refresh. |
| `POST` | `/auth/request-otp` | `{ "phone": "8888888888" }` (`^\d{10}$`) | `200 { "message": "OTP sent" }` | Stubbed on backend: sends no SMS and writes nothing to DB. |
| `POST` | `/auth/verify-otp` | `{ "phone": "8888888888", "code": "123456" }` | `200 { "accessToken": "<jwt>" }` | Returns `400` with generic message on invalid phone/OTP. |
| `GET` | `/users/me` | `Authorization: Bearer <jwt>` | `200 { "id", "phone", "name", "role", "createdAt" }` | Used in dashboard header to display real profile info without inventing user data. |

No backend logout endpoint exists, so logout clears the client-side session only and redirects to `/login`.

## CORS Handling

`apps/api/src/main.ts` does not call `app.enableCors()`. To avoid modifying backend code while supporting browser requests from `http://localhost:3001`:

- `next.config.ts` defines a rewrite rule mapping `/api/:path*` → `${NEXT_PUBLIC_API_URL}/:path*`.
- `lib/api.ts` sends browser requests to `/api/...` by default (same-origin), so no CORS preflight is triggered.
- Note: Next.js reads `NEXT_PUBLIC_API_URL` when loading `next.config.ts`, so restarting the dev server or rebuilding is required after changing `NEXT_PUBLIC_API_URL`.

## Authentication Flow & Token Storage

1. Unauthenticated visitors to `/` or any `/dashboard/*` route are redirected to `/login`.
2. Users enter a 10-digit mobile number (validated with `/^\d{10}$/` matching `RequestOtpDto`).
3. Submitting calls `POST /auth/request-otp`. On success, the OTP step opens with an explicit notice stating that SMS delivery is stubbed in the backend environment.
4. Submitting the OTP calls `POST /auth/verify-otp`. On success, `accessToken` is saved and the user is redirected to `/dashboard`.
5. The JWT is never rendered in the UI.
6. Protected dashboard routes verify that a stored, non-expired token exists on mount, and call `GET /users/me`. A `401` response clears the token and redirects to `/login`.
7. Logout removes the stored token and redirects to `/login`.

### Token Storage Decision & Trade-offs

- **Choice:** `window.localStorage` under the key `padmavati_retailer_access_token` (`lib/auth.ts`).
- **Why:** The existing backend returns `{ accessToken }` in the JSON body and does not set `HttpOnly` cookies, and backend modifications are out of scope for this task.
- **Security trade-offs:** `localStorage` is readable by any JavaScript executing on the page, making it vulnerable to XSS attacks. It does **not** provide the same protection as `HttpOnly; Secure; SameSite` cookies. Before production deployment, consider updating the backend to issue `HttpOnly`, `Secure`, `SameSite` session cookies (or introducing a dedicated BFF auth route handler) and adding CSRF protection.

Client-side decoding of the JWT `exp` claim in `lib/auth.ts` is strictly a UX convenience to drop obviously expired tokens; signature verification always happens on the backend.

## Health Check Implementation

`components/ConnectionStatus.tsx` invokes `checkHealth()` (`GET /health`) on mount and when the user clicks **Refresh**.

- **Checking...** with spinner while the request is in flight.
- **Connected** (green badge) only when the backend returns HTTP 200 with `{ "status": "ok" }`.
- **Disconnected** (red badge) when the request fails, times out/errors, or returns an unexpected response payload.

## Assumptions & Limitations

- **Root ESLint convention:** The monorepo README notes root-only ESLint configuration, while this task strictly forbids modifying root files and requires running ESLint inside `apps/retailer-web` with React/Next rules. A local `apps/retailer-web/eslint.config.mjs` was therefore included without modifying root config.
- **TypeScript config:** `apps/retailer-web/tsconfig.json` extends `../../tsconfig.base.json` as documented in the root README and overrides module/JSX settings required by Next.js App Router.
- **Service modules:** All seven service routes (`Wallet`, `Recharge`, `DMT`, `BBPS`, `AEPS`, `Reports`, `Transaction History`) are intentionally placeholder pages with no operational functionality or mock data.
- **User role gating:** The frontend does not block `ADMIN` tokens from signing in because no frontend role-restriction endpoint or rule was requested.
- **Live backend integration:** See the test summary below for whether `@padmavati/api` / PostgreSQL were running during verification.

## Verification & Commands Executed

Commands executed from `apps/retailer-web/`:

- `npm install --workspaces=false` — installed local dependencies without modifying root `package.json` or root `package-lock.json` (exit code 0).
- `npm run typecheck` (`tsc --noEmit`) — passed with 0 errors (exit code 0).
- `npm run lint` (`eslint .`) — passed with 0 errors and 0 warnings (exit code 0).
- `npm run build` (`next build`) — compiled and prerendered all 13 static routes cleanly (exit code 0).
- `npm run dev` (`next dev -p 3001`) — started on `http://localhost:3001`.
  - HTTP smoke tests returned `200 OK` with expected `<title>` tags for `/`, `/login`, `/dashboard`, `/dashboard/wallet`, `/dashboard/recharge`, `/dashboard/dmt`, `/dashboard/bbps`, `/dashboard/aeps`, `/dashboard/reports`, and `/dashboard/transactions`.
  - Proxy smoke tests to `/api/health` and `POST /api/auth/request-otp` returned HTTP `500` as expected because `@padmavati/api` was not running on `http://localhost:3000`.

### Not Verified in This Environment

- **Live backend integration (`@padmavati/api` + PostgreSQL):** The root `.env` file and root `node_modules` were absent and no backend server was listening on `http://localhost:3000`, so end-to-end OTP request/verification, `/users/me`, and live `{ "status": "ok" }` health responses could not be executed against the running API.
- **Interactive browser verification:** Chrome remote debugging (`DevToolsActivePort`) was unavailable on this machine, so visual layout inspection, interactive click-through of the mobile drawer, client-side redirects, and form interaction checks were not executed in a live browser.
