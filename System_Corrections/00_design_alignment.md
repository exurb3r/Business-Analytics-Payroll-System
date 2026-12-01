# 00 — Design Alignment: Prototype → Target Architecture

**Decision:** the re-development is a **design-doc-aligned rebuild**, not a patch of the Vue/Express prototype.

The source of truth is `D:\Business_Analytics\mern-project-architecture-and-design.md` (referred to below as **the Design Doc**). This correction pack exists to make sure the rebuild does not carry the prototype's defects into the new codebase.

---

## 1. Authority order

When two documents disagree, resolve in this order:

1. **`mern-project-architecture-and-design.md`** — architecture, stack, roles, collections, API style, money rules, visual direction.
2. **`05_canonical_contracts.md`** — the concrete contracts derived from the Design Doc (endpoints, payloads, formulas, invariants).
3. **`03_backend_rebuild_guide.md` / `04_frontend_rebuild_guide.md`** — implementation order and reference code.
4. **The prototype source** — behavioral evidence only. It is **not** a template to copy.

If the Design Doc and this pack genuinely conflict, **stop and update the Design Doc or `05` first**. Do not let code become a third opinion.

---

## 2. What changed from the first correction draft

The first draft assumed the prototype would be patched in place. That is no longer the plan. These decisions are **superseded**:

| Area | First draft (superseded) | Design-doc-aligned target |
|---|---|---|
| Frontend | Vue 3 + Vue Router + Pinia-style store | **React + Vite + React Router**, `.jsx`, feature folders |
| Backend layout | Existing `controllers/`, `models/`, `routes/` | **`server/src/modules/<feature>/`**, ES modules |
| API prefix | `/api/v1` | **`/api`** (as shown in the Design Doc) |
| Roles | Numeric `765 / 777 / 999` | **String `admin` / `user`**, role constants |
| Auth identity | `Employees` document with password | **`users`** (login/role) linked to **`employees`** (HR/pay) |
| Money | JS floats, `round2` | **Integer minor units (centavos)** + `money.js` |
| Payroll storage | One `PayrollPeriod` per employee/month | **`payPeriods` + `payrollRuns` + `payslips`** |
| Payroll lifecycle | Recompute on every attendance write | **draft → calculated → approved → paid**, payslips are snapshots |
| Attendance | Direct write, no approval | **pending → approved/rejected**, payroll uses approved records only |
| Error shape | `{ "error": { ... } }` | `{ "success": false, "error": { ... } }` |
| Response shape | Bare arrays/objects | `{ "success": true, "data": ..., "meta": ... }` |
| Validation | Hand-rolled checks | **Schema validation middleware** (Zod/Joi/express-validator) |
| Frontend state | Vue stores | **AuthContext + feature hooks** (React) |
| UI direction | Dark navy dashboard with emoji | **Retro/editorial paper, teal, ink, vermilion; line icons** |
| Employee UI | Deleted `User_Frontend` | **One React client with admin and employee areas** |

The prototype-specific patch instructions are preserved in `archive/` for reference only. **Do not execute the archive guides for the rebuild.**

---

## 3. What the Design Doc requires

### 3.1 Product scope (MVP)

| Module | Required behavior |
|---|---|
| Auth | Login, logout, token refresh, change password |
| Users | Admin creates accounts, assigns `admin`/`user`, deactivates accounts |
| Employees | HR record: department, position, pay rate, bank details |
| Attendance | Daily time records, employee submission, **admin approval** |
| Payroll | Pay periods and runs: compute, review, approve, lock |
| Payslips | Per-employee, per-period payslip with PDF download |
| Audit | Log of sensitive actions: who changed what, and when |

Later (do not build in MVP): leave, loans/cash advances, advanced OT rules, reports/exports, 13th month/bonus, email delivery.

### 3.2 Architecture

