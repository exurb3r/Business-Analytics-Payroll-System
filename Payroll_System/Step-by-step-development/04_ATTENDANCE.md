# 04 — Attendance (Phase P3)

**Goal:** one attendance row per employee per day, minutes computed once by a pure engine, and an
explicit approval workflow. No money is computed here.

**Prerequisites:** phase 03 gate passed.

**Exit demo:** an employee submits a day; resubmitting updates the same row; an admin approves
it; a rejected row stays visible and contributes nothing; an overnight shift works only for a
night-shift schedule; employee A cannot read or write employee B's attendance.

**Contract anchors:** `05` §5, §6, §9.4, §12.1 · `03` B6 · `04` F7 · `06` P3.

> **Deferred by design:** the payroll lock (`409 PAYROLL_LOCKED`) is added in `PS-508`, after the
> run model exists. Do not invent a lock here.

---

## Tasks

- [ ] **PS-301 — Attendance model and indexes**
  Build: the single source of attendance truth.
  Files: `server/src/modules/attendance/attendance.model.js`,
  `server/tests/unit/attendance.model.test.js`.
  Rules: exactly `05` §2.3. `dateKey` matches `YYYY-MM-DD`; `date` is `utcMidnight(dateKey)`.
  Times `HH:mm` or null. Minutes are non-negative integers. `dayType` enum from
  `shared/constants/dayTypes.js`; `dayMultiplier >= 1`. `status` enum pending/approved/rejected.
  `source` enum self/admin/import. Unique `(employeeId, dateKey)`; index `(dateKey, status)`.
  Normalize absent rows to null times and zero minutes in a `pre('validate')` hook.
  Verify: unit tests: duplicate employee/date raises `11000`; an absent row zeroes minutes;
  invalid `dateKey`/time fails.

- [ ] **PS-302 — Pure minute engine**
  Build: the only place late/undertime/overtime/night-diff minutes are derived.
  Files: `server/src/modules/attendance/attendance.calculator.js`,
  `server/tests/unit/attendance.calculator.test.js`.
  Rules: signature
  `computeMinutes({ schedule, timeIn, timeOut, breakMinutes, isAbsent })` →
  `{ minutesWorked, lateMinutes, undertimeMinutes, overtimeMinutes, nightDiffMinutes }`.
  Algorithm:
  ```text
  in = toMin(timeIn); out = toMin(timeOut)
  if schedule.nightShift && out <= in: out += 1440
  schedIn = toMin(startTime); schedOut = toMin(endTime)
  if schedule.nightShift && schedOut <= schedIn: schedOut += 1440

  late      = max(0, in - schedIn)
  undertime = max(0, schedOut - out)
  rawOt     = max(0, out - schedOut)
  overrun   = max(0, breakMinutes - schedule.breakMinutes)
  overtime  = max(0, rawOt - overrun)
  worked    = max(0, (out - in) - breakMinutes)
  nightDiff = Σ overlap([in, out], [22:00, 06:00]) for day offsets -1, 0, +1
  ```
  Rules: `late`/`undertime`/`overtime` must not describe the same minute; break overrun reduces
  overtime before it becomes a penalty. `isAbsent` returns all zeros. A non-night-shift row with
  `out <= in` throws a validation error (the route maps it to 422). Do not import Mongoose or any
  model.
  Verify: unit table: on-time 08:00–17:00 break 60 → worked 480, all flags 0; 08:10–18:00 →
  late 10, OT 60; stayed 30 min over break and late → OT reduced by 30; 22:00–06:00 night shift
  → ND 480; 02:00–10:00 → ND 240; absent → all zero; non-night `out <= in` throws.

- [ ] **PS-303 — Attendance validation schemas**
  Build: strict input schemas for self and admin.
  Files: `server/src/modules/attendance/attendance.validation.js`.
  Rules: `date` valid `YYYY-MM-DD`; `timeIn`/`timeOut` `HH:mm`; `breakMinutes` integer
  0–1440; `isAbsent` boolean; `note` max 500. If `isAbsent` is true, times must be null/absent.
  If false, both times are required. Employee schemas reject `employeeId`, `dayType`,
  `dayMultiplier`, `status`, `source`, `approvedBy`. Admin create requires `employeeId`;
  admin override accepts `dayType` and `dayMultiplier` (>= 1). Query schema: `from`/`to`
  (default: current month), range ≤ 366 days, `status`, `employeeId`, `date`, `page`, `limit`.
  Employee self-resubmission cannot target a future date beyond `todayKey()`; admin may.
  Verify: unit tests for absent-with-times, missing `timeOut`, future date, unknown fields, and
  a 400-day range.

