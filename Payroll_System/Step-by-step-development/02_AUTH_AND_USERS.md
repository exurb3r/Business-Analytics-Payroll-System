# 02 — Auth and Users (Phase P1)

**Goal:** identity that cannot be forged: separate `users` accounts, hashed passwords, httpOnly
cookie sessions with refresh rotation, server-enforced roles, a seeded first admin, and one
employee link.

**Prerequisites:** phase 01 gate passed.

**Exit demo:** seeded admin logs in, is forced to change the password, then reaches the shell.
An employee account logs in. `/api/auth/signup` is 404. A `user` calling an admin route gets 403.
The last admin cannot be demoted or deactivated. No token is written to `localStorage`.

**Contract anchors:** `05` §2.1, §2.2, §3, §8, §9.1–9.2, §10 · `03` B1, B3, B4 · `04` F3–F5 ·
`06` P1.

> **Ordering note:** this phase creates the `employees` **model only** (`PS-104`) because
> `authenticate` must resolve `employeeId` from `Employee.userId`. Phase 03 adds the employee
> service, validation, routes, DTOs, and tests. Do not add employee endpoints here.

---

## Tasks

- [x] **PS-101 — `users` model**
  Build: login/role document with no HR data.
  Files: `server/src/modules/users/user.model.js`,
  `server/tests/unit/user.model.test.js`.
  Rules: `email` required, unique, lowercase, trimmed. `passwordHash` required, `select:false`.
  `role` enum from `ALL_ROLES`. `isActive` default true. `mustChangePassword` default true.
  `lastLoginAt` default null. `tokenVersion` default 0. **No `employeeId` field** (README D-2).
  `timestamps: true`; `toJSON` removes `passwordHash` and `versionKey`.
  Verify: unit tests: email is lowercased; `User.findOne()` without `select('+passwordHash')`
  does not return the hash; enum rejects `'superadmin'`.

- [x] **PS-102 — Password, token, and cookie helpers**
  Build: all credential mechanics in one place.
  Files: `server/src/modules/auth/auth.password.js`, `auth.tokens.js`, `auth.cookies.js`.
  Rules: `hashPassword` / `verifyPassword` use `bcryptjs` with `env.bcryptRounds`.
  `signAccessToken(user)` and `signRefreshToken(user)` include
  `{ sub, role, tokenVersion, type }`; `verifyAccess` / `verifyRefresh` reject a token whose
  `type` is wrong and map expiry to `TOKEN_EXPIRED`. Cookie names `ba_access` (15m) and
  `ba_refresh` (7d), `httpOnly`, `sameSite: 'lax'`, `secure: env.cookieSecure`, `path: '/'`;
  `setAuthCookies(res, tokens)` / `clearAuthCookies(res)`. Tokens are never returned in JSON.
  Verify: unit tests: hash/verify round-trip; access token rejected by `verifyRefresh`; expired
  token yields `TOKEN_EXPIRED`; cookie flags are set (inspect `res.cookie` calls).

- [x] **PS-103 — `authenticate` and `authorize` middleware**
  Build: who are you, and are you allowed.
  Files: `server/src/middleware/authenticate.js`,
  `server/tests/unit/authenticate.test.js`.
  Rules: accept `Authorization: Bearer <token>` or the `ba_access` cookie. Verify the access
  token. Load the user with `isActive`, `role`, `tokenVersion`. Reject missing/invalid/expired
  tokens with `401 UNAUTHENTICATED` / `INVALID_TOKEN` / `TOKEN_EXPIRED`. Reject inactive users.
  Reject a `tokenVersion` mismatch with `401 TOKEN_REVOKED`. Resolve `employeeId` with
  `Employee.findOne({ userId }).select('_id')`; do **not** read it from the token. Attach
  `req.user = { id, email, role, employeeId }`. `authorize(...roles)` throws
  `403 FORBIDDEN` when the role is not allowed and `401` when `req.user` is missing.
  Verify: unit tests with a mocked `User`/`Employee`: no token 401, wrong type 401, inactive
  401, revoked 401, employeeId resolved from the DB, wrong role 403.

