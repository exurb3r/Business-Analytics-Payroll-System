# 06 — Rollout and Tests

This is the execution order for the **design-doc-aligned rebuild**. Do not patch the Vue prototype. Build vertical slices in `client/` and `server/`, and pass each gate before starting the next.

**Prerequisites:** read `00_design_alignment.md` and `05_canonical_contracts.md`; freeze MVP scope (no leave, loans, advanced OT, reports/exports, 13th month, email).

---

## 1. Pre-flight

1. Create a branch for the rebuild:

```bash
git checkout -b rebuild/design-doc
git tag pre-rebuild
```

2. Confirm the target tree (`client/`, `server/`, `docs/`) and that no new code is added to `Admin_Frontend/` or `Backend_and_Database/`.
3. Add the root `README.md` section: “The Vue prototype is a reference, not the product.”
4. Add `.env.example` for server and client; confirm `.env` is ignored.
5. Set up CI (see §10) before the first feature.

**Gate 0:** `npm install` works in both folders; `GET /api/health` returns the success envelope; client dev server renders a shell.

---

## 2. Phase order (vertical slices)

| Phase | Build | Gate |
|---|---|---|
| **P0** | Server scaffold, env, DB, app, health, error/response envelope, client scaffold, tokens | Health + build + lint/test commands exist |
| **P1** | `users` + auth + cookies + guards + seed admin | Auth and permission tests pass |
| **P2** | `employees` CRUD + validation + bank masking + audit hooks | Employee flows and DTO tests pass |
| **P3** | `attendance` submit/approve/reject + date/minute rules | Attendance flow tests pass |
| **P4** | `settings` + pure payroll calculator + fixtures | Calculator tests pass |
| **P5** | `payPeriods` + `payrollRuns` + `payslips` + lifecycle + audit | Run lifecycle + immutability tests pass |
| **P6** | Admin React pages (users, employees, attendance, payroll, payslips, settings, audit) | Admin E2E passes; design tokens applied |
| **P7** | Employee React pages (dashboard, own attendance, own payslips, profile) | Employee E2E and ownership tests pass |
| **P8** | Dashboard, reports (real or demo-labelled), notifications (real or omitted), calendar | No fake live data; all numbers trace to API |
| **P9** | Design polish, accessibility, print payslip, performance, docs | A11y/build/print checks pass |
| **P10** | Data migration, parallel run, cutover | Counts/diff approved; rollback tested |

Do not start P6 before the backend contract for that slice is stable. Do not start P10 before P5 passes.

---

## 3. Phase details and exit criteria

### P0 — Scaffold

Build:

- `server/` with `package.json` (`type: module`), `src/config/env.js`, `database.js`, `app.js`, `server.js`.
- Shared `AppError`, response helpers, `notFound`, `errorHandler`, `asyncHandler`.
- `client/` with Vite + React, `styles/tokens.css`, `global.css`, `App.jsx`, empty router.
- Health endpoint and a 404 envelope.

Verify:

```bash
cd server && npm test && node --check src/server.js
cd ../client && npm run build
```

Exit: health works; unknown route returns `{ success:false, error:{ code:'NOT_FOUND' } }`; no secret in logs.

### P1 — Auth and users

Build:

- `users` model (`passwordHash` select:false, `role`, `isActive`, `mustChangePassword`, `tokenVersion`).
- Auth service/controller: login, refresh, logout, change password.
- Cookies: httpOnly, SameSite, secure in production.
- `authenticate`, `authorize`, rate limits.
- Seed admin script; no signup route.
- Last-admin guard.
- Client: `AuthContext`, `ProtectedRoute`, `RoleGuard`, login page, session-expired handling.

Tests:

- Login success/failure; generic error; inactive user; refresh rotation; logout invalidates.
- 401/403/200 matrix for `/api/users`, `/api/users/me`.
- Last admin cannot be demoted/deactivated.
- `POST /api/auth/signup` → 404.

Exit: admin can log in; employee account can log in; no token in `localStorage`; session expires to login with `next`.

### P2 — Employees

Build:

- `employees` model with `userId`, `employeeNo`, pay type, `baseRateMinor`, schedule, encrypted bank.
- Validation (Zod/Joi): non-empty `workDays`, valid times, positive integer rate.
- DTOs: no password, no bank by default.
- Admin CRUD + list pagination/search.
- Employee form and list in React.

Tests:

- Create valid employee → 201; empty workDays → 422; duplicate employeeNo/email → 409.
- List has no `passwordHash`/bank.
- Bank reveal is admin-only and audited.
- Admin UI create/edit navigates to a real route; refresh works.