- Pure JavaScript, no TypeScript.
- React + Vite, no Next.js, no MUI/shadcn/component library.
- Express + MongoDB/Mongoose, **ES modules** on both sides.
- `client/` and `server/` top-level folders; `docs/` for API, roles, payroll rules.
- Controllers handle HTTP only; services hold business rules; models/repositories handle data.
- Validate every body, query, and param before the controller.
- Never return `passwordHash`, bank details, or tokens by default.

### 3.3 Roles and access

- `admin` manages employees, attendance, payroll, settings, audit.
- `user` sees only their own profile, attendance, leave, payslips.
- Server-side enforcement: `authenticate` then `authorize(...roles)`, plus **ownership checks** in services.
- Cross-employee access must return `404` or `403` without revealing existence.
- Client guards only hide UI; they are not security.
- First admin is seeded by script; no public signup. Never allow role selection from a request body.
- Guard against deactivating/demoting the last admin.

### 3.4 Data model

| Collection | Required fields |
|---|---|
| `users` | `email`, `passwordHash` (`select:false`), `role`, `isActive`, `mustChangePassword`, `lastLoginAt` |
| `employees` | `userId`, `employeeNo`, name, department, position, employment type, hire date, pay type, base rate, bank (encrypted), status |
| `attendance` | `employeeId`, `date`, `timeIn`, `timeOut`, `hoursWorked`, `overtimeHours`, `status`, `approvedBy` |
| `payPeriods` | `startDate`, `endDate`, `payDate`, `status` |
| `payrollRuns` | `periodId`, `status`, `totals`, `createdBy`, `approvedBy`, `approvedAt` |
| `payslips` | `runId`, `employeeId`, `earnings[]`, `deductions[]`, `gross`, `net`, rate/hours snapshot |
| `adjustments` | `employeeId`, `type`, `amount`, `periodId`, `reason` |
| `auditLogs` | `actorId`, `action`, `entity`, `entityId`, `before`, `after`, `ip`, `createdAt` |

The rebuild must not reintroduce `EmployeeDailyLog` + `SystemDailyLog` dual writes, per-employee payroll documents, or embedded unbounded arrays.

### 3.5 Payroll rules

- Money is stored as **integers in minor units**, never floats.
- One pure calculator (`payroll.calculator.js`) with no database access.
- Run lifecycle: `draft → calculated → approved → paid`; only draft/calculated are recalculable.
- Payslips are **immutable snapshots** after approval. Corrections go in the next run as adjustments/reversals.
- Contribution and tax tables live in `settings` with effective dates, not hard-coded branches.
- Approval is transactional: run + payslips + audit log.
- One run per period via unique index.
- Prevent double-processing and late attendance edits against approved/paid periods.

### 3.6 Auth

- bcrypt password hashing.
- Short-lived access token + longer refresh token.
- Tokens in **httpOnly, SameSite cookies**, not `localStorage`.
- `authenticate` re-checks `isActive` and `tokenVersion`.
- New employee accounts get `mustChangePassword: true`.
- Rate-limit login and refresh.

### 3.7 Visual direction

- Warm paper `#EFE8DD`, muted teal `#76ABAE`, charcoal ink `#303841`, vermilion `#FF5722`.
- Space Grotesk display, DM Sans body.
- Thin charcoal borders, offset shadows only on important surfaces, 4/6px radii.
- One primary action per view; table figures use `font-variant-numeric: tabular-nums`.
- Payslip styled like printed paper; print styles remove color/shadows/sidebar.
- Modals: focus trap, `Esc`, return focus.
- No emoji icon system; use consistent line icons.
- Role badges use fill style, not new hues.

---

## 4. Prototype reality (why a patch is not enough)

The prototype is a useful behavioral prototype, but it contradicts the Design Doc at the foundation:

| Area | Prototype | Design Doc | Consequence |
|---|---|---|---|
| Frontend | Vue SFCs, one admin-only app | React + Vite, admin + employee | Cannot reuse components/state |
| Backend | CommonJS controllers/models | ES modules, feature modules | Import/style mismatch everywhere |
| Roles | `765`, `777`, `999` magic numbers | `admin`, `user` | Data migration + auth rewrite |
| Identity | `Employees` holds login + pay | `users` + `employees` | Schema split required |
| Money | Floats and three daily-rate formulas | Integer minor units, one calculator | Payroll rewrite |
| Payroll | Per-employee monthly row | Periods → runs → payslips | Reporting/approval model missing |
| Attendance | Direct write; two collections | Approval workflow; one collection | Integrity + audit rewrite |
| Audit | None | Required | Cross-cutting addition |
| API | Bare payloads, ad-hoc errors | Envelope + stable codes | Client rewrite |
| UI | Dark navy + emoji | Retro editorial system | Visual rewrite |

**Conclusion:** use the prototype to understand screens and business intent, but build the new system from `05` and the Design Doc.

---

## 5. Defect disposition under the rebuild

Every P0/P1 defect in `02_defect_register.md` is still real. The rebuild must prevent each one **by construction**, not by remembering to patch it.

| Defect class | Prototype evidence | Rebuild prevention |
|---|---|---|
| Public admin signup | `adminAuth.js` | Seed script only; no signup route; role never read from body |
| Unauthenticated writes | `/test` mount | No test-write route; all mutations behind `authenticate` + `authorize` |
| Secret logging | `verifyJWT.js` | Auth middleware logs only request id + error name; secret validated at boot |
| Password/bank leakage | `.find()` responses | DTOs + `select:false` on `passwordHash` and bank fields |
| Three daily rates | `dailywageCalcu.js`, two controllers | One pure calculator; no controller math |
| Double overtime/holiday | `addDataController`, `payrollController` | Calculator owns every earning/deduction once; tests lock it |
| Full-month pay for partial month | `grossPay = basicPay - ...` | Sum approved day pay for the period |
| Tax before contributions | `governmentCalculations.js` | Settings-driven taxable base after mandatory contributions |
| Dual attendance stores | `EmployeeDailyLog` + `SystemDailyLog` | One `attendance` collection with unique `(employeeId, dateKey)` |
| No approval/audit | direct writes | `status` workflow + transactional audit log |
| Non-idempotent payroll | no unique index | Unique run per period; unique payslip per run+employee |
| Broken route names / double encoding | Vue views | Typed route constants? At minimum route tests and `periodId` params, not month labels |
| Blank root / expired session | router + fetch calls | Redirect routes, 401 interceptor, session-expired screen |
| Mock pages presented as live | Reports/Settings/Notifications | Mark demo-only or wire to real endpoints; no fake success |
| Inconsistent status labels | dashboard vs attendance | One status derivation in shared UI constants |
| No tests | empty test folder | Calculator + permission matrix + flow tests in CI |

---

## 6. Rebuild strategy

### 6.1 Do not port the prototype folder structure

Target layout:

```text
payroll-system/
├── client/                 # React + Vite
│   └── src/
│       ├── app/            # App.jsx, router.jsx, providers.jsx
│       ├── components/     # ui/ + common/
│       ├── features/       # auth, users, employees, attendance, payroll, payslips, profile, dashboard
│       ├── hooks/
│       ├── lib/            # api client
│       ├── utils/
│       ├── config/
│       └── styles/
├── server/                 # Express + Mongoose, ES modules
│   └── src/
│       ├── config/
│       ├── modules/        # auth, users, employees, attendance, payroll, payslips, settings, audit
│       ├── middleware/
│       ├── shared/
│       ├── scripts/
│       ├── app.js
│       └── server.js
├── docs/
│   ├── API.md
│   ├── ROLES.md
│   └── PAYROLL-RULES.md
└── package.json            # root scripts
```

### 6.2 Build vertical slices

Do not build all backend then all frontend. Each slice must be usable and tested:

