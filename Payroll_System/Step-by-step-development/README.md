# Payroll System — Build Execution Pack

This folder holds the step-by-step plan for the new payroll system.

- The **plan** lives in the numbered files here (`00_…` to `12_…`).
- The **application** is built in the parent folder: `../client/`, `../server/`, `../docs/`.
- The **status** of every phase is tracked in [`STATUS.md`](./STATUS.md).

Do not add application code to `Business Analytics Prototype/`. That Vue/CommonJS folder is
evidence of what to avoid, not a template.

---

## 1. Authority order

When documents disagree, resolve in this order:

1. `../../mern-project-architecture-and-design.md` — architecture, stack, roles, collections,
   API style, money rules, visual direction.
2. `../../System_Corrections/05_canonical_contracts.md` — concrete schemas, endpoints, formulas,
   invariants.
3. `../../System_Corrections/03_backend_rebuild_guide.md` and
   `../../System_Corrections/04_frontend_rebuild_guide.md` — implementation detail and reference
   code pointers.
4. This pack — **execution order, file ownership, and task tracking only**. It does not change
   architecture or payroll math.
5. `Business Analytics Prototype/` — behavioral evidence only.

If a genuine conflict remains, stop and resolve it in `05` and this pack together. Do not let
code become a third opinion.

---

## 2. Decisions this pack fixes up front

These are recorded so an agent never has to guess. Changing one requires updating this section,
`STATUS.md` (decision log), and every affected phase file.

| ID | Decision | Reason |
|---|---|---|
| D-1 | **pnpm workspace rooted at `Payroll_System/`**, packages `client` and `server`. | The Design Doc (authority 1) specifies a pnpm workspace; the npm commands inside `05` §10.3 are equivalent and not a stack change. |
| D-2 | **The user↔employee link is stored once: `employees.userId`.** `users` has no `employeeId` field. `req.user.employeeId` and `/api/users/me.employeeId` are resolved by an indexed lookup on `Employee.userId`. | Two copies of a link drift. `05` §2.1 does not list `employeeId` on `users`; the reference `user.model.js` adds one, but it must not be copied. |
| D-3 | **Admin-created accounts require an explicit temporary password** (minimum 12 characters) and always get `mustChangePassword: true`. No endpoint ever returns a password. | Removes an optional branch from the contract (`05` §9.2 marks `password?`). First login forces a change. |
| D-4 | **MVP ships no Reports and no Notifications pages.** Settings, holidays, and audit are in scope. Reports/exports are later scope per the Design Doc. | Omitting a feature is safer than shipping a mock that looks live (defects P1-19, P1-20). |
| D-5 | **All admin screens are built in phase 07**, including employees, even though `06` P2 mentions a form. Employee screens are built in phase 08. | Keeps every UI slice after the backend contract is frozen and avoids building shared UI twice. |
| D-6 | **Business dates are `dateKey` strings** (`YYYY-MM-DD`, `Asia/Manila`). `date` columns are UTC midnight of the key and are used only for range/sort. | Prevents the prototype's UTC/local mix (defect P1-03). |

### Contract clarification CR-1 — payslip grouping

`05` §7.3 subtracts `late`/`undertime` inside day pay, while §7.6 lists `LATE`/`UNDERTIME` as
deduction codes and requires `grossMinor` to equal the sum of earnings. Applying both would
subtract the same minutes twice.

The build uses this model:

```text
earnings[]   = BASE_PAY, HOLIDAY_PREMIUM, OVERTIME, NIGHT_DIFF, ALLOWANCE, BONUS   (positive)
deductions[] = LATE, UNDERTIME, SSS, PHILHEALTH, HDMF, WITHHOLDING_TAX, LOAN, OTHER_DEDUCTION
grossMinor      = Σ earnings.amountMinor
deductionsMinor = Σ deductions.amountMinor
netMinor        = max(0, grossMinor − deductionsMinor)
```

