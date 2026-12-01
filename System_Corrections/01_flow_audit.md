# 01 — Flow Audit: Prototype vs Design-Doc Target

This document records how the prototype actually behaves, then defines the target flow the rebuild must implement. The target is **not** a repaired version of the prototype; it is the MERN architecture in `../mern-project-architecture-and-design.md`.

> The prototype is Vue + CommonJS. The target is React + ES modules. The prototype is behavioral evidence only. See `00_design_alignment.md` for the full conflict resolution.

---

## 1. System map as built (prototype)

```text
Admin_Frontend (Vue 3 + Vite)                 Backend_and_Database (Express 5 + Mongoose, CJS)
─────────────────────────────                 ────────────────────────────────────────────────
src/views/Login.vue          ── POST ───────► /admins/auth/login
src/views/Dashboard.vue      ── GET  ───────► /admins/dashboard
                             ── GET ───────► /admins/dashboard/today-logs
src/views/EmployeesList.vue  ── GET  ───────► /admins/employees
src/views/AddEmployee.vue    ── POST ───────► /admins/addEmployee
src/views/EditEmployee.vue   ── GET/PUT ────► /admins/updateEmployee/:email
src/views/Attendance.vue     ── GET  ───────► /admins/attendance?filter=&date=
src/views/Middlepage.vue     ── GET  ───────► /admins/getlistofpayrolls/payrolls/:email
src/views/PayrollView.vue    ── GET  ───────► /admins/getlistofpayrolls/payroll/:email/:month
src/views/TestData.vue       ── POST ───────► /test/addData              ← unauthenticated
src/views/Reports.vue        ── none ───────► hardcoded data
src/views/Notifications.vue  ── none ───────► in-memory mock
src/views/Settings.vue       ── none ───────► fake save (setTimeout)
src/views/Calendar.vue       ── none ───────► hardcoded holiday copy
```

### Collections in play (prototype)

| Collection | Written by | Read by | Problem |
|---|---|---|---|
| `Employees` | `addEmployee` | list, edit, attendance, payroll | Holds login + bcrypt hash + pay + schedule in one document |
| `Admins` | public `auth/signup` | admin login | Anyone can mint an admin |
| `EmployeeDailyLog` (one doc/employee, embedded array) | `addData` | payroll calculation | Unbounded array, racy duplicate check |
| `SystemDailyLog` (one doc/employee/day) | `addData` | dashboard, attendance | Second source of truth |
| `EmployeePayrollLog` (one doc/employee/month) | payroll recalculation | payroll list/detail | No run lifecycle or approval |
| `Notifications` | nothing | nothing | Dead model |

**Immediate inconsistency:** attendance is duplicated into two collections with different shapes and no shared key constraint. Payroll reads one, every dashboard reads the other. The Design Doc requires one `attendance` collection with approval status.

---

## 2. Flow A — Attendance → payroll (prototype, broken)

```text
TestData.vue
  POST /test/addData  [email, date, timeIn, timeOut, breakStart, breakEnd]   ← no auth
        │
        ▼
addDataController
  1. find Employee by email
  2. parse scheduled/actual times with new Date()  (server-local timezone)
  3. absent = (!timeIn && !timeOut)
  4. late/undertime/overtime = minute diff vs schedule
  5. holiday/rest-day multiplier lookup
  6. baseDailyWage = basicPay / workingDays.length        ← FORMULA A
  7. daywage = dailyGrossWage(... overtime included ...)  ← OT embedded here
  8. overtimePay = (baseDailyWage/8/60) * OT * 1.25       ← OT computed again
  9. push into EmployeeDailyLog.employeeDailyLog[]        ← write 1
 10. SystemDailyLog.create(...)                           ← write 2 (no transaction)
 11. generateMonthlyPayrollInternal(email, date)
        │
        ▼
payrollController
 12. read EmployeeDailyLog array for the month
 13. dailyRate = basicPay / 22                            ← FORMULA B
 14. grossPay = basicPay − late/UT/absent + OT + holiday daywage
        ▲                                        ▲
        │                                        └─ daywage already contains multiplier AND OT
        └─ full monthly salary even for a partial month
 15. tax = computeTax(grossPay)                           ← before mandatory contributions
 16. upsert EmployeePayrollLog by { email, month }        ← no unique index
```

### Why this cannot be patched into the Design Doc