- [x] **PS-104 — `employees` model (schema only)**
  Build: the HR document, so identity can resolve `employeeId`. Endpoints come in phase 03.
  Files: `server/src/modules/employees/employee.model.js`,
  `server/tests/unit/employee.model.test.js`.
  Rules: exactly the fields in `05` §2.2. `userId` unique ref `User`; `employeeNo` unique;
  `payType` enum `monthly|daily|hourly`; `baseRateMinor` positive safe integer;
  `schedule.workDays` non-empty enum `mon..sun`; `startTime`/`endTime` match `HH:mm`;
  `hoursPerDay` 1–24; `breakMinutes` 0–1440; `nightShift` boolean; `bank` subdocument with
  `bankName`, `accountName`, `accountNumberEncrypted`, `select:false`; `status` enum.
  `toJSON` deletes `bank`.
  Verify: unit tests: empty `workDays` fails validation; `baseRateMinor` float fails; `bank` is
  absent from a normal query/toJSON; duplicate `employeeNo` raises `11000`.

- [x] **PS-105 — Auth service**
  Build: login, refresh, logout, change password.
  Files: `server/src/modules/auth/auth.service.js`,
  `server/tests/unit/auth.service.test.js`.
  Rules: normalize email before lookup. Login: select `+passwordHash`; unknown email and wrong
  password both return `401 INVALID_CREDENTIALS`; inactive returns `401 UNAUTHENTICATED`
  (do not reveal which field failed); on success update `lastLoginAt` and return a DTO
  `{ id, email, role, employeeId, mustChangePassword }`. Refresh: verify refresh token, load
  user, require active, compare `tokenVersion`, rotate both cookies. Logout: increment
  `tokenVersion`, clear cookies. Change password: verify current, reject reuse, hash, set
  `mustChangePassword: false`, increment `tokenVersion`, clear cookies. Use
  `Employee.findOne({ userId })` for `employeeId`. Never log credentials or tokens.
  Verify: unit/integration tests: generic 401; inactive 401; refresh rotates and old refresh is
  rejected; logout invalidates; change password rejects a wrong current password.

- [x] **PS-106 — Auth controller, routes, and rate limits**
  Build: the three auth endpoints plus per-route limits.
  Files: `server/src/modules/auth/auth.controller.js`, `auth.routes.js`,
  `auth.validation.js`, mounted in `app.js`.
  Rules: `POST /api/auth/login` (public, 10 attempts / 15 min / IP),
  `POST /api/auth/refresh` (public, requires refresh cookie, 60 / 15 min / IP),
  `POST /api/auth/logout` (authenticated). Login body `{ email, password }`; password minimum
  8 characters for validation, no maximum below 128. Return the DTO from the service; set
  cookies in the controller only. Never return a token in the body. `POST /api/auth/signup`
  must not exist → 404.
  Verify: Supertest: login 200 + `set-cookie` has `HttpOnly`; bad password 401
  `INVALID_CREDENTIALS`; refresh without cookie 401; signup 404.

- [x] **PS-107 — Users admin module and last-admin guard**
  Build: account lifecycle without privilege escalation.
  Files: `server/src/modules/users/user.service.js`, `user.controller.js`,
  `user.routes.js`, `user.validation.js`, `user.dto.js`.
  Rules: all routes `authenticate` + `authorize(ROLES.ADMIN)`.
  `GET /api/users?page=&limit=&q=&role=&isActive=` (pagination, search on email, sort
  `createdAt desc`). `POST /api/users` body `{ email, password, role }`, password required
  (D-3), min 12 chars, `mustChangePassword: true`; duplicate email → `409 DUPLICATE`.
  `PATCH /api/users/:id/role` `{ role }`; `PATCH /api/users/:id/status` `{ isActive }`.
  Guard: count active admins before demoting/deactivating; if the target is the last active
  admin → `409 LAST_ADMIN`. Never accept `role` in a profile/employee payload. Audit both
  mutations (`user.role.update`, `user.status.update`). Return DTOs only.
  Verify: integration tests: admin creates an account; employee gets 403 on every
  `/api/users*`; duplicate email 409; last admin 409; response has no `passwordHash`.

