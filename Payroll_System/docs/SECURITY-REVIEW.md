# Security review — PS-1004

**Date:** 2026-12-05
**Scope:** Payroll System server API, authentication, authorization, data exposure, logging, and
audit. Client-side review is limited to how it consumes the API.
**Commit reviewed:** `2e0131b` plus the PS-1004 documentation changes.
**Result:** 11/11 checklist items pass. **No open P0/P1 findings.** Four accepted risks are
recorded in §5 with an owner and date.

This review is evidence-based: every box cites the file that implements the control and, where
one exists, the test that proves it. The server suite was re-run for this review; results are in
§4.

---

## 1. Method

1. Read the mounted route table and every route file; no route is reviewed from memory.
2. Traced authentication, authorization, validation, and error handling middleware.
3. Inspected every DTO, model `toJSON` transform, and controller response for sensitive fields.
4. Searched the server source for `console.*` calls and for `req.body`/`req.query` reads outside
   the validation middleware.
5. Searched the repository for committed environment files and secret assignments.
6. Ran the security-relevant suites, the full server suite, and two configuration fail-fast checks.

The audit endpoint is mounted at `/api/audit`; the phase plan's older name `/api/audit-logs`
is documented as a naming difference in `docs/TEST-MATRIX.md`. There is no alias and no client
depends on one.

---

## 2. Checklist

