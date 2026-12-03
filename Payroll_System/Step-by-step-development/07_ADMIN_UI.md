# 07 — Admin UI (Phase P6)

**Goal:** every admin flow works from the browser: users, employees, attendance review, periods,
runs, payslips, settings, audit. The server computes; the client renders.

**Prerequisites:** phases 01–06 gates passed.

**Exit demo:** an admin creates a user and an employee, approves attendance, creates a period and
a run, calculates, approves, and views the payslips — with working refresh and direct links, no
console errors, and no browser-side payroll totals.

**Contract anchors:** `05` §9, §11, §12 · `04` F4, F6–F9, F11 · `06` P6 · Design Doc visual
direction.

---

## Tasks

- [x] **PS-601 — Dashboard layout, sidebar, and navigation**
  Build: the admin shell and one navigation source.
  Files: `client/src/layouts/DashboardLayout.jsx`, `.module.css`,
  `client/src/components/common/Sidebar/`, `Navbar/`, `PageHeader/`,
  `client/src/config/navigation.js`, `client/src/config/routes.js`,
  `client/src/utils/formatDate.js`.
  Rules: sidebar items carry `allowedRoles` and render from `navigation.js`; no hardcoded links
  in pages. `PageHeader` = title + description + one action slot. Mobile: sidebar becomes a
  drawer with a focus-trapped toggle; content scrolls. Active link follows the route. Show the
  signed-in email, role badge, and logout. Admin items are not rendered for `user`.
  `formatDate` renders `dateKey` strings and ISO timestamps consistently (`01 Dec 2026`);
  never `new Date('YYYY-MM-DD').toLocaleDateString()` without a timezone override.
  Verify: navigation matches every admin route in `05` §11; employee login shows no admin items;
  keyboard can open/close the drawer; refresh keeps the active item.

- [x] **PS-602 — Users and roles page**
  Build: account list, create, role change, deactivate.
  Files: `client/src/features/users/api/user.api.js`,
  `hooks/useUsers.js`, `components/UserTable.jsx`, `CreateUserDialog.jsx`,
  `pages/UsersPage.jsx`, `index.js`.
  Rules: server pagination/search (debounced 250 ms). Create form: email, temporary password
  (min 12, confirm), role. The password is never echoed back. Role change and
  activate/deactivate use `ConfirmDialog` with the target email. Show `LAST_ADMIN` as a clear
  inline error and keep the previous state; do not optimistically flip. 403 renders the
  forbidden state, not an empty table. 401 is handled globally.
  Verify: create → list refresh; duplicate email shows a field error; last-admin error is
  visible; no password appears in any response or toast.

- [x] **PS-603 — Employees list**
  Build: searchable, filterable, paginated table.
  Files: `client/src/features/employees/api/employee.api.js`,
  `hooks/useEmployees.js`, `components/EmployeeTable.jsx`, `pages/EmployeesPage.jsx`,
  `index.js`.
  Rules: columns employee no, name, department, position, pay type, status; salary shown via
  `CurrencyText`. Search covers employee no/name; status filter. `EmptyState` explains “Create
  the first employee”. Loading uses `Skeleton`; error has retry; forbidden is distinct. Never
  render bank fields. One primary action: “New employee”.
  Verify: search with missing fields does not crash; pagination disables impossible moves;
  list still works after refresh.

- [x] **PS-604 — Employee create and edit form**
  Build: one form component for create and edit.
  Files: `client/src/features/employees/components/EmployeeForm.jsx`,
  `ScheduleEditor.jsx`, `pages/CreateEmployeePage.jsx`, `pages/EmployeeDetailsPage.jsx`
  (edit section), `client/src/components/ui/MoneyInput/`,
  `client/src/utils/formErrors.js`.
  Rules: sections: Account (create only: email, temporary password), Personal, Employment,
  Pay, Schedule, Contact, Bank (optional). `MoneyInput` displays pesos and emits an integer
  minor value using the same 2-decimal rule as the server; conversion happens once at submit.
  `ScheduleEditor`: weekday checkboxes (at least one), `HH:mm` start/end, hours/day, break
  minutes, night-shift toggle. Client validation mirrors the server but the server is the
  authority; map `422 details[].field` to inputs. Reject unknown/immutable fields client-side
  (email on edit). On success navigate to `/admin/employees` (create) or stay with a success
  toast (edit). No `role` field anywhere.
  Verify: empty work week blocks submit with a message; duplicate employee number maps to the
  field; salary `26000` submits `2600000`; refresh on the edit page loads the record; no salary
  math outside `MoneyInput`.