- [x] **PS-108 — Current-user endpoints**
  Build: session restore, self profile, password change.
  Files: extend `server/src/modules/users/user.controller.js`, `user.routes.js`,
  `user.service.js`.
  Rules: `GET /api/users/me` → `{ id, email, role, employeeId, mustChangePassword }`.
  `PATCH /api/users/me` accepts only contact-safe fields (for MVP: no auth/role/pay fields;
  profile contact lives on `employees`, so keep this endpoint limited to nothing that changes
  identity — return 422 for unsupported fields rather than silently ignoring them).
  `PATCH /api/users/me/password` `{ currentPassword, newPassword }`, min 12 chars, delegates to
  `authService.changePassword`. All authenticated.
  Verify: `/me` works after login and after refresh; cross-user access is impossible (no `:id`);
  password change requires the current password and revokes the session.

- [x] **PS-109 — Seed the first admin**
  Build: the only way an admin is created outside the API.
  Files: `server/src/scripts/seed-admin.js`, `server/tests/unit/seedAdmin.test.js`.
  Rules: require `ADMIN_EMAIL` and `ADMIN_PASSWORD`; refuse when any admin exists unless
  `--force` is passed explicitly; hash with `env.bcryptRounds`; create the user with
  `mustChangePassword: true`; print the email only (never the password or hash); exit non-zero
  on refusal or error. Never expose an HTTP signup endpoint.
  Verify: run once → creates; run again → refuses with a clear message; `--force` creates a
  second admin only when the flag is present; login with the seeded credentials works.

- [x] **PS-110 — Client auth context, guards, and route wiring**
  Build: session restore and route protection in React.
  Files: `client/src/features/auth/context/AuthContext.jsx`,
  `client/src/features/auth/hooks/useAuth.js`, `usePermission.js`,
  `client/src/features/auth/guards/ProtectedRoute.jsx`, `RoleGuard.jsx`,
  `MustChangePasswordGate.jsx`, `client/src/app/providers.jsx`,
  `client/src/app/router.jsx` (wire routes), `client/src/config/navigation.js`.
  Rules: on mount, `GET /users/me`; status `loading | ready | anonymous`. Do not store tokens.
  `ProtectedRoute` waits for status, then redirects to `/login?next=<path+search>`.
  `RoleGuard allow={[...]}` renders `UnauthorizedPage` for the wrong role. `MustChangePasswordGate`
  redirects every authenticated route except `/change-password` and `/login`. `session:expired`
  clears the user and navigates to `/login?next=…`. Expose `isAdmin` from `usePermission`.
  Verify: React Testing Library: anonymous admin route → login redirect with `next`; `user` on
  an admin route → 403 page; must-change-password user → change-password redirect.

- [x] **PS-111 — Login and change-password pages**
  Build: the two auth screens in the editorial style.
  Files: `client/src/features/auth/pages/LoginPage.jsx`, `ChangePasswordPage.jsx`,
  `client/src/features/auth/components/LoginForm.jsx`, `ChangePasswordForm.jsx`,
  `client/src/layouts/AuthLayout.jsx`.
  Rules: inline errors (no `alert`), generic “Invalid email or password.” for
  `INVALID_CREDENTIALS`, disable submit while loading, keep button width stable. On success use
  `next` from the query (validate it starts with `/` and not `//`) or `/dashboard`; if
  `mustChangePassword`, go to `/change-password` first. Change-password page uses the same
  cookie session and redirects to `/dashboard` after success. Show password rules before submit.
  Verify: component tests for inline error, disabled-while-loading, and `next` round-trip;
  manual: refresh stays logged in; logout returns to login.