| # | Control | Result | Code evidence | Test / check evidence |
|---|---|---|---|---|
| 1 | No signup route; seed script only | PASS | `server/src/app.js` mounts only `auth`, `users`, `employees`, `attendance`, `settings`, `calendar`, `pay-periods`, `payroll`, `payslips`, `audit`, `dashboard`. `modules/auth/auth.routes.js` exposes `login`, `refresh`, `logout` only. Account creation is admin-only (`modules/users/user.routes.js`, `router.use(authorize(ROLES.ADMIN))`); employee creation forces `role: ROLES.USER` (`modules/employees/employee.service.js`). Seeds are `scripts/seed-admin.js` and `scripts/seed-employees.js`. | `tests/integration/users.test.js` — employee gets 403 on `POST /api/users`; `tests/integration/permissions.matrix.test.js` covers the same route for both principals. |
| 2 | Cookies `HttpOnly`, `SameSite=Lax`, `Secure` in production | PASS | `modules/auth/auth.cookies.js` `baseOptions()` sets `httpOnly: true`, `sameSite: 'lax'`, `secure: env.cookieSecure`, `path: '/'`. `config/env.js` throws when `NODE_ENV=production` and `COOKIE_SECURE` is not `true`. | `tests/unit/auth.helpers.test.js` asserts both cookies' flags; `tests/integration/auth.test.js` asserts `HttpOnly` and refresh rotation. Production guard exercised in §4 (rejected as expected). |
| 3 | Access/refresh secrets differ and are not committed; `.env` ignored | PASS | `config/env.js` requires both secrets, rejects values shorter than 32 characters, and rejects equal values. `BANK_ENCRYPTION_KEY` must decode to 32 bytes. `.gitignore` ignores `.env` and `.env.*` but keeps `.env.example`. | `git ls-files` lists only `server/.env.example` and `client/.env.example`; no `.env` appears in history. `git check-ignore -v server/.env client/.env` resolves to `Payroll_System/.gitignore:6`. Equal-secret guard exercised in §4. |
| 4 | `helmet`, explicit CORS with credentials, 100 kb body limit, login/refresh rate limits | PASS | `app.js`: `helmet()`, `cors({ origin: env.corsOrigins, credentials: true, methods: [...] })`, `express.json({ limit: '100kb' })`. `config/env.js` requires a non-empty `CORS_ORIGINS`. `modules/auth/auth.routes.js`: login 10 attempts/15 min, refresh 60/15 min, both return `429 RATE_LIMITED`; `express-rate-limit` 8.7.5 supports the `limit` option. | `tests/contract/health.test.js` asserts the helmet `x-content-type-options: nosniff` header; `tests/contract/originCheck.test.js` covers the origin gate. The body limit is a reviewed file reference, not an automated assertion. |
| 5 | Origin check on state-changing requests | PASS | `middleware/originCheck.js` skips only `GET`/`HEAD`/`OPTIONS`; for other methods it rejects an `Origin` outside `env.corsOrigins` with `403 ORIGIN_NOT_ALLOWED`. Applied globally before the routes in `app.js`. | `tests/contract/originCheck.test.js` covers allowed origin (200), absent origin for non-browser clients (200), and unknown origin (403 with code). |
| 6 | No `passwordHash`, bank value, or token in responses; reveal is audited | PASS | `passwordHash` is `select: false` and deleted by `User` `toJSON`; DTOs are explicit (`modules/users/user.dto.js`, `modules/auth/auth.service.js` `authUserDto`). `bank` is `select: false` and deleted by `Employee` `toJSON`; `modules/employees/employee.dto.js` never includes it. Login/refresh put tokens only in cookies and return `{ user }` (`modules/auth/auth.controller.js`). The admin-only reveal (`GET /api/employees/:id/bank`) returns the value by design and writes `employee.bank.reveal` with a masked account number (`modules/employees/employee.service.js` `revealBank`). | `tests/integration/auth.test.js` asserts a safe user DTO; `tests/integration/users.test.js` asserts no hash in create/list responses; `tests/integration/employees.test.js` asserts list/detail contain no bank data or hash, ciphertext at rest, `no-store` on reveal, and exactly one masked audit row; the permission matrix also scans responses for `passwordHash`. |
| 7 | No secrets/passwords/tokens/salary in logs; stacks only in development | PASS | `middleware/requestLogger.js` logs only `requestId`, method, path, status, duration, and error name. `middleware/error.js` logs only request id and error name for 5xx; it includes a stack in the response only when `NODE_ENV=development`. `server.js` and `config/database.js` log startup state, not connection URIs. Seed scripts log emails/counts, never passwords. A source-wide search of `console.*` found no body, cookie, token, hash, bank value, or money amount. | Source review of every `console.*` call (seeds, server, database, middleware). Audit entries intentionally store salary values; audit is admin-only and separate from application logs (`00_BUILD_CONVENTIONS.md` §9–§10). |
| 8 | Role never read from a body; last-admin guard tested | PASS | `loginSchema` and `changePasswordSchema` are `.strict()` and contain no role. `PATCH /api/users/me` accepts only an empty strict object. Employee create/update schemas have no role field, and `createEmployee` hard-codes `ROLES.USER`. The only role-writing route is admin-guarded `PATCH /api/users/:id/role`. `modules/users/user.service.js` blocks demoting/deactivating the last active admin. | `tests/integration/users.test.js` — unsupported self fields return 422; employee gets 403 on `POST /api/users` and `PATCH /:id/role`; last-admin demote/deactivate both return `409 LAST_ADMIN`. |
| 9 | Audit is append-only and admin-only | PASS | `modules/audit/audit.routes.js` is `authenticate` + `authorize(ROLES.ADMIN)` with a single `GET /`. There is no create/update/delete route. `modules/audit/auditLog.model.js` has `{ timestamps: { createdAt: true, updatedAt: false } }`. | `tests/integration/audit.test.js` asserts 401 anonymous, 403 employee, 404 for PATCH/PUT/DELETE, a stored row with no `updatedAt`, an unchanged count, and 422 for invalid filters. |
| 10 | Mongo queries are schema-validated; no user-controlled `$` operators | PASS | `middleware/validate.js` parses Zod schemas and stores only `req.validated`; controllers/services never read `req.body`/`req.query` directly. Ids are 24-hex strings, dates are refined `dateKey`s, and query/body schemas restrict types. `modules/users/user.service.js` and `modules/employees/employee.service.js` escape search text before building `RegExp`; employee search builds its own `$or` server-side from allowlisted fields. Audit and payslip filters use validated scalar fields. | `tests/contract/validate.test.js`; `tests/integration/audit.test.js` invalid-filter cases; `tests/integration/payroll.ownership.test.js` invalid/foreign id behavior. |
| 11 | PDF/payslip ownership tested; 404 for foreign ids | PASS | `modules/payslips/payslip.service.js` `getPayslip` and `getPayslipForPdf` throw `404 NOT_FOUND` when a non-admin's `employeeId` does not match the row. `modules/payslips/payslip.routes.js` registers `/me` and `/:id/pdf` before the admin list. | `tests/integration/payroll.ownership.test.js` — owner list, admin list, foreign read 404, foreign PDF 404, unlinked account 404, owner PDF content; `tests/integration/permissions.matrix.test.js` repeats the cross-employee cases. |