- Formula A (`/workingDays.length`), Formula B (`/22`), and the math module (`/ ((365 − (7−n)×52)/12)`) disagree. The same employee-day has three daily wages.
- `daywage` already contains the holiday multiplier and overtime. Payroll then adds `regularHolidayPay += log.daywage` **and** starts from the full monthly `basicPay`, so a holiday is paid roughly twice.
- Overtime is included in `daywage` and added again through `addPay.overtimePay`.
- `basicPay` is monthly, but used as the gross base for any month, even if only two days have logs.
- Two writes can diverge permanently if the process fails between them.
- The payroll upsert is not idempotent under concurrency (no unique index on employee + month).
- There is no approval step, no payroll run, no payslip snapshot, and no audit trail — all required by the Design Doc.

### Target flow (design-doc aligned)

```text
Employee or admin
  POST /api/attendance           (employee: own record; admin: any record)
  { employeeId?, date, timeIn, timeOut, breakMinutes }
        │
        ▼
validate schema → resolve employee from req.user (employee) or body (admin)
        │
        ▼
upsert attendance  { employeeId, dateKey }   unique(employeeId, dateKey)
  status: 'pending' (employee) or 'approved' (admin correction)
        │
        ▼
Admin review
  PATCH /api/attendance/:id/approve   → status 'approved', approvedBy, approvedAt
  PATCH /api/attendance/:id/reject    → status 'rejected'
        │
        ▼
Payroll run (admin)
  POST /api/payroll/runs              → draft for a pay period
  POST /api/payroll/runs/:id/calculate
      payroll.calculator(period, approved attendance, settings, adjustments)
      → per-employee payslip drafts (integer minor units)
  POST /api/payroll/runs/:id/approve  → transaction: run approved + payslips frozen + audit
  POST /api/payroll/runs/:id/pay      → paid (locked)
        │
        ▼
Employee reads own payslips:
  GET /api/payslips/me
  GET /api/payslips/:id/pdf
```

### One formula, stated once

The full rules live in `05_canonical_contracts.md` and `07_reference_fixes/server/src/modules/payroll/payroll.calculator.js`.

```text
monthlyWorkDays = workDaysPerWeek × 52 / 12
dailyRateMinor  = round(monthlyRateMinor / monthlyWorkDays)

basePayMinor    = dailyRateMinor
premiumMinor    = round(dailyRateMinor × (dayMultiplier − 1))
overtimeMinor   = round(overtimeMinutes × perMinuteMinor × 1.25)
nightDiffMinor  = round(nightDiffMinutes × perMinuteMinor × 0.10)
lateMinor       = round(lateMinutes × perMinuteMinor)
undertimeMinor  = round(undertimeMinutes × perMinuteMinor)

dayEarnings     = basePayMinor + premiumMinor + overtimeMinor + nightDiffMinor
periodEarnings  = Σ dayEarnings for approved days in the period
grossMinor      = periodEarnings + allowances + bonuses

attendanceDeductions = Σ lateMinor + undertimeMinor
taxableGross    = max(0, grossMinor − attendanceDeductions)
taxableMonthly  = taxableGross × periodsPerMonth
sssMonthly      = sssTable(taxableMonthly)
philHealthMonthly = philHealthTable(taxableMonthly)
hdmfMonthly     = hdmfTable(taxableMonthly)
taxMonthly      = taxTable(max(0, taxableMonthly − sssMonthly − philHealthMonthly − hdmfMonthly))
sss             = round(sssMonthly / periodsPerMonth)
philHealth      = round(philHealthMonthly / periodsPerMonth)
hdmf            = round(hdmfMonthly / periodsPerMonth)
tax             = round(taxMonthly / periodsPerMonth)
net             = max(0, grossMinor − attendanceDeductions − sss − philHealth − hdmf − tax − loans − other)
```

All amounts are integers in centavos. The calculator is pure and has no database access.

---

## 3. Flow B — Auth and session

### Prototype

```text
Login.vue
  POST http://localhost:3500/admins/auth/login
  → localStorage.setItem("adminToken", token)
  → router.push("/dashboard")
Router guard: token exists? allow : /login
```

Problems:

1. `localStorage` token is readable by any XSS; `cookie-parser` is installed but unused.
2. The guard checks **presence**, not validity. An expired or forged token passes, then every page fails with 403 and shows an empty screen.
3. No refresh flow, even though `REFRESH_TOKEN_SECRET` exists.
4. `verifyJWT` logs the raw secret on every request.
5. `/admins/auth/signup` is public; privilege escalation needs no exploit.
6. Login lives on `Employees`; there is no `users` collection, no `isActive`, no `mustChangePassword`, and no last-admin guard.

### Target

```text
POST /api/auth/login       { email, password }
  → 200 + httpOnly SameSite cookies (access 15m, refresh 7d, rotating)
  → body: { user: { id, role, employeeId, mustChangePassword } }

POST /api/auth/refresh     → rotates refresh token
POST /api/auth/logout      → increments tokenVersion, clears cookies
GET  /api/users/me         → validates session on app boot

Client:
  any 401 → clear session → /login?next=<current>
  any 403 → 403 page/toast; do not blank the page
  mustChangePassword → force /change-password before other routes
```

