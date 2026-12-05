# Build Status

**Project:** Payroll System (MERN rebuild)
**Plan version:** 2026-12-01
**Current phase:** Release — Testing and Release
**Next task:** `PS-1007` — Release checklist

This file is the only place for phase status, current focus, blockers, decisions, and the run
log. Task-level checkboxes live in the phase files.

---

## 1. Phase status

| Phase | File | State | Gate passed | Notes |
|---|---|---|---|---|
| **P0** | `01_FOUNDATION.md` | Done | 2026-12-01 | 15/15 tasks; 45 tests; live health/404 |
| **P1** | `02_AUTH_AND_USERS.md` | Done | 2026-12-01 | 13/13 tasks; 53 server + 6 client tests; seeded login live |
| **P2** | `03_EMPLOYEES.md` | Done | 2026-12-02 | 6/6 tasks; 25 P2 tests; 109 server tests |
| **P3** | `04_ATTENDANCE.md` | Done | 2026-12-02 | 8/8 tasks; 36 P3 tests; 145 server + 25 client |
| **P4** | `05_SETTINGS_AND_CALCULATOR.md` | Done | 2026-12-02 | 9/9 tasks; 41 P4 tests; 186 server + 25 client |
| **P5** | `06_PAY_PERIODS_RUNS_PAYSLIPS.md` | Done | 2026-12-02 | 11/11 tasks; 20 P5 tests; 206 server + 25 client |
| **P6** | `07_ADMIN_UI.md` | Done | 2026-12-03 | 13/13 tasks; 25 admin tests; browser lifecycle pass |
| **P7** | `08_EMPLOYEE_UI.md` | Done | 2026-12-03 | 5/5 tasks; 208 server + 59 client tests; 34/34 mobile checks |
| **P8** | `09_DASHBOARD_AND_SUPPORTING_PAGES.md` | Done | 2026-12-03 | 5/5 tasks; 212 server + 79 client tests; final route matrix |
| **P9** | `10_DESIGN_A11Y_PERFORMANCE.md` | Done | 2026-12-04 | 6/6 tasks; 83 client tests; axe 0 violations; build 359.54 kB |
| **Release** | `11_TESTING_AND_RELEASE.md` | In progress | — | 6/7 tasks; matrix green; calculator 92.32% lines; e2e + audit green; security review 11/11, no P0/P1; CI hardened; acceptance dry run 10/10, sign-off pending; 226 server + 83 client tests |
| **P10** | `12_MIGRATION_AND_CUTOVER.md` | Not started | — | |

Allowed states: `Not started`, `In progress`, `Blocked`, `Done`. A phase becomes `Done` only
when every task is checked and its gate checklist passes.

---

## 2. Current focus

- Working task: none — `PS-1006` closed on 2026-12-05 (dry run passed; product-owner sign-off
  still blank). Next is `PS-1007` (release checklist).
- PS-1006 added `docs/ACCEPTANCE.md`: ten fixed-fixture steps with exact expected amounts, a
  failure guide, and a run-record template. A clean-database dry run in headless Chrome 158
  passed 10/10: forced password change, two employees, one approved and one pending attendance
  day, December totals 120000/52400/67600, approval lock and paid immutability, payslip + PDF +
  print CSS, salary change leaving the paid snapshot unchanged, January totals
  138462/52769/85693, 403/404 denials, and session restore after an API restart. The run found
  a stale employee-detail bug after a salary save; fixed by refetching when the edit/detail mode
  changes (`[id, edit]`) and verified in 346 ms. Cosmetic findings recorded: duplicated full
  stop in the lock reason, singular/plural banner copy, and a missing favicon. Client suite
  83/83; build 359.54 kB.
- PS-1005 hardened `.github/workflows/ci.yml`: Node 22, pnpm 12.6.0, `--frozen-lockfile`, an
  explicit lockfile-drift guard, read-only permissions, a 30-minute timeout, and named steps
  for the syntax check, server tests (including e2e), client tests, and the client build. No
  lint gate was added (no linter in the project). Root `package.json` has `pnpm ci` as the
  local equivalent. A clean clone passed the exact sequence (226 server + 83 client tests,
  build 359.54 kB); drift, build failure, and an empty test run each exited 1. GitHub Actions
  was not executed locally.