Exit: full employee CRUD works from the UI with server validation and no sensitive leakage.

### P3 — Attendance

Build:

- `attendance` model with unique `(employeeId, dateKey)`.
- Employee submit/update pending; admin create/override/approve/reject.
- Date/time validation; overnight rule; minute derivation.
- Lock against calculated/approved/paid payroll periods.
- Admin attendance review UI and employee “My attendance” UI.

Tests:

- Duplicate submit updates one row.
- Invalid date/time → 422.
- Overnight only for night shift.
- Employee cannot submit for another employee.
- Approve/reject changes status; rejected excluded from payroll.
- Locked period returns `409 PAYROLL_LOCKED`.

Exit: approval flow works end-to-end; badges come from the shared status helper.

### P4 — Settings + payroll calculator

Build:

- `settings` model with effective dates and versions.
- Seed: pay frequency, work-week defaults, SSS/PhilHealth/HDMF/tax tables, holiday multipliers.
- Pure `payroll.calculator.js` with no DB imports.
- `docs/PAYROLL-RULES.md` generated from `05` §7.

Tests (mandatory):

| Case | Input | Expected |
|---|---|---|
| Monthly regular | ₱26,000 monthly, 5 days, 08:00–17:00, 08:10–18:00 | gross 138,750; late 2,500; net before statutory 136,250 minor |
| Daily rate | ₱1,200/day | daily 120,000; same day result |
| Hourly rate | ₱150/h, 8h | daily 120,000 |
| Partial period | 10 approved days | sum of 10 day pays, not full month |
| No attendance | 0 approved days | 0 gross, warning, no negative |
| Absence | `isAbsent` | 0 day pay |
| Overtime | 60 min, break 60 | 18,750 minor |
| Break overrun | 30 min over break, stayed late | OT reduced before deduction; no double count |
| Night diff | 22:00–06:00 overlap | 10% of overlap minutes |
| Holiday | regular holiday 2.0 | base 2×, premium shown once |
| Tax order | gross with contributions | tax on gross − SSS − PH − HDMF |
| Rounding | fractional per-minute | line rounded, sums exact |
| Negative net | deductions > gross | clamp 0 + warning |

Exit: all calculator tests pass; no controller/model imports in the calculator; the same fixture is used by backend and frontend docs.

### P5 — Pay periods, runs, payslips

Build:

- `payPeriods`, `payrollRuns`, `payslips`, `adjustments` models.
- Run service: create, calculate, approve, pay.
- Transaction on approve; unique indexes.
- Payslip PDF service.
- Admin run UI; employee payslip UI.

Tests:

- One run per period; duplicate → 409.
- Calculate only approved attendance.
- Approve from `calculated` only; approve twice → 409.
- Approved payslip immutable; salary change does not alter it.
- Payslip totals equal calculator output; run totals equal sum of payslips.
- Employee A cannot read/download B's payslip.
- PDF matches snapshot.
- Audit rows for calculate/approve/pay.
- Attendance edit after approval → 409.

Exit: full payroll cycle works for a seeded period; run and payslip pages survive refresh/direct URL; totals are server-rendered.

### P6 — Admin UI

Build:

- Users/roles, employees, attendance review, payroll runs, payslips, settings, audit.
- Shared components: Button, Input, Select, Modal, ConfirmDialog, Table, Badge, CurrencyText, EmptyState, Skeleton, Toast.
- Design tokens applied; one primary action per view; tabular money.

Verify:

- Admin navigation and guards.
- Every fetch has loading/empty/error/forbidden states.
- Approve/pay use confirm dialogs with totals + employee count.
- No client-side payroll math.
- Keyboard-only pass on the main flows.

Exit: admin E2E passes; no console errors; no >500 kB bundle warning (or documented exception).

### P7 — Employee UI

Build:

- Employee dashboard (latest payslip, attendance summary, pending items).
- My attendance (submit pending; no approval).
- My payslips + detail + PDF.
- Profile (contact edit; salary/bank read-only).

Verify:

- Employee cannot reach admin routes by URL.
- Own data only; cross-employee 404/403.
- `mustChangePassword` gate works.
- Mobile layout: sidebar drawer, tables scroll/stack.

Exit: employee E2E passes; ownership tests pass.

### P8 — Dashboard, reports, notifications, calendar

- Dashboard numbers trace to API; no duplicate fetches.
- Reports either real (`/api/reports/attendance`) or visibly labelled `Demo data` with disabled fake controls.
- Notifications either implemented or removed; no dead model + in-memory list.
- Calendar/holidays from one effective-dated source; delete duplicate client maps.

