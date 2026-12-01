# 01 — Flow Audit: Current vs Corrected

This document describes how the prototype actually behaves today, then defines the flow every fix must converge on. Use it as the acceptance definition for `03` and `04`.

---

## 1. System map (as built)

```
Admin_Frontend (Vue 3 + Vite)                 Backend_and_Database (Express 5 + Mongoose)
─────────────────────────────                 ────────────────────────────────────────────
src/views/Login.vue          ── POST ───────► /admins/auth/login
src/views/Dashboard.vue      ── GET  ───────► /admins/dashboard
                             ── GET  ───────► /admins/dashboard/today-logs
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

### Collections in play

| Collection | Written by | Read by |
|---|---|---|
| `Employees` | `addEmployee` | list, edit, attendance, payroll |
| `Admins` | `auth/signup` (public) | admin login |
| `EmployeeDailyLog` (one doc/employee, embedded array) | `addData` | payroll calculation |
| `SystemDailyLog` (one doc/employee/day) | `addData` | dashboard, attendance |
| `EmployeePayrollLog` (one doc/employee/month) | payroll recalculation | payroll list/detail |
| `Notifications` | nothing | nothing |

**Immediate inconsistency:** attendance data is duplicated into two collections with different shapes and no shared key constraint. Payroll reads one, every dashboard reads the other.

---

## 2. Flow A — Attendance → payroll (current, broken)

```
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

### Why this flow cannot be made consistent by patching one line

- Formula A (`/workingDays.length`), Formula B (`/22`), and the math module (`/ ((365 − (7−n)×52)/12)`) disagree. The attendance modal shows a different daily pay than the payroll record for the same day.
- `daywage` already contains the holiday multiplier and overtime. Payroll then adds `regularHolidayPay += log.daywage` **and** starts from the full monthly `basicPay`, so a holiday is paid roughly twice.
- Overtime is included in `daywage` and added again through `addPay.overtimePay`.
- `basicPay` is a monthly figure, but it is used as the gross base for any month, even if only two days have logs. Absences before the first log are invisible.
- Two writes (`EmployeeDailyLog`, `SystemDailyLog`) can diverge permanently if the process fails between them.
- The payroll upsert is not idempotent under concurrency (no unique index on employee + month).

### Corrected flow (target)

```
Attendance capture (admin manual entry or employee clock)
  POST /api/v1/attendance   { employeeId, date, timeIn, timeOut, breakStart, breakEnd, isAbsent }
        │  auth: admin OR the employee themself
        ▼
validate (date => dateKey, HH:mm, employee exists, schedule exists)
        │
        ▼
PayrollEngine.computeDay(employee, dayInput, holidayCalendar)   ← ONE formula
  returns { basePay, lateMin, undertimeMin, overtimeMin, nightDiffMin,
            holidayPremium, overtimePay, nightDiffPay, grossDayPay }
        │
        ▼
MongoDB transaction
  upsert AttendanceLog  { employeeId, dateKey }        unique(employeeId, dateKey)
  upsert PayrollPeriod  { employeeId, periodKey }      unique(employeeId, periodKey)
      recomputed from ALL AttendanceLog rows for that period via the same engine
  commit
        │
        ▼
All read models use the same two collections:
  dashboard / attendance  →  AttendanceLog
  payroll list / detail   →  PayrollPeriod
```

### One formula, stated once

```
monthlyWorkDays = workingDaysPerWeek × 52 / 12          (≈ 4.333 weeks/month)
dailyRate       = monthlyBasicPay / monthlyWorkDays
hourlyRate      = dailyRate / scheduledHoursPerDay
perMinute       = hourlyRate / 60

dayMultiplier   = regular 1.00 | rest day 1.30 | special working 1.00
                | special non-working 1.30 | regular holiday 2.00

basePay         = dailyRate × dayMultiplier
overtimePay     = overtimeMinutes × perMinute × 1.25
nightDiffPay    = nightDiffMinutes × perMinute × 0.10
lateDeduct      = lateMinutes × perMinute
undertimeDeduct = undertimeMinutes × perMinute

grossDayPay     = basePay + overtimePay + nightDiffPay − lateDeduct − undertimeDeduct
periodGross     = Σ grossDayPay (all days with attendance)
periodNet       = periodGross − (SSS + PhilHealth + HDMF + withholdingTax)
taxableIncome   = max(0, periodGross − SSS − PhilHealth − HDMF)   ← tax computed LAST
```