- PS-1004 added `docs/SECURITY-REVIEW.md`: 11/11 controls pass with a file and test reference
  each; no P0/P1/P2 findings. Four accepted risks are recorded with owners and dates (CSRF
  defense without a token, per-process rate limits behind a proxy, placeholder env values, and
  application-level audit immutability). The production cookie and secret-difference guards were
  exercised directly; focused security suites 54/54 in 11 files; full server suite 226/226.
- PS-1003 added the end-to-end lifecycle test (`e2e.payroll.test.js`) and the audit regression
  suite (`audit.test.js`). The e2e walks a new login from account creation through approval,
  calculation, approval, payment, payslip read/PDF, a later salary edit that leaves the
  snapshot and PDF unchanged, attendance lock checks, and exactly one audit row per sensitive
  action; every mutation is followed by a persisted-state read. Focused run 3/3 in 2 files;
  full server suite 226/226 in 45 files.
- PS-1002 completed the mandatory calculator fixtures and added a 100-case seeded property
  test. Coverage for `payroll.calculator.js` is 92.32% statements/lines, 51.48% branches,
  100% functions. Focused run 93/93; full server suite 223/223 at that point.
- PS-1001 added the complete permission matrix: 69 route-principal rows over 48 protected
  method/path pairs, plus ownership denial cases, documented in `docs/TEST-MATRIX.md`.
  Filtered run 13/13; full server suite 214/214 at that point.
- PS-902–PS-906 closed on 2026-12-04. Route focus/announcement, contrast-safe tokens, 404 detail
  screens, print CSS, lazy route chunks, and the 375 px fixes are in. axe-core 4.10.2 reported
  zero violations across 21 routes plus the create-user dialog. The admin write flows were not
  re-run in P9 (no admin password available); P6/P7 browser lifecycles cover that behavior.
- PS-901 closed on 2026-12-03. All 25 canonical routes were reviewed against the token sheet;
  material drift was limited to duplicate empty-state primaries, per-row approval primaries,
  raw payslip money formatting, an undefined user-row action class, and dead top-bar CSS.
  Computed fonts, colors, radii, and shadows match the design tokens.
- P8 closed on 2026-12-03: admin dashboard, shared holidays, cleanup, and final route/nav
  coverage. Stat cards, current run, holidays, and audit all read server data; the dead
  placeholder page is removed.
- P7 remains complete: employee pages and role-scoped navigation, with a 375 px browser pass
  and the first-login redirect regression covered.
- Branch: `master` (no rebuild branch created).
- Environment: local MongoDB. P1/P3/P4 integration tests use an in-memory standalone server;
  P2/P5 transaction suites and the PS-1001 permission matrix use an in-memory single-node
  replica set. The P7 browser pass used
  disposable `payroll_p7_verify`, since dropped. The local `payroll` DB has `admin@example.com`
  and three demo employees (`EMP-DEMO-001..003`, temporary password `EmployeeDemo123!`).
- Last green command:
  `pnpm --filter client test && pnpm --filter client build` → exit 0 (2026-12-05; 83/83 client in
  18 files; build 359.54 kB) after the PS-1006 fix. A clean-database browser acceptance passed
  10/10; the server suite is unchanged at 226/226 in 45 files. Calculator coverage remains
  92.32% statements/lines. The PS-1005 clean-clone CI sequence also remains green (96 files;
  226/226 + 83/83; 359.54 kB; drift/build/empty-test exits 1); GitHub Actions was not run
  locally.

Update this section at the start and end of every work session.

---

## 3. Blockers

| Date | Phase | Task | Blocker | Owner / next action |
|---|---|---|---|---|
| — | — | — | None | — |

A blocker is something outside the task that cannot be resolved by reading the plan (missing
credentials, unavailable Mongo replica set, unresolved product decision). Do not use this table
for ordinary bugs; fix those.

---

## 4. Decision log

These are already decided; do not re-litigate without a written reason.