1. Scaffold + health + env + response envelope.
2. Auth + users + guards.
3. Employees.
4. Attendance submission/approval.
5. Payroll calculator + period/run lifecycle.
6. Payslips + PDF.
7. Admin UI for each slice.
8. Employee UI for each slice.
9. Audit, settings, dashboard, reports (or explicit demo labels).
10. Design polish, accessibility, performance, CI.

`06_rollout_and_tests.md` gives the gate order.

### 6.3 Keep the prototype running during the rebuild

- Do not edit the prototype in place for the rebuild.
- Use it as a screen/behavior reference and as a migration source.
- Only migrate data after the new schema and calculator are stable.
- Cut over when parity tests pass; keep a rollback path.

---

## 7. Conflict-resolution rules

Apply these whenever a decision is unclear:

1. **Architecture** → Design Doc wins.
2. **Payroll math / integrity** → `05_canonical_contracts.md` wins; it is the detailed interpretation of the Design Doc.
3. **UI visual** → Design Doc's visual direction wins.
4. **Prototype behavior** → only wins if it reveals a product requirement not covered elsewhere; then document it in `05` before coding.
5. **Convenience vs security** → security wins.
6. **One source of truth** → if two modules need the same rule, extract it to `shared/` or `settings`; never duplicate.

---

## 8. Product decisions still required

These are not defects; they are choices the rebuild must make explicitly. Record the answer in `05` and `docs/PAYROLL-RULES.md` before implementation.

| Decision | Why it matters | Default in this pack |
|---|---|---|
| Pay frequency | Monthly vs semi-monthly vs weekly changes period boundaries | Monthly, configurable in settings |
| Work-week basis | Daily rate denominator | `workDaysPerWeek × 52 / 12` |
| Holiday calendar source | Pay multipliers and attendance day type | `settings`/`holidays` collection, effective-dated |
| Contribution/tax tables | Net pay and compliance | Effective-dated settings, PH 2026 sample tables |
| Overtime approval | Whether OT is automatic or approved | Attendance must be approved; OT included when approved |
| Night-shift policy | 22:00–06:00 premium | Compute overlap from actual times; no `nightWorker` flag |
| Bank encryption | Sensitive data at rest | Field-level encryption + `select:false` |
| PDF library | Payslip download | `pdfkit` (Design Doc example) |
| Email delivery | Payslip notification | Out of MVP |
| Leave/loans | Later scope | Do not build in MVP |

---

## 9. Alignment acceptance checklist

The rebuild is aligned only when all are true:

- [ ] `client/` is React + Vite with `.jsx`; no Vue files or Vue Router.
- [ ] `server/` uses ES modules and `modules/<feature>/` layout.
- [ ] API base is `/api`; responses use the `success/data/meta` and `success/error` envelopes.
- [ ] Roles are `admin` / `user` constants; no numeric role literals.
- [ ] `users` and `employees` are separate collections linked by `userId`.
- [ ] All money is stored and returned as integer minor units; one `money.js`.
- [ ] One pure payroll calculator; no controller or component computes pay.
- [ ] Payroll follows `draft → calculated → approved → paid`; payslips are snapshots.
- [ ] Attendance has `pending → approved/rejected`; payroll uses approved rows only.
- [ ] Audit log entries exist for salary, role, attendance override, and payroll actions.
- [ ] No public signup, no unauthenticated mutation, no secret/password/bank leakage.
- [ ] UI uses the paper/teal/ink/vermilion tokens, Space Grotesk/DM Sans, line icons, tabular money.
- [ ] Employee area exists (dashboard, own attendance, own payslips, profile).
- [ ] Permission-matrix tests pass: 401, 403, 200, cross-employee 404/403.
- [ ] Calculator tests cover partial periods, OT, night diff, holidays, rounding, and zero hours.
- [ ] CI runs install, lint (if adopted), tests, and build.