The first admin is created by `server/src/scripts/seed-admin.js`. No public signup.

---

## 4. Flow C — Users and employees

### Prototype

```text
AddEmployee.vue
  POST /admins/addemployee/   (works: Express is case-insensitive)
  success → router.push({ name: "Employees" })   ← route name does not exist
           → "No match for { name: 'Employees' }"; user stays on the form
```

Additional problems:

- The schema requires `contactPerson`/`contactPersonNum`, the controller does not, and the UI marks them optional → blank values produce a Mongoose 500.
- `workingDays` is accepted as `[]`; attendance later calls `.length` and `.some()`, which throws.
- `GET /admins/employees` returns the full Mongoose document, including the bcrypt hash.
- Emails are not lowercased/trimmed, so case variants create duplicate accounts and split history.
- Edit ignores `email` in the body, but the UI still submits it, implying it can change.
- Login credentials, role, salary, bank, and schedule are all in one document.

### Target

```text
Users (admin only)
  GET    /api/users
  POST   /api/users                 { email, role } → mustChangePassword; link employee via employees.userId
  PATCH  /api/users/:id/role        { role }  (guard last admin)
  PATCH  /api/users/:id/status      { isActive } (guard last admin)

Employees (admin only)
  GET    /api/employees
  POST   /api/employees             { userId, employeeNo, name, department, position, ... }
  GET    /api/employees/:id
  PATCH  /api/employees/:id
```

Rules:

- `users` and `employees` are separate; `employees.userId` links them.
- `passwordHash` and bank fields use `select:false`.
- `email` normalized with `trim().toLowerCase()`, unique index.
- `employeeNo` unique; `baseRate` is integer minor units.
- `workDays` cannot be empty; `hoursPerDay` is 1–24.
- Never accept `role` from an employee payload.
- Admin UI navigates with route constants, not string guesses.

---

## 5. Flow D — Payroll list → detail

### Prototype

```text
EmployeesList.vue
  router.push({ name: "middlepage", params:{ email }, query:{ name, rate, position } })
        │
        ▼
Middlepage.vue
  GET /admins/getlistofpayrolls/payrolls/:email
  openPayroll(p):
    month: encodeURIComponent(p.month)        ← BUG: router already encodes query values
        │
        ▼
PayrollView.vue
  GET /admins/getlistofpayrolls/payroll/:email/${route.query.month}
        │
        ▼
server receives "April%202026" (not "April 2026") → 404 "Payroll not found"
```

Also:

- The list is sorted by the month name string, so it is not chronological.
- Employee name/rate are passed through the URL query; a direct link without query shows `undefined`/`NaN`.
- `PayrollView` recomputes `totalLess`, `totalAdd`, `afterAdd`, `totalDeduct` in the browser, duplicating backend math.
- The API returns 404 for "no records", which the UI treats as an error instead of an empty state.
- There is no pay period, run, approval, lock, or payslip; only a per-employee monthly row.

### Target

```text
Admin:
  GET  /api/payroll/runs?periodId=&status=&page=
  POST /api/payroll/runs                 { periodId }
  GET  /api/payroll/runs/:runId          → run + totals + status
  POST /api/payroll/runs/:runId/calculate
  POST /api/payroll/runs/:runId/approve
  POST /api/payroll/runs/:runId/pay
  GET  /api/payroll/runs/:runId/payslips

Employee:
  GET  /api/payslips/me
  GET  /api/payslips/:id
  GET  /api/payslips/:id/pdf

Both:
  GET  /api/pay-periods
```

Rules:

- Use opaque `runId`/`payslipId` params, never display labels in URLs.
- Server computes and stores every total. The client renders; it does not recalculate.
- Empty list = `200 { data: [], meta: { total: 0 } }`.
- Approved/paid runs are immutable; corrections are adjustments in a later run.
- Payslips are snapshots: rate, hours, contributions, tax, earnings, deductions.

---

## 6. Flow E — Attendance and dashboard

Two prototype pages read `SystemDailyLog` but derive meaning differently:

| Value | Dashboard controller | Attendance controller | Result |
|---|---|---|---|
| status precedence | absent → OT → UT → late → present | absent → late → UT → OT | same employee labelled differently on two screens |
| daily rate | none | `basicPay / workingDays.length` | modal money disagrees with payroll |
| night diff | none | `employee.nightWorker` (not in schema) → always 0 | dead feature |
| absent | only logs with `absent: true` | only logs with `absent: true` | an employee with no log is never counted absent |
| donut total | present + late + absent + OT + UT | — | double counts late/OT/UT |

