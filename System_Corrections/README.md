# System Corrections — Design-Doc-Aligned Rebuild Pack

**Target:** re-development of the payroll system described in `../mern-project-architecture-and-design.md`
**Reference implementation audited:** `Business Analytics Prototype` (`Admin_Frontend` + `Backend_and_Database`)
**Snapshot audited:** 2026-12-01
**Purpose:** prevent the prototype's defects from surviving into the React/MERN rebuild, and give the rebuild one set of contracts.

---

## 1. Read this first

The project is **not** patching the Vue prototype. It is rebuilding against the Design Doc:

- **React + Vite** client (not Vue)
- **Express + Mongoose** server with ES modules and `modules/<feature>/`
- **String roles** `admin` / `user`
- **`users` + `employees`** split
- **Integer minor units** for money
- **Pay periods → payroll runs → payslips**
- **Attendance approval** workflow
- **Audit log** for sensitive actions
- **`/api`** endpoints and the `success/data/meta` envelope
- **Retro/editorial** visual system (paper, teal, ink, vermilion)

Start with `00_design_alignment.md`, then use `05_canonical_contracts.md` as the build contract.

---

## 2. What is in this folder

| File | Use it for |
|---|---|
| `00_design_alignment.md` | **Read first.** Authority order, every design-doc decision, what was superseded from the first draft, rebuild strategy |
| `01_flow_audit.md` | How the prototype actually flows today, why it cannot be patched into the target, and the target flows |
| `02_defect_register.md` | Full defect evidence with severity, exact file/line, and how the rebuild prevents each one |
| `02_defect_register.csv` | Spreadsheet version for task tracking |
| `03_backend_rebuild_guide.md` | Step-by-step **server** build: scaffold, auth, users, employees, attendance, payroll, payslips, audit |
| `04_frontend_rebuild_guide.md` | Step-by-step **client** build: React scaffold, tokens, auth guards, admin/employee features |
| `05_canonical_contracts.md` | Single source of truth: schema, endpoints, envelopes, role matrix, payroll rules, env vars |
| `06_rollout_and_tests.md` | Vertical-slice order, migration, test matrix, acceptance, rollback, CI |
| `07_reference_fixes/` | Drop-in reference code for the highest-risk pieces (contracts, calculator, guards, models, UI primitives) |
| `archive/` | The first draft's prototype-patch guides. **Reference only — do not execute for the rebuild.** |

---

## 3. Headline findings

The prototype builds successfully (`vite build` ✅) and every backend file passes `node --check` ✅. **The problems are runtime, data-integrity, and security problems — and a fundamental architecture mismatch with the Design Doc.**

The seven root causes:

1. **The frontend is the wrong stack.** The Design Doc requires React; the prototype is Vue. Component/state/router work cannot be reused.
2. **The auth model is the wrong shape.** The prototype stores login credentials on `Employees`; the Design Doc separates `users` (login/role) from `employees` (HR/pay). Roles are magic numbers (`765/777/999`) instead of `admin/user`.
3. **Money is inconsistent.** Three daily-rate formulas, float arithmetic, overtime/holiday double-counting, full-month pay for partial months, and tax before contributions.
4. **Attendance has two sources of truth.** `EmployeeDailyLog` and `SystemDailyLog` are written separately with no transaction. The Design Doc requires one `attendance` collection with an approval workflow.
5. **Payroll has no lifecycle.** There are per-employee monthly rows, but no pay periods, runs, approval, locking, or immutable payslip snapshots.
6. **Security is inverted.** Admin signup is public, `/test` writes payroll anonymously, the JWT secret is logged, and APIs return bcrypt hashes.
7. **The admin flow is broken at specific points.** Add/Edit redirect to a non-existent route, `/` renders an empty shell, payroll detail double-encodes the month, and expired sessions produce blank screens.

---

## 4. Top blockers — fix by construction

| # | Blocker | Prototype evidence | Rebuild rule |
|---|---|---|---|
| 1 | Public admin registration | `adminAuth.js:6` | Seed admin only; no `/signup`; role never read from body |
| 2 | Unauthenticated payroll/attendance writes | `server.js:16`, `routes/test.js` | No test-write route; every mutation authenticated + authorized |
| 3 | JWT secret logged every request | `verifyJWT.js:11` | Log request id + error name only; validate secrets at boot |
| 4 | Password hashes returned | `employeesController.js:5`, `addEmployeeController.js:126` | DTOs + `select:false`; bank fields masked |
| 5 | Wrong frontend stack | `Admin_Frontend` (Vue) | Build `client/` in React per Design Doc |
| 6 | Login and HR data coupled | `models/admin_models/Employee.js` | `users` + `employees` with `userId` |
| 7 | Numeric magic roles | `middleware/role.js` | `ROLES.ADMIN` / `ROLES.USER` string constants |
| 8 | Inconsistent payroll math | `math/dailywageCalcu.js`, `payrollController.js:46`, `attendanceController.js:47` | One pure calculator, integer minor units |
| 9 | Dual attendance write | `addDataController.js:163-191` | One `attendance` collection + unique `(employeeId, dateKey)` |
| 10 | No payroll lifecycle | `EmployeePayrollLog` | `payPeriods` → `payrollRuns` → immutable `payslips` |
| 11 | No audit trail | none | `auditLogs` written transactionally for sensitive actions |
| 12 | Broken admin navigation | `AddEmployee.vue:84`, `EditEmployee.vue:141`, `router/index.js:29-46` | Route constants + 404 + redirect + route tests |
| 13 | Payroll detail 404 | `Middlepage.vue:82`, `PayrollView.vue:35` | Use `runId`/`payslipId` params, never pre-encode labels |
| 14 | Blank screens on expiry | all `fetch()` calls | API interceptor + session-expired screen |
| 15 | Mock pages look live | Reports/Settings/Notifications | Wire to API or label demo-only; no fake success |

---

## 5. How to use this pack

1. Read `00_design_alignment.md` and `05_canonical_contracts.md` with the Design Doc open.
2. Freeze scope with `02_defect_register.csv` (filter `P0`, then `P1`).
3. Build in the order of `06_rollout_and_tests.md`; do not start with UI polish.
4. For every step, run the listed verification command and record the result.
5. Copy from `07_reference_fixes/` only after reading the file header; the code assumes the contracts in `05`.
6. Do not execute `archive/` guides on the new codebase.

---

## 6. Severity legend

| Level | Meaning | Rule |
|---|---|---|
| **P0** | Security breach, data corruption, or a blocked core flow | Stop and fix before any demo/deploy |
| **P1** | Wrong money/attendance result or major UX dead end | Fix in the same release |
| **P2** | Inconsistency, duplicated logic, maintainability | Fix before adding features |
| **P3** | Polish, performance, dead code, a11y | Scheduled cleanup |

---

## 7. Scope notes

- **MVP only:** auth, users, employees, attendance, payroll runs, payslips, audit. Leave, loans, advanced OT, reports/exports, 13th month, and email are later.
- **Employee UI is in scope.** The prototype's `User_Frontend` is absent, but the Design Doc requires an employee dashboard, own attendance, and own payslips.
- **No runtime test of the prototype was executed** because it needs a local MongoDB. Findings are from source inspection plus a successful production build and a full `node --check` pass.
- **No code in the prototype was modified.** The reference files are templates for the rebuild.