- [x] **PS-605 — Employee detail and bank reveal**
  Build: the record view with guarded actions.
  Files: extend `EmployeeDetailsPage.jsx`,
  `client/src/features/employees/components/BankDetailsCard.jsx`,
  `StatusChangeDialog.jsx`.
  Rules: show personal/employment/pay/schedule/contact read-only; Edit is the primary action.
  Bank card shows “Hidden” until “Reveal” is confirmed; the request is audited server-side.
  Never cache the revealed value in global state; hide it again on navigation. Status changes
  (inactive/terminated) use `ConfirmDialog` and warn that login is disabled. Salary changes go
  through the edit form and show an “Audited” note.
  Verify: reveal requires confirmation and works once; navigating away and back hides it;
  deactivation warning is explicit; a `PAYROLL_LOCKED` salary edit (if applicable) is explained.

- [x] **PS-606 — Attendance review**
  Build: the daily approval queue.
  Files: `client/src/features/attendance/api/attendance.api.js`,
  `hooks/useAttendanceReview.js`, `components/AttendanceTable.jsx`,
  `components/AttendanceForm.jsx`, `components/ApprovalDialog.jsx`,
  `pages/AttendanceReviewPage.jsx`, `index.js`.
  Rules: filters: date (default today), range, employee, status. Rows show employee, date,
  times, worked minutes, and badges from `utils/status.js` (never inferred in the component).
  Approve/reject use `ConfirmDialog`; reject requires a note. Admin “Add/Correct” uses named
  fields, not positional arrays, and can set an explicit day type. On `409 PAYROLL_LOCKED` or
  `PERIOD_CLOSED`, disable the action and explain which run locks the period. No money is shown
  or computed. Employee names come from the API, not a client join.
  Verify: approve updates the badge after a refetch; reject without a note is blocked; locked
  period shows a read-only state; filters survive refresh via query params.

- [x] **PS-607 — Pay periods page**
  Build: create and close the calendar.
  Files: `client/src/features/payroll/api/payroll.api.js`,
  `hooks/usePayPeriods.js`, `components/PayPeriodTable.jsx`,
  `pages/PayPeriodsPage.jsx`.
  Rules: list by year, newest first; create dialog with label, start, end, pay date; client hints
  `payDate >= endDate` but the server decides. Close uses `ConfirmDialog`; a period with an
  unpaid run cannot close — show the server message. Status badge `open|closed`. Direct link and
  refresh work.
  Verify: invalid date order is rejected inline; overlapping period shows a server error;
  closing an open run shows `INVALID_STATE`; empty state is actionable.

- [x] **PS-608 — Payroll runs list and creation**
  Build: the run queue.
  Files: `client/src/features/payroll/hooks/usePayrollRuns.js`,
  `components/PayrollRunTable.jsx`, `RunStatusBadge.jsx`, `RunTotalsCard.jsx`,
  `pages/PayrollRunsPage.jsx`.
  Rules: columns period, status, employee count, gross/deductions/net (server totals, right
  aligned, tabular), created/approved dates. “Create run” selects a period without a run; a
  duplicate returns `409` and is shown inline. Status actions are not on this page beyond a
  link to details. Totals use `CurrencyText`; never sum rows in the browser.
  Verify: create → detail link; duplicate period error visible; totals match the API; empty
  state explains the next step.

- [x] **PS-609 — Run detail and lifecycle actions**
  Build: calculate, review, approve, pay.
  Files: `client/src/features/payroll/pages/RunDetailsPage.jsx`,
  `components/PayslipTable.jsx`, `components/RunActionBar.jsx`,
  `components/ApproveRunDialog.jsx`.
  Rules: load by `:runId`. Show period dates, status badge, totals, employee count, warnings
  count, and the payslip table (employee, gross, deductions, net, link). One primary action based
  on status:
  `draft → Calculate`, `calculated → Approve`, `approved → Mark paid`, `paid → none`.
  Approve/pay use `ConfirmDialog` with period, employee count, gross, deductions, and net.
  After any action, refetch the run; never flip the badge optimistically. `calculated` and
  `approved` runs hide edit controls and state that corrections belong to a later period.
  `PAYROLL_LOCKED` and `INVALID_STATE` render as inline explanations.
  Verify: direct link survives refresh; approve twice shows an error and keeps the state;
  approved run has no calculate button; totals match the API; warnings are visible.

