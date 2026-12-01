# 12 — Migration and Cutover (Phase P10)

**Goal:** move the prototype's data into the new schema without recalculating history, prove the
result, run one period in parallel, and keep a tested rollback.

**Prerequisites:** phases 01–11 gates passed; a production-like copy of the prototype database.

**Exit demo:** migration runs twice with identical counts, every payslip has a run and period,
no duplicate employee-days, a 10-employee sample matches by hand, and a rollback was rehearsed.

**Contract anchors:** `06` P10, §3 P10 · `03` B13 · `05` §2.

> **Rule:** never recalculate old pay. Historical payslips are imported as `paid` snapshots with
> the old amounts. Do not run the new calculator over migrated history.

---

## Tasks

- [ ] **PS-1101 — Backup, inventory, and a dry-run harness**
  Build: a repeatable migration entry point.
  Files: `server/src/scripts/migrate/00_backup.md` (procedure),
  `server/src/scripts/migrate/migrate.js`, `server/src/scripts/migrate/README.md`.
  Rules: take a full `mongodump` and record its checksum before any write; inventory collections
  and counts (`Employees`, `Admins`, `EmployeeDailyLog`, `SystemDailyLog`,
  `EmployeePayrollLog`, holidays). The script supports `--dry-run` (no writes, prints planned
  counts) and `--apply`. Every step logs a stable identifier, never salaries or bank values.
  Verify: a dry run on a restored copy prints the inventory and makes no writes (compare counts).

- [ ] **PS-1102 — Migrate admins to users**
  Build: admin accounts only.
  Files: `server/src/scripts/migrate/10_admins.js`.
  Rules: map each `Admins` document to `users` with role `admin`,
  `mustChangePassword: true`, and the existing bcrypt hash **only if** it is a bcrypt string;
  otherwise force a reset token process (do not invent a password). Normalize emails; skip and
  report duplicates instead of overwriting. Never create a public signup path.
  Verify: count(Admins) === created + skipped; each admin can be resolved by lowercased email;
  no plaintext password exists.

- [ ] **PS-1103 — Migrate employees to users + employees**
  Build: split the prototype document into the two target collections.
  Files: `server/src/scripts/migrate/20_employees.js`.
  Rules: for each prototype `Employees` document, create/update a `users` row (role `user`,
  `isActive` from the prototype status if present) and an `employees` row linked by `userId`.
  Map `basicPay` (monthly pesos) to `baseRateMinor` using the money helper; `workingDays` to
  `schedule.workDays` (map names to `mon..sun`); scheduled times to `schedule.startTime/endTime`;
  `hoursPerDay` default 8 when absent; `employeeNo` from a stable source or `EMP-<n>` with a
  collision check. `contact` defaults to empty strings. Bank fields are not written here;
  `PS-1106` handles them. Report every skipped record with a reason.
  Verify: one employee per user; unique `userId` and `employeeNo`; a sample of 10 employees
  matches the source by hand (name, department, rate, schedule).