The full implementation is in `07_reference_fixes/backend/src/payroll/payroll.engine.js`.

---

## 3. Flow B — Admin login and session (current, broken)

```
Login.vue
  POST http://localhost:3500/admins/auth/login
  → localStorage.setItem("adminToken", token)
  → router.push("/dashboard")
Router guard: token exists? allow : /login
```

Problems:

1. `localStorage` token is readable by any XSS; the backend already installs `cookie-parser` but never uses httpOnly cookies.
2. The guard checks **presence**, not validity. An expired or forged token passes the guard and every page then fails with 403 and shows an empty screen.
3. No refresh flow, even though `REFRESH_TOKEN_SECRET` exists.
4. `verifyJWT` logs the raw secret on every request.
5. `/admins/auth/signup` is public, so privilege escalation needs no exploit — just a POST.

### Corrected flow

```
POST /api/v1/auth/login  { email, password }
  → 200 + httpOnly, SameSite=Lax, Secure cookie (access 15m / refresh 7d rotation)
  → frontend stores only the non-sensitive user profile in memory/localStorage

GET /api/v1/auth/me      → validates session on app boot
POST /api/v1/auth/refresh → rotates refresh token
POST /api/v1/auth/logout → clears cookies

API client:
  any 401 → clear session → route to /login?next=<current>
  any 403 → toast "Not allowed", do not blank the page
```

If cookies are out of scope for the prototype, the minimum acceptable interim is: short-lived token, `<meta>` no XSS surface, one shared `apiClient`, and a global 401 interceptor. Document the choice.

---

## 4. Flow C — Employee CRUD (current, broken)

```
AddEmployee.vue
  POST /admins/addemployee/   (works: Express is case-insensitive)
  success → router.push({ name: "Employees" })   ← route name does not exist
           → "No match for { name: 'Employees' }"; user stays on the form
```

Additional problems:

- The backend requires `contactPerson` and `contactPersonNum` in the Mongoose schema, but the controller's `required` check omits them and the UI marks them optional → blank values produce a 500 validation error.
- `workingDays` is accepted as `[]`; `addData` later calls `employee.workingDays.length` and `employee.workingDays.some(...)`, which throws.
- `GET /admins/employees` and `GET /admins/updateEmployee/:email` return the full Mongoose document, including the bcrypt hash.
- Emails are not lowercased/trimmed, so `Juan@x.com` and `juan@x.com` can both exist.
- Edit ignores `email` in the body (good) but the UI still submits it, implying it can change.

### Corrected flow

```
POST  /api/v1/employees        → 201 { id, firstname, ... }   (never password)
GET   /api/v1/employees        → 200 [ ... ]  (projection excludes password)
GET   /api/v1/employees/:id    → 200 { ... }
PATCH /api/v1/employees/:id    → 200 { ... }
```
- Controller validates with a schema (`contactPerson` optional in both schema and validation, or required in both).
- `workingDays` must contain ≥ 1 valid day.
- `basicPay > 0`, `timeIn < timeOut`, `breakStart < breakEnd`.
- `email` normalized with `trim().toLowerCase()`, unique index.
- Frontend redirects to `{ name: "employees" }` (the actual route name).

---

## 5. Flow D — Payroll list → detail (current, broken)