Exit: no page claims “saved/loaded” without a request; no hardcoded numbers presented as live.

### P9 — Design, accessibility, performance

- Paper/teal/ink/vermilion tokens; Space Grotesk/DM Sans; line icons; no emoji.
- Focus-visible, labels, `aria-describedby`, modal focus trap/Esc/restore.
- `prefers-reduced-motion`; no gratuitous animation.
- Payslip print CSS; PDF clean.
- Route-level code splitting; remove unused chart libraries.
- README/docs updated.

Exit: a11y pass on login, employee form, attendance approval, payslip; build size acceptable; print preview clean.

### P10 — Migration and cutover

Only after P5 and a parallel run.

1. Back up the prototype DB.
2. Map `Admins` → `users` (role `admin`, `mustChangePassword: true`).
3. Map `Employees` → `users` (role `user`) + `employees` (linked `userId`), salary to `baseRateMinor`, schedule.
4. Merge attendance sources by `(employeeId, dateKey)`; write a conflict CSV; mark imported rows `approved`.
5. Import payroll history as `paid` runs + snapshot payslips; do not recalculate.
6. Encrypt bank data; never log it.
7. Run the new system in parallel for one full period; compare totals and headcount.
8. Cut over; keep the prototype read-only for one cycle.
9. Rollback: restore DB backup + redeploy previous build. Test this before cutover.

Exit: migration idempotent; counts match; a 10-employee sample matches by hand; rollback rehearsed.

---

## 4. Test strategy

### 4.1 Layers

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | calculator, money/date helpers, status derivation, validators |
| Integration | Vitest + Supertest + `mongodb-memory-server` | routes, auth, ownership, transactions |
| Contract | Supertest | envelope, status codes, error codes, pagination |
| Component | React Testing Library | forms, guards, currency formatting, empty/error states |
| E2E | Playwright (optional but recommended) | login → employee → attendance → run → approve → payslip |
| A11y | axe/Playwright | login, forms, modal, payslip |

### 4.2 Permission matrix tests (required)

For every protected route, assert:

1. no token → `401 UNAUTHENTICATED`;
2. wrong role → `403 FORBIDDEN`;
3. allowed role → `200/201`;
4. employee requesting another employee's data → `404` or `403`;
5. inactive user → `401`;
6. expired access token → `401 TOKEN_EXPIRED` (or refresh path).

Routes to cover:

```text
GET/POST/PATCH /api/users*
GET/POST/PATCH /api/employees*
GET/POST/PATCH /api/attendance*
GET/POST/PATCH /api/payroll*
GET /api/payslips*
GET/PATCH /api/settings*
GET /api/audit-logs
GET /api/dashboard/admin
GET /api/dashboard/me
```

### 4.3 Payroll test fixtures

Use the `05` §7.8 fixture as the canonical case. Add at least:

- monthly, daily, hourly;
- 0, 1, 10, 22 approved days;
- late only, undertime only, OT only, all three;
- break overrun with late stay;
- night shift crossing midnight;
- regular holiday, rest day, special non-working;
- partial first/last month;
- zero net / deductions exceed gross;
- rounding edge (`0.005` centavo cases);
- effective-dated table change;
- adjustment allowance/bonus/deduction/loan;
- approved-only attendance (pending/rejected ignored).

Property test (optional): for random approved days, `netMinor <= grossMinor` and `netMinor >= 0`.

### 4.4 Run lifecycle tests

- Create run for missing period → 404.
- Duplicate run → 409 `DUPLICATE`.
- Calculate with no attendance → calculated with zero-pay payslips + warnings.
- Calculate with pending attendance → pending excluded.
- Approve from draft → 409 `INVALID_STATE`.
- Approve from calculated → approved; payslips frozen.
- Approve again → 409.
- Pay from approved → paid; pay again → 409.
- Edit attendance on calculated/approved/paid period → 409 `PAYROLL_LOCKED`.
- Salary change after approval → old payslip unchanged; next run uses new rate.
- Transaction failure during approve → run stays `calculated`, no partial payslips.

### 4.5 UI/flow tests

- `/` redirects; 404; refresh on every route.
- Login `next` round-trip; session expiry → login prompt.
- Admin employee create → list; edit → detail; no broken route names.
- Payroll run detail by `runId` survives copy/paste.
- Employee cannot see admin nav or routes.
- Payslip print/PDF.
- Every list: loading → empty → error → forbidden states.

---

## 5. Acceptance criteria by flow

### Auth