| ID | Decision | Source |
|---|---|---|
| D-1 | pnpm workspace rooted at `Payroll_System/` | `README.md` §2 |
| D-2 | One user↔employee link: `employees.userId`; no `users.employeeId` | `README.md` §2 |
| D-3 | Admin-created accounts require a temporary password (12+) and forced change | `README.md` §2 |
| D-4 | MVP omits Reports and Notifications entirely | `README.md` §2 |
| D-5 | All admin screens are built in phase 07; employee screens in phase 08 | `README.md` §2 |
| D-6 | Business dates are `dateKey` (`YYYY-MM-DD`, `Asia/Manila`) | `README.md` §2 |
| CR-1 | Gross = sum of earnings; late/undertime are deductions; net = gross − deductions | `README.md` CR-1 |
| CR-2 | Added `employees.contact` and self-profile endpoints `/employees/me` | `README.md` CR-2 |
| D-7 | bcryptjs instead of native bcrypt | `01_FOUNDATION.md` PS-002 |
| D-8 | Salary edits apply immediately; future-dated rates are rejected until a rate-history table exists | `03_EMPLOYEES.md` PS-201 |
| D-9 | Payroll lock is wired into attendance in `PS-508`, after the run model exists | `04_ATTENDANCE.md` header |
| D-10 | P0 tests run without MongoDB; `tests/setup/mongo.js` starts a replica set only for transaction suites | `01_FOUNDATION.md` PS-004 |
| D-11 | pnpm 12 build scripts: esbuild allowed, `mongodb-memory-server` explicitly ignored until needed | `pnpm-workspace.yaml` |
| D-12 | P0 live smoke used the existing standalone Mongo; compose `rs0` is required from P5 | `README.md` |
| D-13 | P1 integration tests use standalone `MongoMemoryServer`; ReplSet is reserved for transaction suites | `02_AUTH_AND_USERS.md` PS-112 |
| D-14 | Password change revokes the session; the client re-authenticates with the new password before continuing | `02_AUTH_AND_USERS.md` PS-111 |
| D-15 | Settings writes cannot check payroll locks until payroll runs exist; the guard is wired in `PS-508` alongside the attendance lock | `05_SETTINGS_AND_CALCULATOR.md` PS-403 |
| D-16 | Admin attendance rows carry a server-computed employee summary and lock state; admin create accepts explicit `dayType` / `dayMultiplier` | `07_ADMIN_UI.md` PS-606 |
| D-17 | Server integration tests cap Vitest at 4 workers because every file boots its own Mongo memory server; the bcrypt-heavy auth test allows 15 s | `server/vitest.config.js` |

New decisions go here with an ID, date, reason, and the file updated. If a decision changes a
contract, update `../../System_Corrections/05_canonical_contracts.md` too.

---

## 5. Run log

One row per verified task or gate. Never check a task without a row here.