- Absence earns `0`; it is never also a deduction line.
- The canonical fixture in `05` §7.8 is asserted as **day net ₱1,362.50**
  (earned ₱1,387.50 − late ₱25.00 = `136250` minor). Rates, multipliers, rounding, contributions,
  and tax are unchanged.
- Adjustment types `allowance`/`bonus` add an earnings line; `deduction`/`loan` add a deduction
  line. They do not alter `grossMinor` by subtraction.

Every phase file that touches money must follow CR-1.

### Contract clarification CR-2 — employee contact fields and self-profile

The Design Doc permission matrix requires every user to view and edit their own contact details,
but `05` §2.2 defines no contact fields and §9.3 exposes employees only to admins.

The build adds:

- `employees.contact = { phone: '', address: '' }` (both trimmed strings, no index).
- `GET /api/employees/me` — authenticated, resolves the employee from `req.user.employeeId`,
  returns the safe employee DTO (no bank).
- `PATCH /api/employees/me` — authenticated, strict schema accepting only `contact`.

Salary, position, schedule, status, and bank remain admin-editable only. `/api/employees/me`
must be registered **before** `/api/employees/:id`, or Express will treat `me` as an id.

---

## 3. Target tree

```text
Payroll_System/
├── README.md                 # app setup (created in PS-015)
├── package.json              # pnpm workspace root (created in PS-001)
├── pnpm-workspace.yaml
├── docker-compose.yml        # local Mongo replica set (PS-003)
├── client/                   # React + Vite
├── server/                   # Express + Mongoose, ES modules
├── docs/                     # API.md, ROLES.md, PAYROLL-RULES.md (built in phases)
│
└── Step-by-step-development/ # this plan
    ├── README.md
    ├── STATUS.md
    ├── 00_BUILD_CONVENTIONS.md
    ├── 01_FOUNDATION.md
    ├── 02_AUTH_AND_USERS.md
    ├── 03_EMPLOYEES.md
    ├── 04_ATTENDANCE.md
    ├── 05_SETTINGS_AND_CALCULATOR.md
    ├── 06_PAY_PERIODS_RUNS_PAYSLIPS.md
    ├── 07_ADMIN_UI.md
    ├── 08_EMPLOYEE_UI.md
    ├── 09_DASHBOARD_AND_SUPPORTING_PAGES.md
    ├── 10_DESIGN_A11Y_PERFORMANCE.md
    ├── 11_TESTING_AND_RELEASE.md
    └── 12_MIGRATION_AND_CUTOVER.md
```

`docs/API.md`, `docs/ROLES.md`, and `docs/PAYROLL-RULES.md` are created during the phase that
first needs them, not up front.

---

## 4. Phase map and gates

| Phase | File | Build | Exit gate |
|---|---|---|---|
| **P0** | `01_FOUNDATION.md` | Workspace, env, DB, app bootstrap, envelopes, client shell, tokens, API client, UI primitives, CI | Health + 404 envelope work; client builds; tests and CI pass |
| **P1** | `02_AUTH_AND_USERS.md` | `users`, auth service, cookies, guards, seed admin, last-admin guard, login UI | Permission matrix for auth/users passes; no token in `localStorage` |
| **P2** | `03_EMPLOYEES.md` | Employee model, encryption, DTOs, CRUD, bank reveal, salary audit | Validation, duplicate, and leakage tests pass |
| **P3** | `04_ATTENDANCE.md` | Attendance model, minute engine, submit/approve/reject, audit | Unique-day, ownership, overnight, and approval tests pass |
| **P4** | `05_SETTINGS_AND_CALCULATOR.md` | Effective-dated settings, seeds, pure calculator, rules doc | Full calculator fixture suite passes |
| **P5** | `06_PAY_PERIODS_RUNS_PAYSLIPS.md` | Periods, runs, payslips, adjustments, lifecycle, PDF, lock | Lifecycle, immutability, totals, and audit tests pass |
| **P6** | `07_ADMIN_UI.md` | Admin dashboard shell and all admin screens | Admin flows work after refresh/direct link; no client math |
| **P7** | `08_EMPLOYEE_UI.md` | Employee dashboard, own attendance, own payslips, profile | Ownership tests and mobile pass |
| **P8** | `09_DASHBOARD_AND_SUPPORTING_PAGES.md` | Admin dashboard, holidays, remove mock surfaces | No number without an API source |
| **P9** | `10_DESIGN_A11Y_PERFORMANCE.md` | Design polish, accessibility, print, bundle | Design/a11y/build checks pass |
| **Release** | `11_TESTING_AND_RELEASE.md` | Full matrix, security review, CI hardening, release checklist | All gates signed off |
| **P10** | `12_MIGRATION_AND_CUTOVER.md` | Data migration, parallel run, cutover, rollback | Counts/diff approved; rollback rehearsed |

