# 11 — Testing and Release (Release Gate)

**Goal:** prove the system, not just the features. This phase is the final verification before
migration and cutover.

**Prerequisites:** phases 01–10 gates passed.

**Exit demo:** the full permission matrix, calculator fixtures, lifecycle tests, and security
review pass in CI; a human completes the end-to-end script on a clean database; the release
checklist is signed.

**Contract anchors:** `06` §4–§8 · `05` §13 (invariants) · `03` B14 · `04` F13.

---

## Tasks

- [x] **PS-1001 — Complete permission matrix**
  Build: every protected route proves 401/403/2xx and cross-employee denial.
  Files: `server/tests/integration/permissions.matrix.test.js`,
  `Payroll_System/docs/TEST-MATRIX.md`.
  Rules: cover `/api/users*`, `/api/employees*`, `/api/attendance*`, `/api/payroll*`,
  `/api/payslips*`, `/api/settings*`, `/api/audit-logs`, `/api/dashboard/*`. For each: no token
  → 401 `UNAUTHENTICATED`; wrong role → 403 `FORBIDDEN`; allowed → 2xx; employee reading
  another employee's row → 404/403; inactive user → 401; expired access → 401 `TOKEN_EXPIRED`.
  The doc lists each route and its expected codes.
  Verify: `pnpm --filter server test permissions` → every case green.

  Evidence (2026-12-04): `permissions.matrix.test.js` has 69 route-principal rows over 48
  protected method/path pairs. Each row proves no token → 401 `UNAUTHENTICATED`, expired → 401
  `TOKEN_EXPIRED`, inactive → 401 `UNAUTHENTICATED`, wrong role → 403 `FORBIDDEN` where the
  route is role-restricted, and the allowed principal → 2xx. Ownership cases cover foreign
  payslip read/PDF and foreign attendance update (`404`) plus admin-only foreign lookups
  (`403`). `docs/TEST-MATRIX.md` lists every row. Filtered run: 13/13 in 3 files; full server
  suite: 214/214 in 42 files.

- [x] **PS-1002 — Calculator and helper coverage**
  Build: finish the mandatory cases and add a property check.
  Files: `server/tests/unit/payroll.calculator.test.js`,
  `server/tests/unit/payroll.property.test.js`, `server/tests/unit/money.test.js`,
  `dates.test.js`, `attendance.calculator.test.js`.
  Rules: all cases in `06` §4.3 are present; add a randomized check that
  `0 <= netMinor <= grossMinor` and every amount is a safe integer; rounding cases include a
  fractional per-minute rate; effective-dated boundary test uses two settings versions.
  Verify: `pnpm --filter server test payroll money dates attendance` → green; coverage report
  for `payroll.calculator.js` is at least 90% statements/lines (record the number).
  Do not chase 100% on glue code.

  Evidence (2026-12-04): all `06` §4.3 fixtures are present: monthly/daily/hourly, 0/1/10/22
  approved days, partial first/last days, late-only/undertime-only/overtime-only/all-three,
  break overrun, overnight night diff, regular holiday/rest day/special non-working, zero-net
  clamping, half-cent and fractional-per-minute rounding, two SSS versions, all four adjustment
  types, and approved-only filtering. `payroll.property.test.js` runs 100 deterministic seeded
  cases and asserts `0 <= netMinor <= grossMinor`, rounded-line sums, and safe-integer amounts.
  Focused run: 93/93 in 15 files; full server suite: 223/223 in 43 files. Coverage for
  `payroll.calculator.js`: **92.32% statements/lines**, 51.48% branches, 100% functions
  (v8, `@vitest/coverage-v8` 3.2.7).