| Date | Task / gate | Command or check | Result | Notes |
|---|---|---|---|---|
| 2026-12-01 | PS-001 | `pnpm install` | PASS | one lockfile; esbuild approved |
| 2026-12-01 | PS-002 | `pnpm --filter server check` | PASS | 23 files |
| 2026-12-01 | PS-003 | live boot + missing-secret check | PASS | connected; clear fail-fast |
| 2026-12-01 | PS-004 | `pnpm --filter server test` | PASS | 19 unit tests |
| 2026-12-01 | PS-005 | contract tests | PASS | envelope, 404, origin, validation |
| 2026-12-01 | PS-006 | live server | PASS | health 200; 404 envelope; stopped cleanly |
| 2026-12-01 | PS-007 | contract suite | PASS | 31 server tests total |
| 2026-12-01 | PS-008 | `pnpm --filter client build` | PASS | Vite 6.4.6 |
| 2026-12-01 | PS-009 | build + placeholder pages | PASS | tokens and global CSS loaded |
| 2026-12-01 | PS-010 | `pnpm --filter client test` | PASS | 4 API-client tests |
| 2026-12-01 | PS-011 | client tests | PASS | button + input |
| 2026-12-01 | PS-012 | client tests | PASS | modal Escape + focus restore |
| 2026-12-01 | PS-013 | client tests | PASS | currency formatter |
| 2026-12-01 | PS-014 | routes tests + Vite shell | PASS | `/` redirect, 404, root served |
| 2026-12-01 | PS-015 | `pnpm check && pnpm test && pnpm build` | PASS | exit 0; Actions not run locally |
| 2026-12-01 | Gate P0 | all of the above | PASS | 45 tests; phase complete |
| 2026-12-01 | PS-101 | user model tests | PASS | normalized email; hidden hash; role enum |
| 2026-12-01 | PS-102 | auth helper tests | PASS | hash round-trip; wrong type/expiry; cookie flags |
| 2026-12-01 | PS-103 | authenticate tests | PASS | 401 paths; DB employeeId; wrong role 403 |
| 2026-12-01 | PS-104 | employee model tests | PASS | schedule, rate, bank hiding, unique number |
| 2026-12-01 | PS-105 | auth service tests | PASS | generic 401; refresh rotation; password reuse |
| 2026-12-01 | PS-106 | auth integration | PASS | httpOnly cookies; refresh; signup 404 |
| 2026-12-01 | PS-107 | users integration | PASS | create/duplicate/403/last admin/audit |
| 2026-12-01 | PS-108 | me and password tests | PASS | session restore; unsupported field 422 |
| 2026-12-01 | PS-109 | seed live run | PASS | create/refuse/force; seeded login 200 |
| 2026-12-01 | PS-110 | guard component tests | PASS | next redirect; 403; forced change |
| 2026-12-01 | PS-111 | login component tests | PASS | inline error; loading lock; next |
| 2026-12-01 | PS-112 | full server suite | PASS | 84 tests in 18 files |
| 2026-12-01 | PS-113 | roles doc review | PASS | `docs/ROLES.md`; linked from README |
| 2026-12-01 | Gate P1 | all of the above | PASS | 104 tests; phase complete |
| 2026-12-02 | PS-201 | employee integration (create/list/update) | PASS | transactional user + employee; safe DTO |
| 2026-12-02 | PS-202 | `pnpm --filter server exec vitest run tests/unit/employee.validation.test.js` | PASS | 12 schema tests |
| 2026-12-02 | PS-203 | bank reveal integration | PASS | ciphertext at rest; one masked audit row |
| 2026-12-02 | PS-204 | employee routes integration | PASS | `/me` before `/:id`; 401/403/404/422 |
| 2026-12-02 | PS-205 | audit integration assertions | PASS | create/update/salary/status/reveal |
| 2026-12-02 | PS-206 | `pnpm --filter server exec vitest run tests/unit/employee.validation.test.js tests/integration/employees.test.js` | PASS | 25 P2 tests; `docs/API.md` added |
| 2026-12-02 | Gate P2 | `pnpm --filter server check && pnpm --filter server test` | PASS | 109 tests in 20 files |
| 2026-12-02 | PS-301 | attendance model tests | PASS | 5 tests; unique employee-day; absent normalization |
| 2026-12-02 | PS-302 | attendance calculator tests | PASS | 7 tests; late/UT/OT/break/ND/overnight |
| 2026-12-02 | PS-303 | attendance validation tests | PASS | 10 tests; future date, ranges, protected fields |
| 2026-12-02 | PS-304 | attendance workflow integration | PASS | submit/resubmit, approve/reject/override |
| 2026-12-02 | PS-305 | attendance route integration | PASS | self-first routing; 401/403/404/422 |
| 2026-12-02 | PS-306 | audit + status helper tests | PASS | 5 client branches; approve/reject/override audits |
| 2026-12-02 | PS-307 | `pnpm --filter server exec vitest run tests/integration/attendance*.test.js` | PASS | 14 integration tests |
| 2026-12-02 | PS-308 | `docs/API.md` attendance review | PASS | every mounted route documented |
| 2026-12-02 | Gate P3 | `pnpm --filter server test && pnpm --filter client test` | PASS | 145 server + 25 client tests |
| 2026-12-02 | PS-401 | settings model tests | PASS | 3 tests; open-window and overlap guards |
| 2026-12-02 | PS-402 | settings resolution tests | PASS | 4 tests; boundary, missing key, invalid date |
| 2026-12-02 | PS-403 | settings API integration | PASS | 3 tests; versions, audit, 403/409/422 |
| 2026-12-02 | PS-404 | seed settings tests | PASS | 2 tests; idempotent and forced version |
| 2026-12-02 | PS-405 | holiday resolution tests | PASS | 5 tests; Christmas, rest day, approval persistence |
| 2026-12-02 | PS-406 | payroll rates tests | PASS | 6 tests; monthly/daily/hourly, holiday split, cap |
| 2026-12-02 | PS-407 | payroll totals tests | PASS | 5 tests; tax order, monthlyization, clamp |
| 2026-12-02 | PS-408 | payroll calculator fixtures | PASS | 13 tests; canonical net 136250 |
| 2026-12-02 | PS-409 | `docs/PAYROLL-RULES.md` review | PASS | formulas map to named tests |
| 2026-12-02 | Gate P4 | `pnpm --filter server test && pnpm --filter client test` | PASS | 186 server + 25 client tests |
| 2026-12-02 | PS-501 | pay period integration | PASS | 3 tests; overlap, label, close rules |
| 2026-12-02 | PS-502 | payroll model tests | PASS | 3 tests; unique run/payslip, integer amounts, warnings |
| 2026-12-02 | PS-503 | adjustment integration | PASS | 4 tests; create/cancel, lock, 403 |
| 2026-12-02 | PS-504 | run creation/list/detail | PASS | draft, duplicate 409, period detail, pagination |
| 2026-12-02 | PS-505 | calculate lifecycle | PASS | approved-only, idempotent, adjustments applied once |
| 2026-12-02 | PS-506 | approve/pay lifecycle | PASS | transitions, 409s, invalid-payslip rollback |
| 2026-12-02 | PS-507 | payslip ownership integration | PASS | owner/admin, cross-employee 404, pagination |
| 2026-12-02 | PS-508 | payroll lock integration | PASS | attendance/settings/adjustments; unrelated dates |
| 2026-12-02 | PS-509 | payslip PDF integration | PASS | content-type, filename, snapshot markers |
| 2026-12-02 | PS-510 | full lifecycle and immutability | PASS | salary edit, next rate, audit, terminated employee |
| 2026-12-02 | PS-511 | `docs/API.md` payroll review | PASS | periods, runs, adjustments, payslips, PDF |
| 2026-12-02 | Gate P5 | `pnpm --filter server test && pnpm --filter client test` | PASS | 206 server + 25 client tests |
| 2026-12-03 | PS-601 | client build + route smoke | PASS | admin shell, nav source, drawer, real pages wired |
| 2026-12-03 | PS-602 | admin route smoke | PASS | fixed null-action crash in UsersPage |
| 2026-12-03 | PS-603 | employee list route smoke | PASS | search, status, pagination, distinct states |
| 2026-12-03 | PS-604 | `parseMoneyInput` test | PASS | `26000` → `2600000`; 422 field mapping |
| 2026-12-03 | PS-605 | employee detail/edit route smoke | PASS | audited reveal; status confirmations |
| 2026-12-03 | PS-606 | attendance page smoke + locked-row test | PASS | API names, URL filters, lock reasons |
| 2026-12-03 | PS-607 | pay periods route smoke | PASS | create/close; server error surfaces |
| 2026-12-03 | PS-608 | payroll runs route smoke | PASS | server totals; duplicate 409 inline |
| 2026-12-03 | PS-609 | lifecycle action tests | PASS | draft/calculated/approved/paid visibility |
| 2026-12-03 | PS-610 | payslips + shared detail route smoke | PASS | URL filters; server amounts only |
| 2026-12-03 | PS-611 | settings route smoke | PASS | JSON syntax guard; version history |
| 2026-12-03 | PS-612 | audit route smoke | PASS | filters; snapshots; no edit controls |
| 2026-12-03 | PS-613 | admin/client suites + build + headless Chrome walkthrough | PASS | 25 admin + 50 client; build; full lifecycle; 13 routes direct+reload; 0 console errors |
| 2026-12-03 | Seed | `pnpm seed:admin` + `pnpm seed:employees` on local `payroll` | PASS | admin + 3 demo employees; linked logins |
| 2026-12-03 | PS-701 | dashboard integration + client build | PASS | 2 tests; actor-scoped aggregation; latest payslip/next pay |
| 2026-12-03 | PS-702 | employee attendance tests | PASS | submit, pending-only edit, locked-period disable |
| 2026-12-03 | PS-703 | self payslip list test | PASS | `/payslips/me`; shared detail/PDF from P6 |
| 2026-12-03 | PS-704 | profile contact test | PASS | contact-only payload; protected fields read-only |
| 2026-12-03 | PS-705 | employee tests + 375 px Chrome pass | PASS | 9 employee tests; 34/34 checks; 0 console/page errors |
| 2026-12-03 | P7 fix | first-login redirect regression | PASS | re-login lands on `/dashboard` |
| 2026-12-03 | Gate P7 | full server/client suites + build | PASS | 208 server + 59 client; build 447.21 kB |
| 2026-12-03 | PS-801 | admin dashboard integration | PASS | 3 tests; counts, latest run, safe audit, 403/422/empty |
| 2026-12-03 | PS-802 | admin dashboard page test + build | PASS | 2 tests; lifecycle CTA, run/audit cards, empty state; build 450.32 kB |
| 2026-12-03 | PS-803 | holidays page, nav, calendar integration | PASS | 3 page tests; employee calendar access; multiplier enrichment; build 452.45 kB |
| 2026-12-03 | PS-804 | cleanup scan + dead surface removal | PASS | no live mock/reports/notifications; unused placeholder deleted; timer/env exceptions documented |
| 2026-12-03 | PS-805 | route/nav finalization | PASS | 13 admin paths 403; `/unauthorized`/404; complete admin nav; canonical `/holidays` |
| 2026-12-03 | Gate P8 | full server/client suites + build | PASS | 212 server + 79 client; build 452.44 kB |
| 2026-12-03 | PS-901 | 25-route browser sweep + computed styles + client tests/build | PASS | 1 primary max; 0 overflow/exceptions; 80 tests; build 452.63 kB |
| 2026-12-04 | PS-902 | axe-core 4.10.2 in headless Chrome + keyboard pass | PASS | 21 routes + dialog, 0 violations, 0 console errors; keyboard login; skip link first Tab; modal Enter/Escape restores trigger |
| 2026-12-04 | PS-903 | `pnpm --filter client test` + new 404 tests | PASS | run/employee not-found screens; 3 a11y/state tests; 83 client tests |
| 2026-12-04 | PS-904 | Chrome print emulation (CDP) | PASS | sidebar/navbar/buttons hidden; white/black output; net 2 px border, 24 px value; no payslip row in demo DB |
| 2026-12-04 | PS-905 | `pnpm --filter client build` | PASS | main chunk 452.63 → 359.54 kB; per-route chunks; no size warning |
| 2026-12-04 | PS-906 | 375 px CDP checks + docs review | PASS | 375 px scroll width on 7 routes; form grid 1 column; wide table scrolls inside wrapper |
| 2026-12-04 | Gate P9 | server check/test, client test, build, axe + keyboard + 375 px + print emulation | PASS | 212 server + 83 client; axe 0; build 359.54 kB; admin write flows not re-run |
| 2026-12-04 | PS-1001 | `pnpm --filter server test permissions`; `pnpm --filter server test` | PASS | 13/13 filtered; 214/214 full; 69 rows over 48 protected routes; `docs/TEST-MATRIX.md` |
| 2026-12-04 | PS-1002 | `pnpm --filter server test payroll money dates attendance`; full suite; calculator coverage | PASS | 93/93 focused; 223/223 full; 92.32% stmts/lines; 100 seeded property cases |
| 2026-12-04 | PS-1003 | `pnpm --filter server test e2e.payroll audit.test.js`; `pnpm --filter server test` | PASS | 3/3 focused; 226/226 full in 45 files; lifecycle, immutable snapshot/PDF, locks, audit counts + filters |
| 2026-12-05 | PS-1004 | security suites + full server suite + config guards | PASS | 11/11 controls; 54/54 focused in 11 files; 226/226 full; no P0/P1; 4 accepted risks recorded in `docs/SECURITY-REVIEW.md` |
| 2026-12-05 | PS-1005 | clean-clone CI sequence: frozen install, drift check, `pnpm check`, server + client tests, build | PASS | Node 22; 96 files; 226/226 + 83/83; build 359.54 kB; drift/build/empty-test exits 1; Actions not run locally |
| 2026-12-05 | PS-1006 | clean-DB browser acceptance (10 steps); `pnpm --filter client test`; `pnpm --filter client build` | PASS | 10/10; Dec 120000/52400/67600; Jan 138462/52769/85693; PDF 4,239 B; D-1 fixed; 83/83; build 359.54 kB; product-owner sign-off pending |