```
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

- The list is sorted by the **month name string** (`"April 2026"` < `"January 2026"` alphabetically), so it is not chronological.
- Employee name/rate are passed through the URL query. A refresh still works only because the query survives, but a direct link without query shows `undefined`/`NaN`.
- `PayrollView` recomputes `totalLess`, `totalAdd`, `afterAdd`, `totalDeduct` in the browser, duplicating backend math (another place to drift).
- The API returns 404 for "no records", which the UI treats as an error instead of an empty state.

### Corrected flow

```
GET /api/v1/employees/:id/payrolls                 → 200 [ { periodKey, grossPay, netPay, ... } ]
GET /api/v1/employees/:id/payrolls/:periodKey      → 200 { ... }
```
- `periodKey` is `YYYY-MM` (sortable) and the display label is derived on the client.
- Employee identity comes from `:id`, not from query params. The page fetches the employee name itself.
- The detail page displays server-computed totals; it does not recompute them.
- Empty list = `200 []`.

---

## 6. Flow E — Dashboard / attendance (current, inconsistent)

Two pages read `SystemDailyLog`, but derive meaning differently:

| Value | Dashboard controller | Attendance controller | Result |
|---|---|---|---|
| status precedence | absent → OT → UT → late → present | Absent → Late → UT → OT | same employee labelled differently on two screens |
| daily rate | none | `basicPay / workingDays.length` | modal money disagrees with payroll |
| night diff | none | `employee.nightWorker` (not in schema) → always 0 | dead feature |
| absent | only logs with `absent: true` | only logs with `absent: true` | an employee with no log is never counted absent |
| donut total | present + late + absent + OT + UT | — | double counts late/OT/UT (present already includes them) |

### Corrected rules (apply everywhere)

1. **Presence** is a single boolean: `absent !== true`.
2. A record can carry **multiple flags** (`late`, `undertime`, `overtime`); the UI shows all of them, never just the first.
3. **Expected absentees** = active employees whose schedule includes today AND who have no `AttendanceLog` for today. Do not infer absence only from stored `absent: true` rows.
4. The donut is a partition: `Present on time`, `Late`, `Absent`, `No record`. Overtime/undertime are separate counters, not slices.
5. All money rendered in attendance is the engine's `grossDayPay`, not a locally recomputed value.

---

## 7. Flow F — API base URL and errors (current, inconsistent)

- Nine files hardcode `http://localhost:3500`.
- Error handling is duplicated and divergent: some pages check `res.ok`, some check 401/403, some just `console.error`.
- 403 is treated as "session expired" in one place and ignored elsewhere.
- No 404 route, no root redirect.

### Corrected flow

```
src/api/client.js
  baseURL = import.meta.env.VITE_API_BASE_URL
  request(path, { method, body, auth })
    → attaches auth
    → parses JSON envelope
    → 401: authStore.logout(); router.push('/login?next=...')
    → other: throw ApiError(code, message, details)

src/stores/auth.js
  state: user, accessToken (or cookie session)
  actions: login, logout, restore
```

---

## 8. Inconsistency matrix (what disagrees with what)

| Concept | Source 1 | Source 2 | Source 3 | Canonical decision |
|---|---|---|---|---|
| Daily rate | `math/dailywageCalcu.js` (365-day) | `payrollController.js:46` (`/22`) | `attendanceController.js:47` (`/workingDays.length`) | `basicPay / (workingDaysPerWeek×52/12)` |
| Attendance record | `EmployeeDailyLog[]` | `SystemDailyLog` | — | one `AttendanceLog` per employee-day |
| Overtime pay | inside `daywage` | `overtimePay` field | payroll `addPay.overtimePay` | one field, computed once |
| Holiday pay | `daywage × multiplier` | `addPay.regularHolidayPay` | — | `dailyRate × (multiplier−1)` premium |
| Tax base | — | gross before contributions | — | gross − SSS − PhilHealth − HDMF |
| Month key | `"April 2026"` display string | URL param | sort key | `YYYY-MM` key + separate label |
| Employee identity | `email` string | `employeeId` ObjectId | — | `employeeId`; email only for login |
| Holidays | `system_data/holidays.js` | `Calendar.vue` hardcoded | `data/data.json` (unused) | backend calendar endpoint, one file |
| Status label | Dashboard precedence | Attendance precedence | — | combined flags, one helper |
| Absence | stored `absent:true` | no record | schedule | expected vs recorded, computed on read |
| Session | `adminToken` localStorage | JWT expiry 24h | no refresh | cookie or short token + refresh |
| API base | hardcoded ×9 | CORS list | — | `VITE_API_BASE_URL` |

---

## 9. Definition of done for the flow correction

A flow is corrected only when all of these are true:

- [ ] One payroll formula exists in one module and is imported by both attendance and payroll code.
- [ ] `AttendanceLog` is the only source of attendance; `SystemDailyLog` and the embedded array are removed or migrated.
- [ ] Creating an attendance record is atomic with payroll recalculation.
- [ ] The same employee-day shows the same `grossDayPay` on Dashboard, Attendance, and Payroll.
- [ ] `/` redirects to `/dashboard`; unknown URLs render a 404 page.
- [ ] Add Employee → success → Employees list works without a console warning.
- [ ] Payroll list → detail works after refresh and after copying the URL.
- [ ] No API response contains `password`.
- [ ] Anonymous requests cannot write attendance or payroll.
- [ ] Expired session redirects to login instead of rendering empty data.
