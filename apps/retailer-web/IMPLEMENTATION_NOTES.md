# Retailer Portal Implementation Notes

Frontend for the Padmavati Retailer Portal (`apps/retailer-web`), built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, and Lucide React.

Updated for **Day-2 Real Mobile + OTP Authentication** against `@padmavati/api`.

## Project Structure

```text
apps/retailer-web/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── page.tsx                       # Redirects to /dashboard (if token present) or /login
│   ├── login/
│   │   └── page.tsx                   # OTP login route (renders components/LoginForm.tsx)
│   └── dashboard/
│       ├── layout.tsx                 # Shared protected shell wrapper (DashboardLayout)
│       ├── page.tsx                   # Overview, backend health check, service shortcuts
│       ├── wallet/page.tsx            # Coming Soon placeholder
│       ├── recharge/page.tsx          # Coming Soon placeholder
│       ├── dmt/page.tsx               # Coming Soon placeholder
│       ├── bbps/page.tsx              # Coming Soon placeholder
│       ├── aeps/page.tsx              # Coming Soon placeholder
│       ├── reports/page.tsx           # Coming Soon placeholder
│       └── transactions/page.tsx      # Coming Soon placeholder
├── components/
│   ├── BrandMark.tsx                  # Padmavati geometric mark
│   ├── ConnectionStatus.tsx           # Dynamic GET /health indicator
│   ├── DashboardLayout.tsx            # Backend-validated auth guard + shell layout
│   ├── Header.tsx                     # Breadcrumb, title, real user profile, logout
│   ├── LoginForm.tsx                  # Two-step real OTP authentication form
│   ├── ServicePlaceholder.tsx         # Shared Coming Soon template for 7 service routes
│   └── Sidebar.tsx                    # Responsive desktop/mobile dark navy navigation
├── lib/
│   ├── api.ts                         # Centralized API client (NEXT_PUBLIC_API_URL + proxy)
│   ├── auth.ts                        # localStorage JWT helpers (retailer_access_token)
│   └── services.ts                    # Navigation and service route metadata
├── public/
├── .env.example
├── .gitignore
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── package-lock.json
├── postcss.config.mjs
├── tsconfig.json
└── IMPLEMENTATION_NOTES.md
```

## Installing & Running

All changes are strictly scoped to `apps/retailer-web/`. To install locally without modifying the root `package-lock.json`:

```bash
cd apps/retailer-web
npm install --workspaces=false
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npm run dev                  # http://localhost:3001
```

Checks:

```bash
npm run typecheck
npm run lint
npm run build
```

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000` | Base URL of `@padmavati/api`. |
| `NEXT_PUBLIC_USE_API_PROXY` | `true` | Proxies browser requests through `/api/*` via Next.js rewrites to avoid CORS errors against the unmodified backend. |

## Authentication Flow (Day-2 Real Backend)

1. **Phone Entry (`/login`):** User enters a 10-digit mobile number (validated against `/^\d{10}$/` matching `RequestOtpDto`). Submitting calls `POST /auth/request-otp` with `{ "phone": "<10 digits>" }`. Controls are disabled and guarded against duplicate submissions while in flight. On `200 OK`, the UI transitions to the OTP step (never to `/dashboard`).
2. **OTP Entry (`/login`):** Shows the mobile number being verified, an OTP input, a **Verify OTP** button, a **Change number** action, and a **Request again** button. In local development, the backend logs the generated 6-digit OTP to the API console (`[AuthService] OTP for <phone>: <code>`), valid for 5 minutes and single-use.
3. **Verification:** Submitting calls `POST /auth/verify-otp` with `{ "phone": "<10 digits>", "code": "<otp>" }`.
   - On `200 OK` with a non-empty `accessToken`, the JWT is saved to `localStorage` and the user is navigated to `/dashboard`.
   - On `400`, network error, or malformed response, an inline error is displayed, no token is stored, the phone number is preserved, and the user remains on the OTP screen.
4. **Already-authenticated visit to `/login`:** If a token exists in `localStorage`, `LoginForm` validates it via `GET /users/me` before redirecting to `/dashboard`. Invalid/expired tokens (`401`/`404`) are cleared so the user stays on `/login` with no redirect loop.
5. **Logout:** Clears the stored token from `localStorage` and navigates to `/login`. No backend logout endpoint exists.

The OTP and JWT are never logged or rendered in the UI.

## Backend Endpoints Used

Verified directly against `apps/api/src/`:

| Method | Path | Request / Auth | Response | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Public | `200 { "status": "ok" }` | Checked dynamically on `/dashboard` load and Refresh. |
| `POST` | `/auth/request-otp` | `{ "phone": "8888888888" }` (`^\d{10}$`) | `200 { "message": "OTP sent" }` | Generates a random 6-digit OTP in PostgreSQL (5-min TTL) for active users and logs it in API server logs. Always returns `200` to avoid phone enumeration. |
| `POST` | `/auth/verify-otp` | `{ "phone": "8888888888", "code": "123456" }` | `200 { "accessToken": "<jwt>" }` | Consumes the OTP atomically. Returns `400 { "message": "Invalid phone number or OTP" }` for wrong, expired, or reused codes, or inactive users. |
| `GET` | `/users/me` | `Authorization: Bearer <jwt>` | `200 { "id", "phone", "name", "role", "createdAt" }` | Validates JWT signature, expiration, and `user.isActive` in DB (`JwtAuthGuard`). Returns `401` on invalid/expired/inactive sessions. |

`lib/api.ts` also exports `getAuthHeaders(token)` so future dashboard API requests consistently attach `Authorization: Bearer <token>`.

## Token Storage Decision

- **Method:** `window.localStorage`
- **Key:** `retailer_access_token` (`ACCESS_TOKEN_STORAGE_KEY` in `lib/auth.ts`)
- **Rationale:** The existing backend returns `{ accessToken }` in JSON and does not set `HttpOnly` cookies, and modifying `apps/api/` is outside this task's scope.
- **Security Trade-off:** `localStorage` is readable by any JavaScript running in the origin and is therefore exposed to XSS attacks. It does **not** provide the same protection as `HttpOnly; Secure; SameSite` cookies. For production, move session delivery to `HttpOnly` cookies (or a BFF auth handler) with CSRF protection.

The OTP code is never persisted in browser storage.

## Protected-Route Implementation

All eight dashboard routes are wrapped by `app/dashboard/layout.tsx` → `components/DashboardLayout.tsx`:

- `/dashboard`
- `/dashboard/wallet`
- `/dashboard/recharge`
- `/dashboard/dmt`
- `/dashboard/bbps`
- `/dashboard/aeps`
- `/dashboard/reports`
- `/dashboard/transactions`

Behaviour:

- **No token (`Case A`):** Immediately redirects to `/login` without rendering dashboard content.
- **Token present (`Case B` / `Case C`):** Keeps a full-screen `"Verifying session..."` loading view while calling `GET /users/me` with `Authorization: Bearer <token>`. Token presence alone is never treated as proof of validity.
  - On `200 OK`: stores the returned `UserProfile` in component state and renders the dashboard shell and page.
  - On `401` or `404`: removes `retailer_access_token` from `localStorage` and redirects to `/login`.
  - On network/5xx error: keeps protected content hidden and shows a retry screen (**Retry** / **Back to Sign In**).
- Because Next.js App Router preserves `app/dashboard/layout.tsx` across navigations between `/dashboard/*` routes, authentication is validated once per entry into the dashboard shell rather than re-running on every sidebar click.

## Error Handling

`lib/api.ts` and UI components handle:

- Invalid mobile number (inline validation before API call + `400` backend handling).
- Empty OTP input (inline validation before API call).
- Wrong, expired, or reused OTP (`400 Invalid phone number or OTP` mapped to a clear inline message keeping the user on the OTP screen with phone number preserved).
- Invalid, expired, or deactivated user JWT (`401`/`404` on `/users/me` clears storage and redirects to `/login`).
- Network failures / backend unavailable (`status: 0` or proxy non-JSON `500`/`502`/`503`/`504`) shown as friendly inline messages without exposing stack traces.
- Unexpected or malformed JSON responses caught by runtime type guards in `lib/api.ts`.

## Assumptions & Limitations

- **SMS delivery:** The backend generates and stores real 6-digit OTPs in PostgreSQL, but logs them to the server console instead of sending SMS messages in development.
- **Role restriction:** The backend accepts any active user (`RETAILER` or `ADMIN`) on `/auth/verify-otp`; no frontend role-blocking rule was added since it was not specified.
- **Root ESLint convention:** The backend README documents root-only ESLint configuration; `apps/retailer-web/eslint.config.mjs` remains local to keep root config files unmodified.
- **No business module functionality:** All seven service pages remain "Coming Soon" placeholders.

## Manual Verification Results

Executed against the live Day-2 stack (`padmavati-postgres` with `add_otp_and_user_is_active` and `wallet_ledger` migrations applied, `@padmavati/api` on `:3000`, `@padmavati/retailer-web` on `:3001`):

### Static Checks & Build (`apps/retailer-web/`)
- `npm run typecheck` (`tsc --noEmit`) — **passed** (exit 0)
- `npm run lint` (`eslint .`) — **passed** (exit 0, 0 errors/warnings)
- `npm run build` (`next build`) — **passed** (exit 0, 13/13 static routes generated)

### Live API & Proxy Verification (via `http://localhost:3001/api/*`)
- `GET /api/health` → `200 {"status":"ok"}`
- `POST /api/auth/request-otp` with invalid phone (`"12345"`) → `400`
- `POST /api/auth/request-otp` with seeded phone (`"8888888888"`) → `200 {"message":"OTP sent"}` (OTP `154360` generated in DB and logged by `AuthService`)
- `POST /api/auth/verify-otp` with wrong OTP (`"000000"`) → `400`
- `POST /api/auth/verify-otp` with real OTP (`"154360"`) → `200` (`accessToken` returned)
- `POST /api/auth/verify-otp` reusing consumed OTP (`"154360"`) → `400`
- `GET /api/users/me` with no token → `401`
- `GET /api/users/me` with invalid token (`invalid.jwt.token`) → `401`
- `GET /api/users/me` with valid Bearer JWT → `200` (`Test Retailer`, `RETAILER`, `8888888888`)

### Route Rendering Checks (`http://localhost:3001`)
- All 10 routes (`/`, `/login`, `/dashboard`, `/dashboard/wallet`, `/dashboard/recharge`, `/dashboard/dmt`, `/dashboard/bbps`, `/dashboard/aeps`, `/dashboard/reports`, `/dashboard/transactions`) returned `200 OK`, with every `/dashboard/*` route rendering the `"Verifying session..."` client auth guard on initial load.

### Not Verified in a Live Browser
- **Interactive browser click-through** (actual DOM redirects, `localStorage` inspection in DevTools, form button states, and mobile drawer interaction) could not be executed automatically because Chrome remote debugging (`DevToolsActivePort`) was unavailable on this machine.
