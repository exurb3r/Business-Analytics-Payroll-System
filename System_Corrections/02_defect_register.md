# 02 â€” Defect Register (prototype evidence)

Every item below was verified by reading the **prototype** source. Build status: `Admin_Frontend` production build passes (`vite build`, 1 789 modules, 888.92 kB JS chunk); all backend `.js` files pass `node --check`. **None of these defects are compile-time errors**, which is why they survived.

> **Rebuild note:** this register is evidence of what the new system must prevent. The authoritative target is `00_design_alignment.md` + `05_canonical_contracts.md`. Some first-draft corrections were superseded by the Design Doc (for example, numeric roles `765/777/999` become string roles `admin/user`, and `/api/v1` becomes `/api`). The "Old patch step" column preserves the original prototype-patch step IDs; those steps are archived. For the rebuild, use `00` section 5 and `05`; the matching disposition is described by defect class.

Severity: **P0** security/data loss/blocked flow Â· **P1** wrong money or dead-end flow Â· **P2** inconsistency/maintainability Â· **P3** polish.

---

## P0 â€” Stop-ship

| ID | Area | Location | Defect | Correction | Old patch step |
|---|---|---|---|---|---|
| P0-01 | Security | `routes/admin_routes/adminAuth.js:6` | `/admins/auth/signup` is public and creates an admin with `role: 765` (`authController.js:38-58`). Anyone can mint an admin account. | Remove the route or gate it behind a one-time bootstrap secret/CLI script. Never allow role selection from the request body. | B1.1 |
| P0-02 | Security | `server.js:16`, `routes/test.js` | `/test/addData` has no `verifyJWT`/`permit`, yet writes attendance and recalculates payroll. Anonymous payroll tampering. | Move to `/admins/attendance` behind auth+role, or delete and use the authenticated attendance endpoint. | B1.4 |
| P0-03 | Security | `middleware/verifyJWT.js:11-13` | Logs `ACCESS_TOKEN_SECRET`, the decoded JWT, and the error on every request. Secret leaks into console/log aggregation. | Delete the logs. Log only a request id and `err.name`. | B1.2 |
| P0-04 | Security | `middleware/verifyJWT.js:4-8` | Takes `split(' ')[1]` without validating the `Bearer` scheme; a raw token header yields `undefined` and a confusing 403. | Parse `/^Bearer\s+(.+)$/i`, return `401 {code:"UNAUTHENTICATED"}`. | B1.2 |
| P0-05 | Security | `controllers/admin_controllers/employeesController.js:5-6`; `addEmployeeController.js:57,111-114,126-132` | Employee APIs return the full Mongoose document, including the bcrypt `password` hash. | Use `.select('-password')` / DTO mapping. Never return the document directly. | B2.3 |
| P0-06 | Frontend flow | `Admin_Frontend/src/views/AddEmployee.vue:84` | Success does `router.push({ name: "Employees" })`; no route has that name (it is `"Employee List"`). Navigation fails after a successful create. | Use the real route name (`employees`) after normalizing route names. | F4.2 |
| P0-07 | Frontend flow | `Admin_Frontend/src/views/EditEmployee.vue:141` | Same non-existent `"Employees"` route after a successful update. | Same fix. | F4.2 |
| P0-08 | Frontend flow | `Admin_Frontend/src/router/index.js:29-46` | `/` mounts `AppLayout` with no child route and no redirect, so the root URL renders an empty admin shell. | `{ path: '/', redirect: '/dashboard' }`; add a catch-all 404. | F1.2 |
| P0-09 | Frontend/payroll | `Middlepage.vue:82` + `PayrollView.vue:35` | `encodeURIComponent(p.month)` is stored in a query value, which the router encodes again. The API receives `April%202026`, the DB holds `April 2026`, so payroll detail always 404s. | Never pre-encode router params/queries. Prefer `YYYY-MM` path keys. | F5.2 |
| P0-10 | Money | `math/dailywageCalcu.js:1-5`, `payrollController.js:46`, `attendanceController.js:45-48` | Three daily-rate formulas: 365-day reference, `/22`, and `/workingDays.length`. Same employee, same day, three amounts. | One shared engine; `monthlyWorkDays = workingDaysPerWeek*52/12`. | B4 |
| P0-11 | Money | `addDataController.js:104-118,154-160`; `payrollController.js:66-97` | Overtime is embedded in `daywage` and added again via `addPay.overtimePay`. Holiday `daywage` (already Ã—2/Ã—1.3 and including OT) is added on top of the full monthly `basicPay`. | Day pay and period pay computed once by one engine; holiday is a premium, not a second day wage. | B4 |
| P0-12 | Data integrity | `addDataController.js:163-191` | Two independent writes (`EmployeeDailyLog` array + `SystemDailyLog`) with no transaction. A failure between them makes payroll and dashboards disagree permanently. | Single `AttendanceLog` collection + transaction/outbox. | B5 |
| P0-13 | Payroll | `payrollController.js:97` | `grossPay = basicPay âˆ’ deductions + additions` uses the full monthly salary regardless of days worked or month-to-date logs. A new hire mid-month is paid a full month. | `grossPay = Î£ earned day pay`; absences contribute 0 rather than being deducted from a full salary. | B4 |
| P0-14 | Tax | `payrollController.js:107-110`; `governmentCalculations.js:17-33` | Withholding tax is computed on gross pay **before** mandatory contributions; PhilHealth has no floor/ceiling; HDMF is a hard-coded 200. | Taxable = gross âˆ’ SSS âˆ’ PhilHealth âˆ’ HDMF; clamp PhilHealth and HDMF per law/table. | B4 |
| P0-15 | Security | `Backend_and_Database/.env:2-3` | `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` are identical, and the refresh secret is never used. | Generate two independent 64-byte secrets; rotate; never commit; provide `.env.example`. | B1.3 |
| P0-16 | Session | all `fetch()` calls (9 files) | No global handling of 401/403. An expired 24 h token leaves every page blank with a console error. | Central API client + auth store; 401 â†’ login with `next`. | F0/F1 |