- [ ] **PS-304 — Attendance service**
  Build: submit, list, override, approve, reject.
  Files: `server/src/modules/attendance/attendance.service.js`, `attendance.repository.js`.
  Rules:
  - Employee submit (`source: self`, `status: pending`) is an upsert on
    `(employeeId, dateKey)`. If an existing row is `pending`, replace its times/note and
    recompute minutes. If it is `approved` or `rejected`, return `409 INVALID_STATE`
    (admin must override). `employeeId` comes from the actor, never the body.
  - Admin create (`source: admin`, `status: approved`, `approvedBy`, `approvedAt`) may target
    any employee and any date. Admin override (`PATCH /:id`) recomputes minutes, allows
    `dayType`/`dayMultiplier`, and writes `attendance.override`.
  - Approve: `pending` or `rejected` → `approved`, set `approvedBy`/`approvedAt`, audit
    `attendance.approve`. Reject: `pending` or `approved` → `rejected`, require `note`, audit
    `attendance.reject`. No-op transitions return `409 INVALID_STATE`.
  - Rejected rows remain readable and are excluded from payroll by status, not deletion.
  - Employee list is scoped to `actor.employeeId`; cross-employee access returns `404`.
  - Loads use `employeeId` + `dateKey`; never `new Date(date)` range comparisons.
  Verify: covered by `PS-307`.

- [ ] **PS-305 — Attendance controller and routes**
  Build: employee self endpoints and admin review endpoints.
  Files: `server/src/modules/attendance/attendance.controller.js`, `attendance.routes.js`;
  mount in `app.js`.
  Rules:
  ```text
  GET    /api/attendance/me?from=&to=        Auth (employee linked)
  POST   /api/attendance/me                  Auth
  PATCH  /api/attendance/me/:id              Auth, own pending only
  GET    /api/attendance                     Admin
  POST   /api/attendance                     Admin
  PATCH  /api/attendance/:id                 Admin (override)
  PATCH  /api/attendance/:id/approve         Admin
  PATCH  /api/attendance/:id/reject          Admin
  ```
  `router.get('/me')` before `router.get('/:id')`; separate routers or explicit ordering.
  Self routes reject an unlinked account with `404 NOT_FOUND`. Controllers use
  `req.validated`, never raw body/query.
  Verify: covered by `PS-307`.

- [ ] **PS-306 — Attendance audit and status helper**
  Build: audit entries and the single client-facing status derivation.
  Files: extend `attendance.service.js`; `shared/constants/auditActions.js`;
  `client/src/utils/status.js`, `client/tests/unit/status.test.js`.
  Rules: one row per approve/reject/override with before/after status and minutes. The client
  helper implements `05` §12.1 exactly: rejected → rejected; pending → pending; absent → absent;
  otherwise `approved` with a flags array (`Late`, `Undertime`, `Overtime`, `Night diff`, or
  `On time`). No precedence contest. The server returns minutes; the client never infers flags
  from times or money.
  Verify: unit test every branch, including a row with late + OT producing both flags.

- [ ] **PS-307 — Attendance integration tests**
  Build: the P3 proof.
  Files: `server/tests/integration/attendance.test.js`,
  `server/tests/integration/attendance.permissions.test.js`.
  Rules: cover submit twice → one row; approve changes status + approver; reject requires a
  note; resubmitting an approved row → 409; employee cannot read another employee's row (404);
  employee cannot POST for another employee (unknown field 422 or 403, assert the chosen code);
  non-night overnight 422; night-shift overnight accepted with correct ND; future date rejected
  for employee and allowed for admin; admin create is approved; list pagination meta.
  Verify: `pnpm --filter server test -- attendance` → all green.

- [ ] **PS-308 — Attendance API documentation**
  Build: add the attendance section to `docs/API.md`.
  Files: `Payroll_System/docs/API.md`.
  Rules: document self vs admin routes, payloads, status transitions, error codes, and the
  minute fields returned. Note that payroll consumes approved rows only.
  Verify: every mounted route appears; examples validate against the Zod schemas.

---

## Exit gate

- [ ] One row per employee-day; resubmission updates a pending row.
- [ ] Employee can only touch their own attendance.
- [ ] Approve/reject/override write audit rows; rejected rows pay nothing.
- [ ] Minute engine covers late, undertime, OT, break overrun, overnight, and night diff.
- [ ] Status flags come from one shared helper.
- [ ] No money is computed or returned by attendance endpoints.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P0-12 dual attendance stores | One `attendance` collection, unique `(employeeId, dateKey)` |
| P1-03 UTC/local date mix | `dateKey` queries only |
| P1-13 missing punch treated as full day | Required times unless absent |
| P1-14 break overrun double-deducted | One timeline; overrun reduces OT first |
| P1-15 overnight negative minutes | Explicit night-shift rollover |
| P1-16 N+1 employee lookups | Query attendance directly; populate only when needed |
| P1-17/P1-18 racy duplicate checks | Unique indexes + atomic upsert |
| P1-27 positional array body | Named JSON fields + Zod |
| P1-06 conflicting status labels | One `deriveAttendanceStatus` helper |