- [x] **PS-112 — Auth and permission contract tests**
  Build: the matrix that proves P1.
  Files: `server/tests/integration/auth.test.js`, `users.test.js`,
  `permissions.auth.test.js`.
  Rules: cover login success/failure, inactive user, refresh rotation, logout invalidation,
  change-password revocation, `signup` 404, `/api/users*` 401/403/200/201, duplicate email 409,
  last admin 409, and no `passwordHash` in any response.
  Verify: `pnpm --filter server test -- auth users` → all green.

- [x] **PS-113 — Roles documentation**
  Build: `docs/ROLES.md` from `05` §3 with a “how enforced” column (route, service, client).
  Files: `Payroll_System/docs/ROLES.md`.
  Rules: keep it short; the permission matrix must match code. Add a note that client guards are
  convenience only.
  Verify: every row in the matrix has a corresponding route guard or service check; link it from
  `README.md`.

---

## Exit gate

- [x] Seeded admin can log in; first login forces a password change.
- [x] Employee account can log in and only sees employee routes.
- [x] No public signup route; `POST /api/auth/signup` → 404.
- [x] Cookies are httpOnly; no token in `localStorage` or response bodies.
- [x] Refresh rotates; logout invalidates; deactivated user cannot log in.
- [x] Last active admin cannot be demoted or deactivated.
- [x] `/api/users*` returns 401/403/200/201 correctly and never returns `passwordHash`.
- [x] Client guards redirect anonymous users with `next` and render 403 for wrong roles.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P0-01 public admin signup | Route never created; seed script is the only admin bootstrap |
| P0-03 secret logging | `authenticate` logs nothing; request logger excludes headers/body |
| P0-04 `split(' ')[1]` | Bearer regex + cookie fallback; missing token → 401 |
| P0-05 hash leakage | `select:false` + DTOs + `toJSON` scrub |
| P0-15 identical secrets | `env.js` rejects equal or short secrets |
| P2-05 numeric roles | Frozen string role constants |
| P2-08 inconsistent TTLs | One policy: 15m access / 7d refresh |
| P2-06 unguarded employee routes | `authorize` on every admin router |

---

## P1 completion record — 2026-12-01

**Result:** complete. All 13 tasks implemented and verified.

| Check | Result |
|---|---|
| `pnpm check` | PASS — 41 server files |
| `pnpm --filter server test` | PASS — 84 tests in 18 files (53 new in P1) |
| `pnpm --filter client test` | PASS — 20 tests in 8 files (6 new in P1) |
| `pnpm --filter client build` | PASS — 341.41 kB JS / 9.10 kB CSS |
| Seed live run | PASS — created, refused on re-run, `--force` added a second admin |
| Seeded login | PASS — 200 with `ba_access`/`ba_refresh`; `/users/me` restored the session |
| Role matrix | PASS — 401/403/200/201 covered for `/api/users*` |

**Notes and deviations**

- PS-105: refresh rotation increments `tokenVersion`, so the presented refresh token is rejected
  on replay. This is the mechanism that makes rotation testable without a refresh-token table.
- PS-107: added `modules/audit/auditLog.model.js` and `audit.service.js` so role/status changes
  write the required audit rows. The model is append-only.
- PS-108: `PATCH /api/users/me` uses a strict empty schema. Any field is a `422`; profile contact
  fields stay on `employees` and arrive in phase 03.
- PS-111: the server revokes cookies on password change, so the page re-authenticates with the
  new password before navigating to `next`/`/dashboard`. If that login fails, it falls back to
  `/login?changed=1`.
- P1 integration tests use a standalone `MongoMemoryServer`; the lazy `MongoMemoryReplSet`
  helper remains for transaction suites from P5.
- Rate-limit thresholds are implemented but not exercised by the contract suite.
- No browser screenshot was taken. The login screen has component tests; change-password is
  covered by the server integration test and the production build, not by a manual visual review.
- CI was not executed on GitHub; the same commands passed locally.