- [x] **PS-1003 — Lifecycle, audit, and regression suite**
  Build: the end-to-end backend proof.
  Files: `server/tests/integration/e2e.payroll.test.js`,
  `server/tests/integration/audit.test.js`.
  Rules: one test walks create employee → approve attendance → calculate → approve → pay →
  payslip read → PDF; asserts totals, statuses, immutability after a salary change, attendance
  lock, and one audit row per sensitive action. Add the “no fake success” check: every mutation
  response reflects persisted state on a follow-up GET.
  Verify: `pnpm --filter server test` → all green; the e2e test runs in CI.

  Evidence (2026-12-04): `e2e.payroll.test.js` drives one admin-created account (`POST
  /api/employees` with a linked login) through employee login, self attendance submission,
  admin approval, period creation, run create → calculate → approve → pay, owner payslip read
  and PDF, with a follow-up GET (or stored-document read) after every mutation. It asserts
  gross 120000 / deductions 52400 / net 67600, `draft → calculated → approved → paid`
  transitions, `409 PAYROLL_LOCKED` for admin and self attendance after calculation, an
  unchanged payslip snapshot and PDF net marker after a salary edit, and exactly one audit row
  for each of `employee.create`, `attendance.approve`, `payroll.period.create`,
  `payroll.create`, `payroll.calculate`, `payroll.approve`, `payroll.pay`, and
  `employee.salary.update`; the audit read is admin-only. `audit.test.js` covers newest-first
  ordering, pagination metadata, action/entity/actor/date filters, the masked bank-reveal
  snapshot, 401/403 access, append-only 404s for PATCH/PUT/DELETE, and 422s for invalid
  filters. Focused run: 3/3 in 2 files. Full server suite: 226/226 in 45 files.

- [x] **PS-1004 — Security review**
  Build: a checklist with evidence, not opinions.
  Files: `Payroll_System/docs/SECURITY-REVIEW.md`; fix any finding in code.
  Rules — verify each:
  - [ ] No signup route; seed script only.
  - [ ] Cookies `HttpOnly`, `SameSite=Lax`, `Secure` in production.
  - [ ] Access/refresh secrets differ and are not committed; `.env` ignored.
  - [ ] `helmet`, explicit CORS origins with credentials, 100 kb body limit, rate limits on
        login/refresh.
  - [ ] Origin check on state-changing requests.
  - [ ] No `passwordHash`, bank value, or token in any response; reveal is audited.
  - [ ] No secret/password/token/salary amount in logs; error stacks only in development.
  - [ ] Role never read from a body; last-admin guard covered by a test.
  - [ ] Audit is append-only and admin-only.
  - [ ] Mongo queries are schema-validated; no user-controlled `$` operators.
  - [ ] PDF/payslip ownership tested; 404 for foreign ids.
  Verify: each box has a test or a reviewed file reference; findings are fixed or recorded with
  an owner and date.

  Evidence (2026-12-05): `docs/SECURITY-REVIEW.md` records 11/11 controls passing, each with the
  implementing file and backing test. No P0/P1/P2 findings; four accepted risks carry an owner
  and date: CSRF relies on SameSite/CORS/Origin (O-1), rate limits are per-process behind a proxy
  (O-2), `.env.example` placeholders must be replaced (O-3), and audit append-only is
  application-level (O-4). Production guards were exercised and rejected `COOKIE_SECURE=false` and
  equal token secrets. Focused security suites: 54/54 in 11 files; full server suite: 226/226 in
  45 files.

- [x] **PS-1005 — CI hardening**
  Build: CI blocks merges on the things that matter.
  Files: `.github/workflows/ci.yml`, root `package.json`.
  Rules: Node 22, pnpm with `--frozen-lockfile`, server syntax check, server tests, client
  tests, client build. Add a job timeout and fail on lockfile drift. Do not add a lint gate
  unless the team adopted a linter; if adopted, it must pass, not warn-only.
  Verify: run the exact CI commands locally from a clean clone; record results. If Actions
  cannot run here, state that explicitly in the run log.

  Evidence (2026-12-05): the workflow runs on Node 22 with `pnpm/action-setup` 12.6.0, keeps a
  30-minute job timeout and read-only `contents` permission, installs with
  `pnpm install --frozen-lockfile`, then fails on lockfile drift (`git diff --exit-code --
  pnpm-lock.yaml`). Named steps run the server syntax check, the full server suite (including
  `e2e.payroll.test.js`), client tests, and the client build. No lint gate was added because
  the project has no linter. Root `package.json` exposes `pnpm ci` (`check && test && build`)
  as the local equivalent. A clean clone of the commit passed the exact sequence: frozen
  install with no lockfile diff; 96 syntax-checked files; 226/226 server tests in 45 files
  with `MONGOMS_DOWNLOAD_DIR` set as in CI; 83/83 client tests in 18 files; production build
  359.54 kB. Negative checks: a changed dependency specifier made the frozen install exit 1,
  an invalid client source made the build exit 1, and an empty test filter made the server
  suite exit 1. GitHub Actions was not executed in this environment; the same commands and
  environment variables ran locally from the clean clone.