- [x] **PS-610 — All payslips page**
  Build: admin lookup across runs and employees.
  Files: `client/src/features/payslips/api/payslip.api.js`,
  `hooks/usePayslips.js`, `components/PayslipFilters.jsx`,
  `pages/AllPayslipsPage.jsx`.
  Rules: filter by run and employee; pagination; columns period, employee, gross, net, status.
  Row links to the shared payslip detail route. No bulk export in MVP (out of scope). Never
  show bank data.
  Verify: filters map to query params and survive refresh; empty result is a `200` empty state,
  not an error; amounts are server values.

- [x] **PS-611 — Settings page**
  Build: effective-dated tables and holidays, honestly edited.
  Files: `client/src/features/settings/api/settings.api.js`,
  `hooks/useSettings.js`, `pages/SettingsPage.jsx`,
  `components/SettingsKeyCard.jsx`, `components/HolidayTable.jsx`.
  Rules: list all keys with effective date and version. Editing a key opens a JSON editor
  pre-filled with the current value plus an `effectiveFrom` date; client validates JSON syntax
  only, the server validates shape (map 422 to the editor). Save uses `ConfirmDialog` because it
  changes future payroll. No “saved” toast until the server confirms. Show version history
  read-only. Holidays render from the same settings source. Sample tables carry a visible
  “sample data — replace before production” note.
  Verify: invalid JSON is blocked locally; a table change effective tomorrow leaves today's
  resolved value unchanged; no fake save; audit row appears after a change.

- [x] **PS-612 — Audit log page**
  Build: read-only trace of sensitive actions.
  Files: `client/src/features/audit/api/audit.api.js`,
  `hooks/useAuditLogs.js`, `pages/AuditLogPage.jsx`.
  Rules: filters actor, action, entity, date range; pagination; columns time, actor, action,
  entity, entity id. Before/after shown in a collapsible JSON block; bank values are masked by
  the server. No edit/delete controls. Empty state explains when entries appear.
  Verify: filters and refresh work; entries appear after role/salary/attendance/payroll actions;
  no edit affordance exists.

- [x] **PS-613 — Admin UI verification**
  Build: the P6 proof.
  Files: `client/tests/admin/*.test.jsx`, `client/tests/setup.js` if not present.
  Rules: test route guards (employee blocked), money rendering from minor units, form error
  mapping, empty/error/forbidden states for one list, and lifecycle button visibility by status.
  Manual pass: create user → employee → attendance approve → period → run → calculate →
  approve → payslip; refresh at each step; direct-link every detail route.
  Verify: `pnpm --filter client test -- admin` green; `pnpm --filter client build` green; no
  console errors during the manual pass.

---

## Exit gate

- [x] Every admin route in `05` §11 renders and survives refresh/direct link.
- [x] Users, employees, attendance, periods, runs, payslips, settings, and audit are wired to
      the API — no mock data, no fake success.
- [x] Lifecycle actions follow `draft → calculated → approved → paid` with confirmations.
- [x] No page computes payroll amounts; all totals come from the server.
- [x] Every list has loading, empty, error, and forbidden states.
- [x] Locked periods are read-only with an explanation.
- [x] Employee role sees no admin navigation and gets 403 on admin URLs.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P0-06/P0-07 broken post-save navigation | Route constants; create navigates to a real list route |
| P0-08 empty root shell | `/` redirect + 404 route already in phase 01 |
| P0-09 double-encoded month | Runs and payslips use opaque ids |
| P1-09 URL-trusted name/rate | Detail pages fetch by id |
| P1-10 search crash on missing field | Normalized search + optional fields |
| P1-11 empty state treated as error | `200 []` + `EmptyState` |
| P1-12 client-side payroll math | Server totals only |
| P1-20/P1-21 fake reports/settings | No reports page; settings wired to a real endpoint |
| P1-23 exposed test-data writer | No test-data screen; admin attendance form is audited |