Do not start a phase until the previous gate passes. The one allowed exception is documented
inside a phase file (for example, the payroll lock arrives in phase P5 and is wired into
attendance at task `PS-508`).

---

## 5. How an agent works a task

1. Open `STATUS.md`. Note the current phase and the next task.
2. Open the phase file and locate the task by ID (for example `PS-304`).
3. Read the phase's **Contract anchors** and the task's **Rules** before writing code.
4. Create or edit **only** the files listed for that task, plus its tests. If a file outside the
   list must change, record why in the task's commit message.
5. Implement, then run the task's **Verify** command.
6. If green: tick the task checkbox, add a row to the `STATUS.md` run log with the command and
   result, and commit.
7. If red: fix the cause. Do not weaken a test, skip a check, or suppress a type/lint error.
8. If blocked: record the blocker in `STATUS.md`, leave the task unchecked, and take the next
   task in the same phase that does not depend on it.

### Task ID scheme

| Range | Phase |
|---|---|
| `PS-0xx` | Foundation |
| `PS-1xx` | Auth and users |
| `PS-2xx` | Employees |
| `PS-3xx` | Attendance |
| `PS-4xx` | Settings and calculator |
| `PS-5xx` | Pay periods, runs, payslips |
| `PS-6xx` | Admin UI |
| `PS-7xx` | Employee UI |
| `PS-8xx` | Dashboard and supporting pages |
| `PS-9xx` | Design, accessibility, performance |
| `PS-10xx` | Testing and release |
| `PS-11xx` | Migration and cutover |

### Tracking rules

- **Task status lives in the phase files** (the `- [ ]` checkbox on each task heading).
- **Phase status lives in `STATUS.md`.** It is the only place for current focus, blockers,
  decisions, and the run log.
- A phase is done only when every task is checked **and** the phase gate checklist passes.
- Never check a task without a run-log entry. "It should work" is not a verification.
- One task = one commit, message prefix `PS-XXX:`.

---

## 6. Definition of done for any task

- The code is in the correct module/feature folder and imports only through documented paths.
- Every new route validates body/query/params and returns the `success/data/meta` envelope.
- Authorization is enforced server-side; ownership is checked in the service.
- Money is integer minor units; no component or controller computes pay.
- No secret, password hash, token, bank value, or salary amount appears in logs.
- New behavior has a test at the right layer (unit for pure logic, integration for routes).
- The task's **Verify** command ran and its result is in the run log.
- Affected docs (`docs/API.md`, `docs/ROLES.md`, `docs/PAYROLL-RULES.md`) were updated in the
  same change.

---

## 7. Scope freeze

**In MVP:** auth, users, employees, attendance, pay periods, payroll runs, payslips + PDF,
settings/tax tables, holidays, audit, admin dashboard, employee dashboard/profile.

**Out of MVP (do not build, do not scaffold, do not add a nav item):** leave management, loans
and cash advances (the `loan` adjustment type is allowed, a loan ledger is not), advanced
overtime rules, reports/exports, 13th month/bonus runs, email delivery, notifications,
biometric/import integrations.

If a later-scope item seems necessary, record the request in `STATUS.md`; do not implement it.

---

## 8. Start

Open `01_FOUNDATION.md` and begin at `PS-001`. Keep `STATUS.md` current as you go.
