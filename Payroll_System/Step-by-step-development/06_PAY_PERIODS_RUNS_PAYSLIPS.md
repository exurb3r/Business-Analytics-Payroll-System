# 06 — Pay Periods, Payroll Runs, and Payslips (Phase P5)

**Goal:** a real payroll lifecycle — one run per period, calculation only from approved
attendance, transactional approval, immutable payslip snapshots, and a PDF that matches them.

**Prerequisites:** phase 04 and 05 gates passed.

**Exit demo:** create a December period, create a run, calculate, review totals, approve, mark
paid. A second run for the period is rejected. Editing attendance in the approved period is
rejected with `PAYROLL_LOCKED`. A salary change after approval leaves the payslip untouched.
An employee can download only their own payslip PDF.

**Contract anchors:** `05` §2.4–2.7, §7.7, §9.5–9.7 · `03` B8, B10, B11 · `06` P5.

---

## Tasks

- [ ] **PS-501 — Pay periods**
  Build: the period calendar and its rules.
  Files: `server/src/modules/payroll/payPeriod.model.js`, `payPeriod.service.js`,
  `payPeriod.controller.js`, `payPeriod.routes.js`, `payPeriod.validation.js`;
  mount `/api/pay-periods` in `app.js`.
  Rules: fields `label` (unique), `startDate`, `endDate`, `payDate`, `status`
  (`open|closed`), `createdBy`. Validate `startKey <= endKey`, `payDateKey >= endKey`, valid
  `YYYY-MM-DD`; store `utcMidnight(key)`. Reject overlapping periods and duplicate labels with
  `409 DUPLICATE`. `GET /?year=&status=` (admin) sorted `startDate desc`; `GET /:id`; `POST /`;
  `PATCH /:id` accepts only `payDate` and `status`. Closing a period is allowed only when it has
  no run, or its run is `paid` → otherwise `409 INVALID_STATE`. Dates cannot change once a run
  exists. Audit `payroll.period.create` / `payroll.period.close` (add to the action constants).
  Verify: integration tests for overlap, bad dates, duplicate label, illegal close, and
  successful create/close.

- [ ] **PS-502 — Run, payslip, and adjustment models**
  Build: the three persisted artifacts of a payroll cycle.
  Files: `server/src/modules/payroll/payrollRun.model.js`, `payslip.model.js`,
  `adjustment.model.js`, `server/tests/unit/payroll.models.test.js`.
  Rules: exactly `05` §2.5–2.7. `payrollRun.periodId` unique. `payslip` unique
  `(runId, employeeId)`, amounts non-negative integers, `snapshot` includes employee name/no and
  settings versions. Add `payslip.warnings: [{ code, message }]` (additive; used for zero-pay
  visibility). `adjustment.amountMinor` positive safe integer; `status`
  `pending|applied|cancelled`. Indexes for list queries.
  Verify: unit tests: duplicate run/period and duplicate payslip/run+employee raise `11000`;
  negative money fails; warning default is `[]`.

- [ ] **PS-503 — Adjustments service and routes**
  Build: allowances, bonuses, deductions, and loan entries for a period.
  Files: `server/src/modules/payroll/adjustment.service.js`, `adjustment.controller.js`,
  `adjustment.routes.js`, `adjustment.validation.js`; mount under `/api/payroll/adjustments`.
  Rules: admin only. `GET /?periodId=&employeeId=&page=`; `POST /` body
  `{ employeeId, periodId, type, amountMinor, reason }`; `PATCH /:id/cancel`. Reject when the
  period has a run in `calculated|approved|paid` or the period is `closed` →
  `409 PAYROLL_LOCKED` / `409 INVALID_STATE`. Only `pending` can be cancelled. Audit create and
  cancel. Never accept `status` or `createdBy` from the body.
  Verify: integration tests: create pending; cancel pending; cancel applied → 409; create in a
  calculated period → 409; employee gets 403.