### PS-901 route checklist

All routes below were reviewed at 1440 px against the token sheet. Computed styles: body DM Sans,
headings Space Grotesk, paper `rgb(239,232,221)`, ink `rgb(48,56,65)`, 4/6 px radii, 3/4 px offset
shadows. Every application route rendered one `PageHeader`, at most one primary action, no
horizontal overflow, and no runtime exception.

| Group | Routes reviewed | Evidence |
|---|---|---|
| Auth/status | `/login`, `/change-password`, `/`, `/unauthorized`, `/session-expired`, `*` | login, 403, 404 browser; redirect, change-password, expired-session via code + route tests |
| Employee | `/dashboard`, `/attendance`, `/payslips`, `/payslips/:id`, `/profile`, `/holidays` | five browser routes; shared payslip detail via code + tests |
| Admin overview | `/admin/dashboard`, `/admin/users`, `/admin/employees`, `/admin/employees/new`, `/admin/employees/:id`, `/admin/employees/:id/edit` | browser sweep + header/CTA/overflow metrics |
| Admin operations | `/admin/attendance`, `/admin/pay-periods`, `/admin/payroll`, `/admin/payroll/:runId`, `/admin/payslips`, `/admin/settings`, `/admin/audit` | browser sweep; run detail via code + lifecycle tests |