- [ ] Only seeded/admin-created accounts exist; no public signup.
- [ ] Login sets httpOnly cookies; no token in `localStorage`.
- [ ] Refresh rotates; logout invalidates; inactive user rejected.
- [ ] Last admin protected.
- [ ] `mustChangePassword` forces a change.

### Employees

- [ ] `users` and `employees` split; `userId` unique.
- [ ] `employeeNo` unique; `workDays` non-empty; rate integer > 0.
- [ ] No password/bank leakage; bank reveal audited.
- [ ] Admin UI create/edit/refresh works.

### Attendance

- [ ] One row per employee-day; duplicate submit updates.
- [ ] Employee submits own only; admin approves/rejects.
- [ ] Overnight/break rules correct; minutes match fixtures.
- [ ] Payroll uses approved only; locked periods reject edits.

### Payroll

- [ ] One calculator, integer minor units, no client math.
- [ ] Partial month = sum of earned days.
- [ ] OT/holiday/night diff/late/UT counted once.
- [ ] Tax after contributions; tables effective-dated.
- [ ] Run lifecycle enforced; approval transactional; payslips immutable.
- [ ] Totals match sum of payslips.

### Payslips

- [ ] Owner or admin only.
- [ ] Snapshot unaffected by later salary changes.
- [ ] PDF matches snapshot; print CSS clean.
- [ ] Amounts formatted in one place, tabular, right-aligned.

### Audit and security

- [ ] Audit for salary/role/attendance override/payroll actions.
- [ ] No secrets/passwords/tokens/salary amounts in application logs.
- [ ] Helmet, strict CORS, rate limits, body limit.
- [ ] 401/403/404 semantics consistent.

### UI

- [ ] Design tokens and typography applied; no emoji icons.
- [ ] Loading/empty/error/forbidden states.
- [ ] Modals accessible; keyboard pass.
- [ ] Responsive sidebar/tables.
- [ ] No fake success or hardcoded “live” data.

---

## 6. CI pipeline

```yaml
# .github/workflows/ci.yml (shape)
name: ci
on: [push, pull_request]
jobs:
  server:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: server/package-lock.json }
      - run: npm ci
        working-directory: server
      - run: npm test
        working-directory: server
  client:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: client/package-lock.json }
      - run: npm ci
        working-directory: client
      - run: npm test -- --run
        working-directory: client
      - run: npm run build
        working-directory: client
```

Add `node --check` over `server/src` if you do not adopt a linter. Recommended: ESLint + Prettier, but do not block the rebuild on style.

---

## 7. Documentation deliverables

Create/update:

- `README.md` — setup, env, scripts, roles, design link.
- `docs/API.md` — endpoint catalog from `05` §9.
- `docs/ROLES.md` — permission matrix from `05` §3.
- `docs/PAYROLL-RULES.md` — formulas, rounding, tables, worked example.
- `server/README.md` — migrations, seed, test, env.
- `client/README.md` — structure, API client, guards, design tokens.

**Rule:** code and docs change in the same PR for payroll rules, roles, or API shapes.

---

## 8. Definition of done

The rebuild is done for MVP when:

- [ ] All P0/P1 prototype defects are prevented by the new architecture, not patched around.
- [ ] Calculator, permission, lifecycle, and ownership tests pass in CI.
- [ ] Admin and employee flows pass E2E.
- [ ] Payslip PDF/print matches the snapshot.
- [ ] Audit trail exists for sensitive actions.
- [ ] No sensitive leakage in responses or logs.
- [ ] Design tokens, accessibility, responsive behavior pass review.
- [ ] Migration and rollback are rehearsed.
- [ ] README/docs are current.

---

## 9. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| Scope creep into leave/loans/reports | Delays MVP | Freeze scope; put later items in a backlog |
| Payroll table/legal changes | Wrong net pay | Effective-dated settings; product owner signs off; tests |
| Local Mongo without transactions | Approval not atomic | Run a single-node replica set for dev/CI; or idempotent outbox fallback with documented risk |
| Frontend rebuild underestimates design work | UI looks like prototype | Apply tokens early (P0/P6), review against Design Doc |
| Migration data conflicts | Wrong history | Conflict CSV, parallel run, no recalculation of old payslips |
| Employee UI omitted again | Incomplete product | P7 is mandatory, not optional |
| “Temporary” mock pages ship | Trust/audit failure | Label demo-only or remove; block fake success in review |
| Secrets in logs | Security incident | Env validation, log redaction, tests/review |
| Last-admin lockout | Operational outage | Guard + seed recovery script + test |
| Payslip edits after approval | Audit/compliance failure | Immutable model + `PAYROLL_LOCKED` + tests |