---

## 3. What the review specifically checked

- **Route inventory:** every `router.get/post/patch/put/delete` in `server/src/modules` was traced
  to its mount in `app.js` and its authorization middleware.
- **Sensitive field paths:** `passwordHash`, `tokenVersion`, `bank.accountNumberEncrypted`,
  `bank.accountName`, `bank.bankName`, and JWT strings. Default responses exclude all of them;
  `tokenVersion` is never in a DTO.
- **Mass assignment:** employee updates copy only `SCALAR_FIELDS` plus explicit `schedule`,
  `contact`, `dateHired`, and `bank` handling; user creation uses explicit fields.
- **Error behavior:** 4xx envelopes contain only `{ code, message, details }`; request id and
  stack are development-only; 5xx logs contain no message or stack.
- **Cryptography:** bank account numbers use AES-256-GCM with a random 12-byte IV and auth tag
  (`shared/utils/crypto.js`). Passwords use bcrypt with a minimum cost of 10, default 12.
- **Session lifecycle:** logout and password change increment `tokenVersion`; refresh rotates the
  version and invalidates the presented refresh token; inactive users are rejected.
- **Seed behavior:** `seed-admin` refuses to add a second admin without `--force`; demo employee
  seeds warn when using `@example.com` addresses.

---

## 4. Verification

Run from `Payroll_System/`:

```bash
pnpm --filter server test auth.test users.test permissions audit.test payroll.ownership \
  employees.test originCheck health errorEnvelope
pnpm --filter server test
```

Results on 2026-12-05:

| Check | Result |
|---|---|
| Focused security suites | **54/54 passed in 11 files**, exit 0 |
| Full server suite | **226/226 passed in 45 files**, exit 0 |
| Production cookie guard (`NODE_ENV=production`, `COOKIE_SECURE=false`) | Rejected: `COOKIE_SECURE must be true in production` |
| Equal token secrets | Rejected: `ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different` |
| Ignore rules | `server/.env` and `client/.env` both match `Payroll_System/.gitignore:6` |
| Secret scan | Only `.env.example` files are tracked; values are labelled placeholders |

Not performed: DAST/fuzzing, dependency-vulnerability scanning, TLS/proxy configuration testing,
and multi-instance rate-limit testing. These are deployment controls, not application controls;
the relevant package and proxy constraints are recorded in §5.

---

## 5. Findings and accepted risks

**Open P0/P1/P2 findings: none.**

| ID | Observation | Decision | Owner / date |
|---|---|---|---|
| O-1 | No anti-CSRF synchronizer token. State-changing requests rely on `SameSite=Lax` cookies, the explicit CORS allowlist, the `Origin` check, and JSON-only bodies. | Accepted for the MVP. Revisit if the app is hosted on a shared parent domain or a browser without `SameSite` support is required. | Security review, 2026-12-05 |
| O-2 | Login/refresh rate limits use the default in-memory store and `req.ip`. Behind a reverse proxy or with multiple server instances, limits are per-process and may see the proxy address. | Accepted for single-instance local deployment. Before cutover, configure trusted proxy handling and a shared rate-limit store, or terminate login limiting at the edge. | Deployment / P10, 2026-12-05 |
| O-3 | `.env.example` contains working-looking development placeholders. The fail-fast checks enforce length and difference, but cannot tell a placeholder from a real secret. | Documented: production must generate fresh 64-character secrets and a fresh bank key; never copy the example values. Add this to the release checklist (`PS-1007`). | Release / PS-1007, 2026-12-05 |
| O-4 | Audit append-only is enforced by the application (no mutation routes). A process with direct database write access could still alter rows. | Accepted: restrict the production database user to the operations the app needs and keep audit backups. Record in the cutover runbook. | Deployment / P10, 2026-12-05 |

No P0/P1 item is open, so the Release exit-gate line for security review can be checked. The
phase remains in progress until PS-1005 through PS-1007 close.

---

## 6. Re-review triggers

Repeat this review when any of the following changes:

- a new route, role, or account-creation path;
- cookie, CORS, proxy, or TLS configuration;
- a new field on `users`, `employees`, `payslips`, or `auditLogs`;
- a new outbound integration or file upload;
- a dependency upgrade of Express, Mongoose, `jsonwebtoken`, `helmet`, `cors`, or
  `express-rate-limit`.