- [ ] **PS-504 — Run creation, list, and detail**
  Build: draft runs.
  Files: `server/src/modules/payroll/payrollRun.service.js`, `payroll.controller.js`,
  `payroll.routes.js`, `payroll.validation.js`; mount `/api/payroll/runs`.
  Rules: `POST /` `{ periodId }` → draft; period must exist (`404`) and have no run
  (`409 DUPLICATE`); period `closed` → `409 INVALID_STATE`. `GET /?periodId=&status=&page=&limit=`
  (admin) with period label; `GET /:runId` returns run + `period` + totals + `payslipCount`.
  Validate `:runId` ObjectId. Audit `payroll.create`.
  Verify: integration tests: create draft; duplicate 409; unknown period 404; list pagination;
  detail includes period dates.

- [ ] **PS-505 — Calculate a run**
  Build: the orchestration that calls the calculator.
  Files: extend `payrollRun.service.js`; add `payroll.orchestrator.js` if the file grows past
  ~250 lines.
  Rules: allowed only from `draft|calculated`; otherwise `409 PAYROLL_LOCKED`. Steps, in one
  transaction:
  1. Load period; resolve settings at `period.endDate` (period end, not now).
  2. Load approved attendance where `dateKey` is within `startKey..endKey`, grouped by employee.
  3. Select employees: `status === 'active'` **or** with at least one approved attendance row in
     the period (so a terminated employee's final days are not lost).
  4. Load `pending` adjustments for the period.
  5. For each employee call `calculatePayroll` with the effective settings.
  6. Replace any existing payslips for the run (delete-then-insert inside the transaction) and
     insert the new snapshots with warnings.
  7. Mark included adjustments `applied` (only those consumed).
  8. Set run `totals` = sums of payslips (`grossMinor`, `deductionsMinor`, `netMinor`,
     `employeeCount`), `status: calculated`, `calculatedAt`.
  9. Audit `payroll.calculate` with counts and totals.
  Pending/rejected attendance is excluded. A second calculate is idempotent: it replaces, never
  duplicates. If any employee calculation throws, nothing is committed.
  Verify: integration tests: only approved rows; pending excluded; recalculate replaces and
  totals match; second calculate does not double-apply adjustments; run stays `calculated` on
  failure (simulate by injecting a calculator error).

- [ ] **PS-506 — Approve and pay**
  Build: the irreversible half of the lifecycle.
  Files: extend `payrollRun.service.js`, `payroll.controller.js`, `payroll.routes.js`.
  Rules: `POST /:runId/approve` only from `calculated`; transaction: re-read the run inside the
  session, require at least one payslip, verify every payslip has integer amounts, set
  `status: approved`, `approvedBy`, `approvedAt`, and audit `payroll.approve`. Do **not**
  recalculate. `POST /:runId/pay` only from `approved`; set `status: paid`, `paidAt`, audit
  `payroll.pay`. Approve twice, pay from draft, and pay twice → `409 INVALID_STATE`.
  Any failure rolls back the status change.
  Verify: integration tests for every transition; approve twice 409; transaction leaves
  `calculated` when payslip validation fails; run totals unchanged by approve/pay.

- [ ] **PS-507 — Payslip read APIs**
  Build: owner/admin access with the correct shape.
  Files: `server/src/modules/payslips/payslip.service.js`, `payslip.controller.js`,
  `payslip.routes.js`, `payslip.dto.js`; mount `/api/payslips`.
  Rules: `GET /me?page=&limit=` for the linked employee only; `GET /:id` owner or admin;
  `GET /?runId=&employeeId=&page=&limit=` admin. Cross-employee access → `404 NOT_FOUND`.
  DTO: `id`, `employee { id, employeeNo, name }`, `period { label, startDate, endDate }`,
  `runStatus`, `earnings[]`, `deductions[]`, `grossMinor`, `deductionsMinor`, `netMinor`,
  `warnings`, `createdAt`. Amounts stay minor units. No bank, no hash, no raw document.
  Sort `period.startDate desc`.
  Verify: integration tests: owner 200; other employee 404; admin 200; unlinked account 404;
  list pagination meta; response keys exactly as documented.

- [ ] **PS-508 — Payroll lock for attendance and periods**
  Build: freeze the inputs once money is calculated.
  Files: `server/src/modules/payroll/payroll.lock.js`, extend
  `attendance.service.js`, `adjustment.service.js`; tests in
  `server/tests/integration/payroll.lock.test.js`.
  Rules: `assertPeriodEditable(dateKey)` finds the period containing the date and its run.
  - run `calculated|approved|paid` → `409 PAYROLL_LOCKED`
  - period `closed` → `409 INVALID_STATE` (`PERIOD_CLOSED`)
  - otherwise allow.
  Call it from attendance submit/override/approve/reject and from adjustment create/cancel.
  Do not block reading. The check and the write happen in the same request; a concurrent
  calculate is acceptable at MVP scale (document this).
  Verify: tests: edit attendance before a run → 200; after calculate → 409 `PAYROLL_LOCKED`;
  after approve → 409; after pay → 409; unrelated period still editable.

- [ ] **PS-509 — Payslip PDF**
  Build: a server-rendered PDF from the stored snapshot only.
  Files: `server/src/modules/payslips/payslip.pdf.js`, add the route in `payslip.routes.js`.
  Rules: `GET /:id/pdf`, owner or admin, streams `application/pdf` with
  `Content-Disposition: attachment; filename="payslip-<periodLabel>-<employeeNo>.pdf"`.
  Render employee name/no, period, run status, earnings table, deductions table, gross, total
  deductions, net, and a “system generated” note. Use only stored payslip fields (never the
  current employee salary or bank). No bank details. Errors before the first byte → JSON
  envelope; errors after streaming → destroy the response and log the request id.
  Verify: integration test asserts `content-type`, non-empty body, and attachment filename;
  salary change after approval does not change the PDF (compare the payslip-derived text
  markers, not the binary).

- [ ] **PS-510 — Lifecycle, immutability, and ownership tests**
  Build: the P5 proof.
  Files: `server/tests/integration/payroll.lifecycle.test.js`,
  `payroll.ownership.test.js`, `payroll.totals.test.js`.
  Rules: cover one run per period; calculate uses approved only; totals equal the sum of
  payslips; approve/pay transitions and their 409s; approved payslip unchanged after a salary
  edit and a second run in a later period uses the new rate; adjustment applied once; attendance
  lock; employee A cannot read/download B's payslip; audit rows for create/calculate/approve/pay;
  PDF ownership.
  Verify: `pnpm --filter server test -- payroll payslips` → all green.

- [ ] **PS-511 — Payroll API documentation**
  Build: add periods, runs, adjustments, and payslips to `docs/API.md`.
  Files: `Payroll_System/docs/API.md`.
  Rules: document lifecycle actions and allowed states, error codes (`PAYROLL_LOCKED`,
  `INVALID_STATE`, `DUPLICATE`), the payslip response shape, and the PDF endpoint. Note that
  totals are server-computed and payslips are snapshots.
  Verify: every route in the file exists in `app.js`; role annotations match the matrix.

---

## Exit gate

- [ ] One run per period; duplicate creation returns 409.
- [ ] Calculation includes approved attendance only and excludes pending/rejected.
- [ ] Approve is transactional and only from `calculated`; pay only from `approved`.
- [ ] Approved payslips never change after a salary edit; the next run uses the new rate.
- [ ] Attendance and adjustments are locked for calculated/approved/paid periods.
- [ ] Run totals equal the sum of payslips; payslip amounts equal the calculator output.
- [ ] Owner/admin payslip access only; cross-employee returns 404.
- [ ] PDF is generated from the snapshot, with no bank data.
- [ ] Audit rows exist for create, calculate, approve, and pay.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| No payroll lifecycle | Explicit draft → calculated → approved → paid with state guards |
| Non-idempotent payroll | Unique `periodId`; calculate replaces within a transaction |
| Mutable history | Payslip snapshot + approved/paid immutability |
| Client-side math on payroll pages | Server totals and stored lines only |
| Broken month-label routing | Opaque `runId` params, no display labels in URLs |
| Missing audit | Transactional audit for every lifecycle action |
| Duplicate payslips | Unique `(runId, employeeId)` |