- [ ] **PS-1104 — Merge attendance into one collection**
  Build: resolve the prototype's two sources.
  Files: `server/src/scripts/migrate/30_attendance.js`,
  `server/src/scripts/migrate/attendance-conflicts.csv` (generated).
  Rules: fold `EmployeeDailyLog` entries and `SystemDailyLog` documents by
  `(employeeId, dateKey)`. Prefer the record with both punches; if they disagree on punches,
  keep the more complete one and write a conflict row (employeeNo, dateKey, sourceA, sourceB,
  chosen, reason). Set `status: 'approved'`, `source: 'import'`, `approvedBy` to the migration
  admin, `approvedAt` to now. Recompute minutes with the **pure minute engine** (not the
  prototype's numbers) and resolve `dayType` from the settings holidays/rest-day rule. Reject
  impossible rows (no employee link, invalid date) with a report. Unique `(employeeId, dateKey)`
  is enforced by re-running an upsert.
  Verify: zero duplicate `(employeeId, dateKey)`; conflict CSV reviewed; counts reconcile
  (`source A + source B − duplicates = imported`); spot-check 10 days against the prototype
  times.

- [ ] **PS-1105 — Import payroll history as paid snapshots**
  Build: preserve the past without recomputing it.
  Files: `server/src/scripts/migrate/40_payroll_history.js`.
  Rules: for each prototype payroll month/employee, create (or reuse) a `payPeriod` covering
  that month, one `payrollRun` with status `paid`, `createdBy/approvedBy` = migration admin,
  `paidAt` = the prototype period end, and one payslip per employee with the **old amounts**
  stored as `earnings`/`deductions` lines, `grossMinor`, `netMinor` (converted to minor units),
  and a snapshot marked `imported: true` (additive snapshot field). Skip records that cannot be
  linked to an employee; report them. Do not call the calculator. Do not overwrite an existing
  run for the same period.
  Verify: every imported payslip has a run and a period; run totals equal the sum of its
  payslips (to the centavo as converted); a sample of 10 payslips matches the prototype by hand;
  re-running the migration does not duplicate.

- [ ] **PS-1106 — Encrypt imported bank data**
  Build: close the prototype's plaintext exposure.
  Files: `server/src/scripts/migrate/50_bank.js`,
  `server/src/scripts/migrate/check-no-plaintext.js`.
  Rules: where the prototype stores an account number, encrypt it with
  `shared/utils/crypto` before writing `bank.accountNumberEncrypted`; store `bankName` and
  `accountName`. Never log the value. The checker scans the target `employees` collection for
  fields that look like raw account numbers and exits non-zero on a hit.
  Verify: reveal returns the original number for a sample; the checker passes; no plaintext
  value appears in logs or the conflict CSV.

- [ ] **PS-1107 — Migration validation queries**
  Build: machine-checked integrity.
  Files: `server/src/scripts/migrate/60_validate.js`.
  Rules: assert and print:
  - every `employees.userId` resolves to a user; every `userId` has at most one employee;
  - no duplicate `employeeNo`, email, or `(employeeId, dateKey)`;
  - every `payslip.runId` and `payslip.periodId` resolves;
  - every `payrollRun.periodId` resolves and is unique;
  - run totals equal the sum of payslips;
  - no negative amounts and every money field is a safe integer;
  - no attendance row outside its period's date range.
  Exit non-zero on any failure; write `migration-report.json` with counts only.
  Verify: a clean migration passes; a deliberately broken fixture fails the right assertion.

- [ ] **PS-1108 — Parallel run and comparison**
  Build: one full period in both systems.
  Files: `server/src/scripts/migrate/70_compare.js`,
  `Payroll_System/docs/MIGRATION.md` (procedure + results).
  Rules: run the new system for one period without paying it; export per-employee gross, total
  deductions, net, and headcount from both systems. Explain every difference (expected causes:
  tax table version, rounding, design changes). No unexplained difference may remain.
  Verify: comparison report attached to `docs/MIGRATION.md`; every delta has an owner and a
  reason; headcount matches.

- [ ] **PS-1109 — Cutover and rollback rehearsal**
  Build: a switch with a way back.
  Files: `Payroll_System/docs/MIGRATION.md` (cutover + rollback sections),
  `server/src/scripts/migrate/80_cutover.md`.
  Rules: freeze the prototype (read-only), take a final backup, run the migration with `--apply`,
  run validation, smoke-test login/attendance/payslip, and announce the cutover. Rollback:
  restore the backup, redeploy the previous build, verify login and a sample payslip, and record
  the time to recover. Rehearse rollback before the real cutover. Keep the prototype read-only
  for one full cycle.
  Verify: rollback rehearsal completed with a measured recovery time (< 30 min or a documented
  target); cutover checklist signed; no writes remain in the prototype.

---

## Exit gate

- [ ] Migration is idempotent; running it twice yields identical counts.
- [ ] No duplicate employee-day, email, or employee number.
- [ ] Every payslip and run resolves to a period; totals match their payslips.
- [ ] Historical amounts are preserved, never recalculated.
- [ ] Bank data is encrypted and the plaintext checker passes.
- [ ] Parallel comparison has no unexplained difference.
- [ ] Rollback was rehearsed and timed.
- [ ] The prototype is read-only after cutover.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| Orphan payroll rows (`seeder.js`) | Validation requires employee/run/period links |
| Plaintext bank data | Encrypt during import + plaintext scan |
| Dual attendance sources | Merge by employee-day with a conflict CSV |
| Non-chronological payroll history | Real period dates and runs, not month strings |
| Recalculated history | Imported payslips are frozen snapshots |
| Silent data loss | Skip reports, conflict CSV, dry run, and count reconciliation |
