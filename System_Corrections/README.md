# System Corrections — Flow Consistency & Defect Remediation

**Target:** `Business Analytics Prototype` (`Admin_Frontend` + `Backend_and_Database`)
**Snapshot audited:** 2026-12-01
**Purpose:** Correct the broken and inconsistent flows in the existing payroll/attendance prototype, and provide an ordered, verifiable fix path.

---

## 1. What this folder is

This is a **correction pack**, not a rewrite. It contains:

| File | Use it for |
|---|---|
| `01_flow_audit.md` | Understanding how the system actually flows today, where the flows disagree, and the intended corrected flow |
| `02_defect_register.md` | The full list of defects with severity, exact file/line, symptom, and fix reference |
| `02_defect_register.csv` | The same register in spreadsheet form for task tracking |
| `03_backend_fix_guide.md` | Step-by-step backend fixes with before/after code |
| `04_frontend_fix_guide.md` | Step-by-step frontend fixes with before/after code |
| `05_canonical_contracts.md` | The single source of truth: data model, API contract, payroll formula, role matrix |
| `06_rollout_and_tests.md` | Execution order, migration, test cases, acceptance criteria, rollback |
| `07_reference_fixes/` | Drop-in reference implementations of the highest-risk fixes (not auto-applied) |

> Nothing in the prototype was modified. The reference files are templates to copy in during the rollout.

---

## 2. Headline findings

The prototype builds successfully (`npm run build` ✅) and every backend file passes `node --check` ✅. **The problems are runtime, data-integrity, and security problems — not syntax errors.** They are the kind a build will never catch.

The five root causes behind almost every defect:

1. **Three different daily-wage formulas.** Attendance uses `basicPay / workingDays.length`, payroll uses `basicPay / 22`, and the math module uses a 365-day formula. The same employee can show three different daily wages in one day.
2. **Two competing attendance stores.** `EmployeeDailyLog` (embedded array, used by payroll) and `SystemDailyLog` (used by dashboard/attendance) are written separately with no transaction. They can disagree forever after one failed write.
3. **Payroll double-counts and uses the wrong base.** Gross pay is `monthlyBasicPay − deductions + additions` instead of earned days. Overtime is added to `daywage` and again as `overtimePay`; holiday `daywage` (already multiplied) is added on top of the full monthly salary.
4. **The end-to-end admin flow is broken at three specific points.** Add/Edit employee redirect to a route name that does not exist; `/` renders an empty shell; the payroll detail month is double-encoded and always returns 404.
5. **Security is inverted.** Admin signup is public (anyone can become admin), the test-data write endpoint is unauthenticated (anyone can create payroll), the JWT secret is printed to the console on every request, and two endpoints return bcrypt password hashes.

---

## 3. Top blockers — fix these first

| # | Blocker | Where | Fix guide |
|---|---|---|---|
| 1 | Public admin registration | `routes/admin_routes/adminAuth.js:6` | `03` Step B1.1 |
| 2 | Unauthenticated payroll/attendance writes | `server.js:16`, `routes/test.js` | `03` Step B1.4 |
| 3 | JWT secret logged every request | `middleware/verifyJWT.js:11` | `03` Step B1.2 |
| 4 | Password hashes returned by APIs | `employeesController.js:5`, `addEmployeeController.js:126` | `03` Step B2.3 |
| 5 | Add/Edit redirect to non-existent route `"Employees"` | `AddEmployee.vue:84`, `EditEmployee.vue:141` | `04` Step F4.2 |
| 6 | `/` renders blank layout | `router/index.js:29-46` | `04` Step F1.2 |
| 7 | Payroll detail month is double-encoded → 404 | `Middlepage.vue:82`, `PayrollView.vue:35` | `04` Step F5.2 |
| 8 | Inconsistent daily rate / payroll math | `math/dailywageCalcu.js`, `payrollController.js:46`, `attendanceController.js:46` | `03` Step B4 |
| 9 | Dual attendance write with no transaction | `addDataController.js:163-191` | `03` Step B5.2 |
| 10 | Token expiry produces empty screens (no global 401 handling) | all `fetch()` calls | `04` Step F0/F1 |

---

## 4. How to use this pack

1. Read `01_flow_audit.md` to agree on the **target flow** before changing code.
2. Freeze scope with `02_defect_register.csv` (filter by `P0`, then `P1`).
3. Apply fixes in the order of `06_rollout_and_tests.md`. Do not start with the UI.
4. For every step, run the listed verification command and record the result.
5. Copy reference files from `07_reference_fixes/` only after reading their header comment; they assume the contracts in `05`.

---

## 5. Severity legend

| Level | Meaning | Rule |
|---|---|---|
| **P0** | Security breach, data corruption, or a blocked core flow | Stop and fix before any demo/deploy |
| **P1** | Wrong money/attendance result or major UX dead end | Fix in the same release |
| **P2** | Inconsistency, duplicated logic, maintainability | Fix before adding features |
| **P3** | Polish, performance, dead code, a11y | Scheduled cleanup |

---

## 6. Important scope notes

- The **employee-facing frontend is absent** from the working tree (`User_Frontend` is deleted in the working tree but still in git `HEAD`). Employee auth exists in the backend (`/employees/auth/login`) but no employee UI consumes it. This pack documents the admin flow and defines the employee contract; restoring `User_Frontend` is a separate decision.
- The **reports, settings, notifications, and calendar pages are static mockups**. They are not defects in isolation, but they are misleading because they look live. The guide either wires them to real endpoints or marks them explicitly as demo-only.
- No runtime test was executed because the backend needs a local MongoDB. All findings are from source inspection plus a successful production build and a full `node --check` pass.