---

## P1 â€” Wrong result or broken core UX

| ID | Area | Location | Defect | Correction | Old patch step |
|---|---|---|---|---|---|
| P1-01 | Validation | `addEmployeeController.js:26` vs `models/admin_models/Employee.js:43-50` | Controller does not require `contactPerson`/`contactPersonNum`, but the schema does. Blank optional fields cause a Mongoose 500. | Align required lists; either require both or make both optional. | B2.1 |
| P1-02 | Validation | `addEmployeeController.js:26,105-107`; `addDataController.js:85-87,96-99` | `workingDays` may be empty; addData assumes `.length` and `.some()`, so attendance crashes for that employee. | Require â‰¥ 1 valid day; guard `Array.isArray` at the engine boundary. | B2.1/B4 |
| P1-03 | Time | `attendanceController.js:10-23` | `filter=today` mixes `new Date(YYYY-MM-DD)` (UTC midnight) with `new Date(date + 'T23:59:59')` (local time). Early-morning logs are excluded; custom dates are off by the UTC offset. | Store `dateKey: 'YYYY-MM-DD'` and query that string; never mix local and UTC parsing. | B3.1/B6.1 |
| P1-04 | Dashboard | `dashboardController.js:45-59` | "Total Absent Today" only counts logs explicitly stored as absent. Employees scheduled today with **no log** are never absent. | Compute expected âˆ’ present from the employee schedule. | B6.2 |
| P1-05 | Dashboard | `DashboardCharts.vue:43-49`, `dashboardController.js:53-58` | Donut series = present + late + absent + overtime + undertime. `present` already includes late/OT/UT, so the total exceeds headcount. | Partition slices; show OT/UT as separate counters. | B6.2/F6.2 |
| P1-06 | Status | `Dashboard.vue:195-200` vs `Attendance.vue:53-60` | Precedence differs (Dashboard: absentâ†’OTâ†’UTâ†’late; Attendance: absentâ†’lateâ†’UTâ†’OT). A late+OT employee gets two different labels. | One `deriveStatus()` helper returning all flags; render badges list. | B6.3/F6.3 |
| P1-07 | Night diff | `attendanceController.js:58-60` | Uses `employee.nightWorker`, which is not in `Employee.js`. Always `undefined`; the fallback pays a fixed 8 h Ã— 10 %. | Add `nightShift` config or compute overlap with 22:00â€“06:00 from actual times. | B4 |
| P1-08 | Payroll sort | `getListofPayrolls.js:10` | `.sort({ month: -1 })` sorts the display string, so `April 2026` > `January 2026` alphabetically. History is not chronological. | Store/sort `periodKey: 'YYYY-MM'` (or a real `periodStart` Date). | B3.2 |
| P1-09 | Payroll identity | `Middlepage.vue:12-17`, `EmployeesList.vue:102-112` | Name/rate/position are carried in the URL query and trusted by the payroll pages. Direct links produce `undefined`/`NaN`. | Fetch employee by `:id`; do not trust display values in URLs. | F5.1 |
| P1-10 | Search | `EmployeesList.vue:48-57` | `e.email.toLowerCase()` / `e.position.toLowerCase()` throw when a field is missing, breaking the whole search. | Optional chaining + `String(...)` normalization. | F3 |
| P1-11 | Empty state | `getListofPayrolls.js:12-16` | No records returns `404`, which the UI shows as an error. | Return `200 []`; reserve 404 for an unknown employee. | B6.4 |
| P1-12 | Payroll UI | `PayrollView.vue:63-93` | The page re-derives `totalLess`, `totalAdd`, `afterAdd`, `totalDeduct` in the browser, duplicating backend math. | Render server-computed `grossPay`, `netPay`, and line items only. | F5.3 |
| P1-13 | Absence logic | `addDataController.js:38` | `absent = (!timeIn && !timeOut)`. A record with `timeIn` but no `timeOut` is treated as present with 0 undertime â€” a full day is paid. | Treat missing required punches per policy (absent / incomplete â†’ no pay) and validate. | B5.1 |
| P1-14 | Break logic | `addDataController.js:60-64` | Adds break overrun to undertime even when the employee stayed late, double-deducting against overtime. Uses only `breakEnd` vs scheduled end. | Compute net worked minutes once; derive late/UT/OT from the same timeline. | B4 |
| P1-15 | Overnight | `addDataController.js:28-36` | Scheduled/actual times are all forced onto the same calendar date. Night shifts crossing midnight produce negative/absurd minutes. | Minute-based engine with `+1440` rollover and explicit shift window. | B4 |
| P1-16 | N+1 | `attendanceController.js:27-29` | `Employee.findById` inside `Promise.all(logs.map(...))` â†’ one query per log. | `populate` or `$lookup` aggregation. | B6.1 |
| P1-17 | Duplicate | `EmployeeDailyLog.js:47-53`; `addDataController.js:121-138` | One document per employee with an ever-growing array; duplicate check is an in-memory scan, racy under concurrent requests; no unique index. | One document per employee-day + unique `(employeeId, dateKey)`. | B3.1 |
| P1-18 | Duplicate | `EmployeePayrollLog.js:64-89`; `payrollController.js:127-154` | No unique index on `(employeeId, month)`; concurrent attendance posts can create two payroll rows. | Unique compound index + atomic upsert. | B3.2 |
| P1-19 | Notifications | `models/admin_models/Notifications.js`; `utils/useNotifications.js` | A `Notifications` model exists but has no routes; the UI is a hard-coded in-memory list that resets on reload. | Add notification endpoints or remove the model and label the page as demo. | B7/F8 |
| P1-20 | Reports | `Reports.vue:19-40,130-143` | Entire page is hardcoded (87 logins, fixed month "April 2026") and looks live. | Wire to analytics endpoint or add a visible "Demo data" banner. | F8 |
| P1-21 | Settings | `Settings.vue:39-74` | "Save" is a `setTimeout`; "Change password" never calls the backend; backup/export buttons do nothing. | Implement endpoints or disable and label as not available. | F8 |
| P1-22 | Calendar | `Calendar.vue:103-126`, `system_data/holidays.js`, `src/data/data.json` | Three copies of the holiday calendar with different type labels. Editing one does not affect the others. | One backend calendar source, exposed via `GET /api/calendar/holidays`. | B7/F8 |
| P1-23 | Test data | `TestData.vue`, `SideBar.vue:72-75` | A "Test Data" page that writes real payroll is exposed to admins as a normal menu item. | Rename to "Manual Attendance Entry", require auth, add confirmation, or hide behind a dev flag. | F7 |
| P1-24 | Seeder | `seeder.js:95,100-105` | Uses a random `ObjectId` for `employeeId` and fake computed values; can seed orphan payroll rows. | Resolve a real employee by email; compute via the payroll engine; refuse if absent. | B8 |
| P1-25 | Auth dead code | `src/utils/auth.js:1` | Imports `../stores/auth`, which does not exist. `login/signup/logout` are unused duplicates of the real login flow. | Delete the file, or add the store and make it the only auth path. | F1.1 |
| P1-26 | Validation | `models/admin_models/Employee.js:26-30`; controllers | Emails are not normalized; case variants can create duplicate accounts and split payroll history. | `lowercase: true, trim: true`, unique index, normalize before save/query. | B2.2 |
| P1-27 | Validation | `addDataController.js:10`; `TestData.vue:178-186` | Positional array body `[email,date,...]`; adding/removing a field silently shifts meaning. | JSON object body with named fields + schema validation. | B5.1 |

