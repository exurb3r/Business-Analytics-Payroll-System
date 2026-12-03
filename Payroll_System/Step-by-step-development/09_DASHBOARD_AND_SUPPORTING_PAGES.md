# 09 — Dashboard and Supporting Pages (Phase P8)

**Goal:** finish the system-level surfaces without inventing data: an admin dashboard that
traces every number to the API, one holiday calendar, final navigation, and no mock pages.

**Prerequisites:** phase 08 gate passed.

**Exit demo:** the admin dashboard shows headcount, pending attendance, the current run, the
upcoming pay date, and recent audit entries — each matching a direct API call. Holidays are
readable by both roles. There is no Reports or Notifications nav item, and no hardcoded “live”
number anywhere in `client/src`.

**Contract anchors:** `05` §9.8, §9.10 · `03` B12 · `06` P8 · `README` D-4.

---

## Tasks

- [x] **PS-801 — Admin dashboard endpoint**
  Build: one aggregation endpoint, no client joins.
  Files: `server/src/modules/dashboard/dashboard.service.js` (extend),
  `dashboard.controller.js`, `dashboard.routes.js`, `dashboard.dto.js`,
  `server/tests/integration/dashboard.admin.test.js`.
  Rules: `GET /api/dashboard/admin?date=YYYY-MM-DD` (admin) returns:
  `headcount`, `activeEmployees`, `pendingAttendance`, `currentRun`
  (`id`, `status`, `periodLabel`, `netMinor`) or null, `upcomingPayDate` (next open period),
  `monthToDate` (`approvedDays`, `overtimeMinutes`), and `recentAudit` (last 5, safe fields).
  All counts are computed in the DB with `dateKey` filters; `date` defaults to `todayKey()`.
  Never return bank data, tokens, or full audit payloads in this summary.
  Verify: integration tests with seeded data assert each count; employee gets 403; an empty
  database returns zeros and nulls (not an error).

- [x] **PS-802 — Admin dashboard page**
  Build: the system overview.
  Files: `client/src/features/dashboard/hooks/useAdminDashboard.js`,
  `pages/AdminDashboardPage.jsx`, `components/StatCard.jsx`,
  `components/CurrentRunCard.jsx`, `components/RecentAuditList.jsx`.
  Rules: cards for headcount, active employees, pending attendance (links to the filtered
  review page), current run (status + net + link to run), upcoming pay date. Recent audit list
  links to `/admin/audit`. One primary action: the next lifecycle step for the current run
  (`Calculate`/`Approve`/`Mark paid`), or “Create run” when none exists. No chart library; if a
  visual is used, it is CSS only and must have a text equivalent. Loading uses skeletons; empty
  state explains the first step.
  Verify: every number equals the direct API response; refresh works; no hardcoded values;
  action button matches the run state.

- [x] **PS-803 — Holidays page**
  Build: one read-only calendar for both roles.
  Files: `client/src/features/settings/api/settings.api.js` (extend),
  `hooks/useHolidays.js`, `pages/HolidaysPage.jsx`, navigation entry.
  Rules: `GET /api/calendar/holidays?year=`; year selector; columns date, name, day type,
  multiplier. Data comes from the settings source only — no client holiday map, no duplicated
  copy. Accessible to `admin` and `user`. Empty year shows a clear message.
  Verify: changing the seeded holiday row changes the page without a client edit; both roles
  can read it; no second holiday array exists in `client/src` (search for month names or
  `holidays`).

- [x] **PS-804 — Remove mock and later-scope surfaces**
  Build: delete every fake or out-of-scope page instead of labelling it.
  Files: `client/src/config/navigation.js`, `client/src/app/router.jsx`, remove any
  `ReportsPage`, `NotificationsPage`, `Settings` placeholders, dead stores, and unused chart
  dependencies.
  Rules: no Reports, Notifications, test-data writer, or “coming soon” page. No `setTimeout`
  success toast, no hardcoded arrays presented as data. Search `client/src` for
  `mock`, `demo`, `setTimeout`, `localhost`, and month names; the only allowed matches are
  comments explaining removal. Keep `Notifications` out of the server too.
  Verify: `grep -RIn "setTimeout\\|mock\\|demo data" client/src` returns no live UI path; nav has
  only implemented routes; build passes.

- [x] **PS-805 — Navigation and route finalization**
  Build: one route table, one nav table, no gaps.
  Files: `client/src/config/routes.js`, `navigation.js`, `client/src/app/router.jsx`,
  `client/tests/routes.test.jsx`.
  Rules: every route in `05` §11 exists; `/` redirects; `*` renders 404; `/unauthorized` is
  reachable; admin routes are nested under `RoleGuard`; employee routes under
  `ProtectedRoute`; `mustChangePassword` gate wraps both. Nav entries use `routes` constants.
  Test that a `user` cannot render any admin path and that an admin sees every admin item.
  Verify: `pnpm --filter client test -- routes` green; manual pass on every path after refresh.

---

## P8 implementation notes

- `GET /api/dashboard/admin` is in the existing dashboard module. `date` defaults to
  `todayKey()`; `monthToDate` runs from the first of that date's month through the date.
  `currentRun` is the latest run by `createdAt`; recent audit rows expose only id, action,
  entity, entity id, actor email, and timestamp.
- The admin page reuses `useResource` rather than a feature hook and reuses the global stat-card
  styles. The primary action links to the run detail page with a lifecycle-aware label; when no
  run exists it links to the payroll runs page as `Create run`.
- PS-803 adds one read-only `/holidays` route for both roles. The calendar endpoint now includes
  `dayMultiplier`, resolved from the effective `dayMultipliers` setting, so the page does not
  duplicate holiday or multiplier data on the client.
- PS-804 removed the unused `PlaceholderPage` and neutralized the month-name example placeholder.
  A live-source scan finds no mock, demo-data, Reports, Notifications, or “coming soon” surface.
  The remaining `setTimeout` is the real search debounce in `useDebouncedValue`; the remaining
  `localhost` is the documented API env fallback. Both are intentional.
- PS-805 added `/holidays` to the canonical route table, tests all 13 admin paths for an
  employee 403, covers `/unauthorized` and the 404 catch-all, and pins the complete admin nav
  list. Every canonical route is present and nav entries use `ROUTES` constants.

---

## Exit gate

- [x] Admin dashboard numbers all trace to `/api/dashboard/admin`.
- [x] Employee dashboard (phase 08) and admin dashboard never disagree about the same period.
- [x] Holidays come from one settings source and are visible to both roles.
- [x] No Reports, Notifications, or mock page exists in the build.
- [x] Every route in `05` §11 exists; unknown paths render 404; navigation matches guards.
- [x] No hardcoded “live” data or fake success toasts remain.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P1-19 dead notifications model + in-memory list | Feature omitted; no model, no page |
| P1-20 hardcoded reports presented as live | Reports omitted from MVP navigation |
| P1-21 fake settings save | Settings wired to the real effective-dated endpoint |
| P1-22 three holiday copies | One settings source; page reads the API |
| P1-05 donut double counting | Stat cards use server counts, not summed slices |
| P0-08 empty root / missing 404 | Final route table + catch-all test |
