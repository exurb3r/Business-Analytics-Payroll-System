# 08 — Employee UI (Phase P7)

**Goal:** the employee half of the product: own dashboard, own attendance, own payslips, and a
profile they can partially edit. No admin capability is reachable.

**Prerequisites:** phase 07 gate passed.

**Exit demo:** an employee logs in, sees their latest net pay, submits a day, sees it pending,
views an approved payslip, downloads the PDF, edits their phone/address, and cannot reach any
admin route by URL.

**Contract anchors:** `05` §3, §9.4, §9.7, §9.10, §11, §12 · Design Doc permission matrix ·
`06` P7 · `README` CR-2.

---

## Tasks

- [x] **PS-701 — Employee dashboard endpoint and page**
  Build: the personal landing page.
  Files: `server/src/modules/dashboard/dashboard.service.js`, `dashboard.controller.js`,
  `dashboard.routes.js`, `dashboard.dto.js`; mount `/api/dashboard`.
  `client/src/features/dashboard/api/dashboard.api.js`,
  `hooks/useEmployeeDashboard.js`, `pages/EmployeeDashboardPage.jsx`,
  `client/src/app/router.jsx` (role-based dashboard).
  Rules: `GET /api/dashboard/me` (Auth, linked employee required) returns:
  `latestPayslip` (`id`, period label, netMinor, runStatus) or null;
  `attendanceThisMonth` (`presentDays`, `lateDays`, `overtimeMinutes`, `pendingCount`);
  `nextPayDate` (from the next open period) or null.
  All counts come from a server aggregation over `dateKey`; no client date math.
  The page shows the latest net with `CurrencyText`, the attendance summary, pending items, and
  an empty state when there is no payslip yet. One primary action: “View payslips” (or
  “Submit attendance” when nothing is pending).
  `/dashboard` renders the employee view for `user` and redirects an admin to
  `/admin/dashboard`.
  Verify: integration test for the aggregation scoped to the actor; cross-employee data never
  appears; page renders null-safe; direct link works.

- [x] **PS-702 — My attendance**
  Build: submit and correct pending days.
  Files: `client/src/features/attendance/api/attendance.api.js` (extend),
  `hooks/useMyAttendance.js`, `components/MyAttendanceTable.jsx`,
  `components/AttendanceSubmitForm.jsx`, `pages/MyAttendancePage.jsx`.
  Rules: default range = current month; list from `GET /attendance/me`; badges from
  `utils/status.js`. Submit form: date, time in/out, break minutes, absent toggle, note. The
  employee never sees approve/reject controls or `dayType`. Editing is allowed only while
  `pending`; otherwise the row is read-only. On `PAYROLL_LOCKED`/`PERIOD_CLOSED`, disable the
  form and explain. Resubmitting the same date updates the pending row — reflect that in the UI
  (“Update entry”) instead of creating a second row. Times are `HH:mm` strings; never construct
  `Date` objects from them.
  Verify: submit → pending row appears; resubmit same date updates; approved row has no edit;
  future date is blocked with the server message; cross-employee access is impossible by design
  (no id input).

- [x] **PS-703 — My payslips and payslip detail**
  Build: the employee’s pay history.
  Files: `client/src/features/payslips/hooks/useMyPayslips.js`,
  `components/PayslipCard.jsx`, `PayslipBreakdown.jsx`,
  `pages/MyPayslipsPage.jsx`, `pages/PayslipDetailsPage.jsx` (shared with admin),
  `index.js`.
  Rules: list from `/payslips/me`, newest first, pagination, period + net + status. Detail from
  `/payslips/:id`; render earnings and deductions line by line, gross, total deductions, net,
  and warnings. Use `CurrencyText` everywhere and `tabular-nums`. Style like a printed slip:
  paper surface, thin rules, net as the single emphasized figure. Actions: download PDF from
  `/payslips/:id/pdf` (open/download, not client-generated) and Print (`window.print()`).
  Cross-employee id → server 404 → render “Payslip not found”, not a blank page.
  Verify: list → detail → PDF works; a direct link to another employee's payslip renders 404;
  print preview hides chrome (final print CSS in phase 10); warnings are visible.

- [x] **PS-704 — Profile**
  Build: own contact details, read-only employment data.
  Files: `client/src/features/profile/api/profile.api.js`,
  `hooks/useMyProfile.js`, `pages/ProfilePage.jsx`,
  `components/ContactForm.jsx`.
  Rules: load `GET /api/employees/me`; show name, employee no, department, position,
  employment type, date hired, pay type, rate (read-only), status. Edit only `contact.phone`
  and `contact.address` via `PATCH /api/employees/me`. No salary, bank, schedule, or status
  fields. Explain that salary/bank changes go through HR. Use inline field errors and a success
  toast only after the server confirms.
  Verify: contact save persists after refresh; attempts to submit protected fields are rejected
  by the client and the strict server schema; an unlinked account gets a clear 404 state.

- [x] **PS-705 — Employee ownership and mobile verification**
  Build: the P7 proof.
  Files: `client/tests/employee/*.test.jsx`,
  `server/tests/integration/dashboard.employee.test.js`.
  Rules: assert no admin nav items; `/admin/payroll` renders 403; dashboard/attendance/payslips
  are scoped to the actor; `mustChangePassword` blocks the dashboard until changed; mobile
  checks at 375 px: drawer navigation, attendance form usable, payslip table scrolls or stacks,
  no horizontal body scroll.
  Verify: `pnpm --filter client test -- employee` green; `pnpm --filter server test --
  dashboard` green; manual mobile pass recorded in the run log.

---

## P7 implementation notes

- Reused the generic `useResource` hook; the per-feature hook files listed in the plan were not
  needed. The shared `PayslipDetailsPage` from P6 already renders the employee breakdown, PDF,
  print, warnings, and 404 state, so P7 added only the employee list page.
- `GET /api/dashboard/me` returns `latestPayslip` with a `period` object (`label`, `startDate`,
  `endDate`) plus `netMinor` and `runStatus`; the other fields match the plan. Month counts run
  from the first of the current month through `todayKey()`.
- The first-login flow exposed a redirect race: clearing the auth state before re-login bounced
  through `/login?next=/change-password` and back. The page now re-authenticates first and lands
  on `/dashboard`; `tests/employee/passwordChange.test.jsx` covers it.
- Server integration tests cap Vitest at 4 workers because each file starts its own Mongo memory
  server; the bcrypt-heavy auth test also allows 15 s.
- Local seeding: `admin@example.com` plus three demo employees (temp password
  `EmployeeDemo123!`). The 375 px browser pass used a disposable `payroll_p7_verify` database,
  since dropped.
- The mobile pass used empty payslip states (no payroll run in the disposable DB). Populated
  list/detail rendering is covered by the client tests and the P6 shared-detail browser pass;
  owner PDF access is covered by the server ownership suite.

---

## Exit gate

- [x] Employee dashboard shows latest payslip, month summary, and next pay date from the API.
- [x] Employee can submit and correct only their own pending attendance.
- [x] Employee sees only their own payslips and can download the PDF.
- [x] Profile edits are limited to contact fields; protected fields are read-only.
- [x] No admin route is reachable by URL; wrong role renders 403.
- [x] `mustChangePassword` is enforced before any employee page.
- [x] Mobile layout is usable at 375 px.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| Employee UI omitted | P7 is mandatory and has its own gate |
| Cross-employee data exposure | Server scoping; 404 on foreign ids |
| Client-side pay math | Summary and payslip figures come from the API |
| Blank screen on forbidden | Explicit 403/404 states |
| Token in localStorage | Cookie session from phase 02 |