- [x] **PS-1006 — Manual end-to-end script**
  Build: a human-run acceptance pass on a clean database.
  Files: `Payroll_System/docs/ACCEPTANCE.md`.
  Rules: steps with expected results:
  1. Fresh DB, seed admin and settings; login; forced password change.
  2. Create an employee with a linked account and a second employee without attendance.
  3. Employee submits attendance; admin approves; a second day stays pending.
  4. Create a period; create a run; calculate; verify pending day excluded; totals shown.
  5. Approve; verify attendance edit is locked; mark paid.
  6. Employee views the payslip, downloads the PDF, prints it.
  7. Change the salary; confirm the approved payslip is unchanged.
  8. Create the next period/run; confirm the new rate applies.
  9. Attempt admin URLs as employee → 403; attempt another payslip id → 404.
  10. Restart the server; session restores or expires cleanly.
  Record pass/fail and the request ids for any failure.
  Verify: all steps pass; screenshots are optional but the run log records the environment
  (date, commit, browser, Mongo version).

  Evidence (2026-12-05): `docs/ACCEPTANCE.md` contains the ten steps with fixed fixtures, exact
  expected amounts, a failure guide, and a run-record template. A full dry run in headless
  Chrome 158 on a clean `payroll_ps1006` database (MongoDB 7.0.24 single-node replica set)
  passed 10/10: forced password change; two employees; 480-minute attendance with one day
  approved and one pending; December totals gross 120000 / deductions 52400 / net 67600 with
  the pending day excluded; approval lock (`409 PAYROLL_LOCKED`) and paid immutability; payslip,
  one-page PDF (4,239 bytes), and print CSS; salary 26,000 → 30,000 leaving the paid snapshot
  unchanged; January totals 138462 / 52769 / 85693 from the new rate; employee 403/404 denials;
  and a clean session restore after an API restart. The run found one defect: the employee detail
  kept the pre-edit rate until a reload because the edit and detail routes reused the component
  and `useResource` depended only on `id`. Fixed by adding `edit` to the dependency list; the
  saved value then appeared in 346 ms. Cosmetic issues recorded in the run record: a duplicated
  full stop in the lock reason, “1 record … are read-only”, and a missing favicon. Client suite
  83/83; build 359.54 kB. The product-owner sign-off line in `docs/ACCEPTANCE.md` §5.1 remains
  blank.

- [ ] **PS-1007 — Release checklist**
  Build: the signed handoff.
  Files: `Payroll_System/docs/RELEASE.md`, `Payroll_System/Step-by-step-development/STATUS.md` (final gate rows).
  Rules: all phase gates checked; version tagged (`v1.0.0` or the agreed number); env vars
  documented; seeds documented; backup verified; rollback build identified; known limitations
  listed (salary edits are immediate, no reports/notifications, sample tax tables must be
  replaced, concurrency at calculate is documented). No open P0/P1 items.
  Verify: checklist fully checked; tag created only if the user asked for it; otherwise propose
  it in the final message.

---

## Exit gate

- [x] Permission matrix is green for every protected route.
- [x] Calculator coverage meets the threshold and all mandatory cases pass.
- [x] The e2e lifecycle test passes in CI. (wired into the `Server tests` step; clean-clone run
  passed, including the e2e file; Actions itself was not executed here)
- [x] The security review has no open P0/P1 findings.
- [x] CI runs on a frozen lockfile and fails on tests or build. (frozen install, drift guard,
  and failure exit codes verified locally)
- [ ] A human completed `docs/ACCEPTANCE.md` on a clean database. (dry run 10/10 on 2026-12-05;
  product-owner sign-off still blank in §5.1)
- [ ] The release checklist is complete and limitations are documented.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| No tests in the prototype | Matrix + calculator + lifecycle + e2e in CI |
| Security checking by inspection only | Written review with evidence |
| “It works on my machine” | Clean-clone CI commands + acceptance script |
| Undocumented limitations | Release notes list sample tables and MVP scope |