Example entry:

```text
| 2026-12-02 | PS-004 | pnpm --filter server test | PASS (18 tests) | money/date/crypto |
```

---

## 6. Gate evidence

| Gate | Evidence (command, report, or review) | Date | By |
|---|---|---|---|
| P0 | `pnpm check` 23 files; server 31 tests; client 14 tests; build 270.46 kB; live health/404; `pnpm dev` both up | 2026-12-01 | Buffy |
| P1 | 84 server tests; 20 client tests; build 341.41 kB; seeded login live; 401/403/200/201 matrix | 2026-12-01 | Buffy |
| P2 | 25 P2 tests (12 validation, 13 integration); 109 server tests in 20 files; transactional create/rollback; masked bank-reveal audit; `docs/API.md` | 2026-12-02 | Buffy |
| P3 | 36 P3 tests (22 unit, 14 integration); 145 server + 25 client tests; one attendance collection; pure minute engine; audited review workflow | 2026-12-02 | Buffy |
| P4 | 41 P4 tests; 186 server + 25 client tests; effective-dated settings; idempotent seed; holiday resolution; pure calculator with canonical `136250` net | 2026-12-02 | Buffy |
| P5 | 20 P5 tests; 206 server + 25 client tests; transactional lifecycle; approved-only calculation; immutable snapshots; attendance/settings/adjustment locks; owner/admin PDF | 2026-12-02 | Buffy |
| P6 | 206 server + 50 client tests; 25 admin tests; build 429.36 kB; browser: user + employee create, attendance, period, run calculate/approve/pay, payslip PDF; 13 routes direct+reload; 0 console errors | 2026-12-03 | Buffy |
| P7 | 2 dashboard integration tests; 9 employee client tests; 208 server + 59 client; build 447.21 kB; 375 px Chrome 34/34 (password change, nav, attendance, profile, payslips, 403); 0 console errors | 2026-12-03 | Buffy |
| P8 | 212 server + 79 client; build 452.44 kB; admin dashboard + shared holidays + route matrix; no live mock surfaces | 2026-12-03 | Buffy |
| P9 | 212 server + 83 client tests; build 359.54 kB; axe 0 violations on 21 routes + dialog; keyboard login/skip/modal; 375 px no body scroll; print emulation | 2026-12-04 | Buffy |
| Release | In progress: permissions 13/13; calculator 93/93 and 92.32% lines; e2e/audit 3/3; security review 11/11 with no P0/P1; full server 226/226 in 45 files; focused security 54/54; CI hardened (Node 22, frozen lockfile, drift guard, 30-min timeout) with clean-clone 226/226 + 83/83 + build; acceptance script dry run 10/10 with one fixed defect, product-owner sign-off pending | 2026-12-05 | Buffy |
| P10 | — | — | — |

---

## 7. Open questions for the product owner

Answers change payroll behavior, so resolve them before P4/P5. Defaults are already in the plan.

| Question | Default in plan | Needed by |
|---|---|---|
| Confirm pay frequency (monthly default) | Monthly, `periodsPerMonth: 1` | P4 |
| Replace sample SSS/PhilHealth/HDMF/tax tables with current employer tables | Sample data, clearly labelled | P4 |
| Holiday calendar source for 2027 | Settings `holidays` key | P4/P5 |
| Overtime multiplier and night-diff window | 1.25×; 22:00–06:00 | P4 |
| Salary effective dating | Immediate; future dates rejected for now (D-8) | P5 |
| Bank reveal policy (who may reveal, is it logged) | Admin only, audited | P2 |

Record answers in the decision log, then update the affected phase file and `05`.