---

## P2 â€” Inconsistency / maintainability

| ID | Area | Location | Defect | Correction | Old patch step |
|---|---|---|---|---|---|
| P2-01 | Config | 9 frontend files | Hardcoded `http://localhost:3500`; cannot deploy or use a LAN backend. | `VITE_API_BASE_URL` + one API client. | F0 |
| P2-02 | Config | `config/corsOptions.js:2-7` | Hardcoded localhost/IP origins; no environment override. | `CORS_ORIGINS` env, split by comma; fail closed in production. | B1.5 |
| P2-03 | Server | `server.js:19-24` | Listens only inside `mongoose.connection.once('open')`; no DB retry, no `/health`, no graceful shutdown, no 404/error middleware. | Bootstrap function: connect with retry, mount health, error handlers, SIGTERM close. | B10 |
| P2-04 | Errors | all controllers | Each handler returns ad-hoc `{message}` with varied status codes; Mongoose internals can leak. | `AppError` + central `errorHandler`; stable `{code,message,details}`. | B2.4 |
| P2-05 | Auth | `middleware/role.js:1`; models | Numeric magic roles (`765/777/999`) with no enum. | Shared `ROLES` constants + schema `enum`, derived server-side. | B1.6 |
| P2-06 | Auth | `employee.js`; `employee_controllers/authController.js` | Employee login exists, but no employee-protected routes and no role middleware are applied. | Add `verifyJWT` + `permit(ROLES.EMPLOYEE)` to employee routes. | B1.6 |
| P2-07 | Auth | `routes/*` | No rate limiting, lockout, or `helmet`. | Add `express-rate-limit` on auth, `helmet`, body size limits. | B1.7 |
| P2-08 | Auth | `authController.js:16-20` | Admin token `expiresIn: 60*60*24` (24 h) with no refresh; employee token 1 h with no refresh. Inconsistent. | One policy: access 15 m, refresh 7 d rotating. | B1.3 |
| P2-09 | Logging | `middleware/logEvents.js:8,22` | Date format uses `HH::mm:ss`; module is never imported; `date-fns` is a dependency only for this. | Use `pino`/`morgan`; remove or fix and wire. | B10 |
| P2-10 | Model | `EmployeePayrollLog.js:37-49` | `startingDate`/`endingDate` are required in a sub-schema that is never used; misnamed `employeeDailyLogSubschema`. | Remove dead sub-schema or use it for period boundaries. | B3.2 |
| P2-11 | Model | `Employee.js` | `workingDays` lacks `required`/validator; no `active`/`status` flag; no `scheduledHours`. | Add validators, `active`, `hoursPerDay`, `nightShift`. | B3.3 |
| P2-12 | Aggregate | `EmployeeDailyLog` array | Unbounded array growth; Mongo document size limit and write contention. | Per-day documents. | B3.1 |
| P2-13 | Frontend | `src/style.css:1-4` | Tailwind v4 `@import "tailwindcss"` mixed with v3 `@tailwind base/components/utilities`. | Keep one Tailwind major; remove v3 directives. | F9.1 |
| P2-14 | Frontend | `Login.vue:1`, `SideBar.vue:1`, `Reports.vue:1`, `Settings.vue:1` | `lang="ts"` with no TypeScript dependency/config and no types. Builds today only because the TS is stripped. | Either add `typescript` + `vue-tsc`, or use `lang="js"` consistently. | F9.2 |
| P2-15 | Frontend | `src/components/TopBar.vue:1` | File begins with a Markdown fence ` ```vue `. The SFC parser ignores it, but it is invalid source and breaks some tooling/linters. | Delete the fence. | F9.2 |
| P2-16 | Frontend | `src/components/SignUp.vue:1,151` | Starts with `<<template>`, is not routed, and posts to `/userRegister/addUser`, which does not exist. | Delete or rebuild against `/api/auth/*`. | F9.3 |
| P2-17 | Dead files | `StatCard.vue` (0 B), `system_data/withHoldingTax.js` (0 B), `routes/system.js` (0 B), `src/data/data.json` (unused), `utils/auth.js` (broken import) | Empty or dead modules confuse navigation and review. | Delete or implement; add to cleanup checklist. | F9.3 |
| P2-18 | Perf | `package.json` | Both `chart.js`/`vue-chartjs` and `apexcharts`/`vue3-apexcharts` plus `recharts` are installed; only ApexCharts is used. 889 kB chunk, >500 kB warning. | Remove unused chart libs; lazy-load routes and charts. | F9.4 |
| P2-19 | Consistency | `Dashboard.vue` and `DashboardCharts.vue` | Both fetch `/admins/dashboard` independently on mount â†’ duplicate requests and possible inconsistent renders. | Fetch once in the parent, pass props, or use a store/cache. | F6.1 |
| P2-20 | UX | `Dashboard.vue:18` | Clickable stat cards are `<div @click>` with no keyboard role/Enter/Space handling; modals lack Escape/focus trap. | Use `<button>`, add `keydown.esc`, focus trap. | F9.5 |
| P2-21 | UX | `EmployeesList.vue` | No pagination; loads every employee and every field. | Server-side pagination/search. | F3 |
| P2-22 | Build | `main.js:5` | Registers all views eagerly; no route-level code splitting. | `component: () => import(...)`. | F1.2 |
| P2-23 | Tests | repo root | No tests; backend `test/` folder is empty; `package.json` test script exits 1. | Add unit tests for the payroll engine and integration tests for flows. | 06 |
| P2-24 | Docs | `Admin_Frontend/README.md` | Still the default Vue template README; no setup/env/run instructions. | Replace with project README. | 06 |
| P2-25 | Design | `mern-project-architecture-and-design.md:163-263` vs actual UI | The documented design direction is warm retro paper/teal/vermilion; the implementation is a dark navy dashboard with emoji. | Either update the design doc or apply the tokens; do not leave both as "the design". | 06 |

---

## P3 â€” Cleanup / polish

| ID | Area | Location | Defect | Correction |
|---|---|---|---|---|
| P3-01 | A11y | modals (`Dashboard`, `Attendance`, `TestData`, `Calendar`) | No `role="dialog"`, `aria-modal`, Escape handling, or restore focus. | Add a shared `Modal.vue`. |
| P3-02 | A11y | emoji icons throughout | Emoji render differently per OS and are not announced consistently. | Use `lucide-vue-next` (already installed) consistently. |
| P3-03 | UX | `index.html:6` | Title is just `Admin`; no favicon/branding. | Set title/description/favicon. |
| P3-04 | UX | `PayrollView.vue` | No "back" link or employee context if opened cold. | Breadcrumb + employee fetch. |
| P3-05 | Money | multiple `formatMoney` implementations | Different locale/decimals (`en-PH` vs `undefined`; 0 vs 2 decimals). | One `formatCurrency()` util. |
| P3-06 | Money | engine arithmetic | Intermediate values unrounded; floating-point drift in stored amounts. | Round once at persistence/display (`round2`). |
| P3-07 | Dates | `PayrollView.vue:35` | Month label comes from the URL, not the record. | Use `periodKey` + computed label. |
| P3-08 | Code | `math/dailywageCalcu.js:7-27` | `multiplierOverride !== undefined` makes the string lookup dead code; callers always pass a multiplier. | Remove dead branch or remove the override. |
| P3-09 | Code | `holidays` booleans | `regularPay` is true on every normal day; `holidayPay` is a coarse bool. | Store `dayType` enum + `dayMultiplier`. |
| P3-10 | Data | `system_data/holidays.js` only 2026â€“2027 | Payroll after 2027 silently treats holidays as regular days. | Config collection + annual import. |
| P3-11 | Ops | `.env` `DATABASE_URI` points to localhost | No Atlas/production URI strategy; no startup validation. | Env schema validation at boot. |
| P3-12 | Ops | no `Dockerfile`/CI | Manual local run only. | Add CI (install, build, `node --check`, tests) + Dockerfile. |

---

## Evidence log

| Check | Command | Result |
|---|---|---|
| Frontend build | `npm run build` (Admin_Frontend) | âœ… 1 789 modules; 888.92 kB JS; >500 kB warning |
| Backend syntax | `node --check` on all non-`node_modules` `.js` | âœ… no syntax errors |
| Root route | read `src/router/index.js:29-46` | âŒ no redirect, no 404 |
| Route names referenced | `AddEmployee.vue:84`, `EditEmployee.vue:141` | âŒ `"Employees"` not defined |
| Public signup | `routes/admin_routes/adminAuth.js:6` | âŒ mounted before `verifyJWT` |
| Public test write | `server.js:16` | âŒ mounted without auth |
| Password exposure | `employeesController.js:5-6` | âŒ `Employee.find()` serialized |
| Secret logging | `verifyJWT.js:11` | âŒ prints `ACCESS_TOKEN_SECRET` |

> Runtime flows were not executed because the backend requires a local MongoDB instance. The guide's test plan (`06`) includes the commands to prove each fix once the DB is available.