### Target rules

1. **One attendance source:** `attendance` collection, unique `(employeeId, dateKey)`.
2. **Approval status:** `pending`, `approved`, `rejected`. Payroll counts only `approved`.
3. **Presence** is derived from the record; absence = scheduled employee with no approved record, computed on read.
4. A record can carry multiple flags (`late`, `undertime`, `overtime`); the UI shows all of them.
5. The dashboard partition is `onTime`, `late`, `absent`, `noRecord`; OT/UT are separate counters, not slices.
6. No money is computed in the dashboard or attendance component. If a day-pay preview is needed, call the calculator via a read endpoint or show minutes only.

---

## 7. Flow F — API client and errors

### Prototype

- Nine files hardcode `http://localhost:3500`.
- Error handling is duplicated and divergent: some pages check `res.ok`, some check 401/403, some only `console.error`.
- 403 is treated as "session expired" in one place and ignored elsewhere.
- No 404 route, no root redirect.

### Target

```text
client/src/lib/apiClient.js
  baseURL = import.meta.env.VITE_API_BASE_URL      // .../api
  withCredentials: true
  response interceptor:
    success envelope → return data
    401 → refresh once → retry; if still 401 → session expired → /login?next=...
    403 → throw ForbiddenError (render 403 page)
    422 → return field errors to the form
    other → throw ApiError(code, message, details)
```

No component calls `fetch`/`axios` directly. No component owns a base URL.

---

## 8. Inconsistency matrix

| Concept | Prototype source 1 | Prototype source 2 | Prototype source 3 | Target decision |
|---|---|---|---|---|
| Frontend stack | Vue SFC | Vue Router | — | React + Vite + React Router |
| Login identity | `Employees.email` | `Admins.email` | — | `users` collection; `employees.userId` |
| Role values | `765` | `777` | `999` | `admin` / `user` constants |
| Daily rate | `dailywageCalcu.js` (365-day) | `payrollController.js:46` (`/22`) | `attendanceController.js:47` (`/workingDays.length`) | One calculator: `monthlyRate / (workDaysPerWeek×52/12)` |
| Attendance record | `EmployeeDailyLog[]` | `SystemDailyLog` | — | One `attendance` collection, unique employee-day |
| Attendance state | direct write | no approval | — | `pending → approved/rejected` |
| Overtime pay | inside `daywage` | `overtimePay` field | payroll `addPay.overtimePay` | One calculator field, computed once |
| Holiday pay | `daywage × multiplier` | `addPay.regularHolidayPay` | — | `dailyRate × (multiplier−1)` premium |
| Tax base | — | gross before contributions | — | gross − SSS − PhilHealth − HDMF |
| Money type | JS float | `round2` | mixed locales | Integer minor units + one formatter |
| Payroll record | `EmployeePayrollLog` | `month` display string | — | `payPeriods` + `payrollRuns` + `payslips` |
| Payroll state | none | none | — | `draft → calculated → approved → paid` |
| Employee identity | `email` string | `employeeId` ObjectId | — | `employeeId`; email only for login |
| Holidays | `system_data/holidays.js` | `Calendar.vue` hardcoded | `data/data.json` (unused) | `settings`/`holidays` collection, effective-dated |
| Status label | Dashboard precedence | Attendance precedence | — | One shared status derivation |
| Absence | stored `absent:true` | no record | schedule | scheduled − approved, computed on read |
| Session | `adminToken` localStorage | JWT 24h | no refresh | httpOnly cookies + refresh rotation |
| API base | hardcoded ×9 | CORS list | — | `VITE_API_BASE_URL` + one client |
| Error shape | `{message}` | varied status codes | HTML 404 | `success/error` envelope + stable codes |
| UI direction | dark navy + emoji | — | — | paper/teal/ink/vermilion + line icons |

---

## 9. Definition of done for the rebuild

A flow is done only when all are true:

- [ ] It is implemented in `client/` (React) and `server/` (ES modules), not in the prototype folders.
- [ ] It uses `/api` and the `success/data/meta` envelope.
- [ ] Authorization is enforced server-side, with route tests for 401/403/200 and cross-employee 404/403.
- [ ] Money is integer minor units and computed only by the payroll calculator.
- [ ] Attendance is a single collection with approval status.
- [ ] Payroll runs follow the lifecycle; approved payslips are immutable.
- [ ] Sensitive actions write an audit log.
- [ ] No response contains `passwordHash`, bank details, or tokens.
- [ ] Admin and employee navigation both work after refresh and direct-link paste.
- [ ] Expired session shows a login prompt, not a blank page.
- [ ] UI matches the Design Doc's visual tokens and passes keyboard/focus checks.
- [ ] Tests and build pass in CI.
