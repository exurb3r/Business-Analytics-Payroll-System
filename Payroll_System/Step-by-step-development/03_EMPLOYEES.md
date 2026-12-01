# 03 — Employees (Phase P2)

**Goal:** one HR/pay record per user, created transactionally, validated, audited, and never
leaking bank or credential data.

**Prerequisites:** phase 01 and 02 gates passed (`Employee` schema exists from `PS-104`).

**Exit demo:** an admin creates an employee with a linked login; the list searches and paginates;
a duplicate email or employee number is rejected; an empty work week is rejected; salary changes
and bank reveals write audit rows; no response contains `passwordHash`, `accountNumberEncrypted`,
or bank details.

**Contract anchors:** `05` §2.2, §3, §8, §9.3, §11 · `03` B5 · `04` F6 · `06` P2 · `README`
CR-2.

---

## Tasks

- [ ] **PS-201 — Employee DTO and service**
  Build: create, read, list, update, and status change.
  Files: `server/src/modules/employees/employee.dto.js`, `employee.service.js`,
  `employee.repository.js`.
  Rules:
  - `POST /api/employees` creates the `users` row **and** the `employees` row in one
    transaction. Body carries `email` and a temporary `password` (min 12 chars); the user gets
    role `user`, `mustChangePassword: true`. Alternatively accept `userId` to link an existing
    `user` account that has no employee profile.
  - Normalize `email`; check `employeeNo`, `email`, and `userId` uniqueness before insert and
    rely on the indexes as the final guard (`409 DUPLICATE`).
  - `GET /api/employees?page=&limit=&q=&status=` — search `employeeNo`, first/last name, email
    (join-safe: search employee fields only; email requires a user lookup only when `q` matches
    an email exactly), sort `lastName, firstName`. Pagination meta from `shared/utils/pagination`.
  - `GET /api/employees/:id` returns the safe DTO. Include `userId`, name, `employeeNo`,
    department, position, `employmentType`, `dateHired` (`YYYY-MM-DD`), `payType`,
    `baseRateMinor`, `schedule`, `contact`, `status`, `taxStatus`. Never bank.
  - `PATCH /api/employees/:id` partial update. `email` is immutable here (422 if sent).
    `status: inactive|terminated` also sets the linked `user.isActive = false` in the same
    transaction; reactivating an employee does **not** silently reactivate the login.
  - Salary (`payType`/`baseRateMinor`) changes apply immediately. A future `effectiveFrom` is
    rejected with `422` until a rate-history collection exists; the audit row records
    `effectiveFrom = todayKey()`.
  Verify: covered by `PS-206`.

- [ ] **PS-202 — Employee validation schemas**
  Build: strict Zod schemas shared by create and update.
  Files: `server/src/modules/employees/employee.validation.js`.
  Rules: `.strict()` everywhere (unknown keys → 422). Create requires `email`, `password`
  (12–128), `employeeNo`, `firstName`, `lastName`, `department`, `position`,
  `employmentType`, `dateHired` (valid `YYYY-MM-DD`), `payType`, `baseRateMinor`
  (safe integer > 0), and `schedule` with non-empty `workDays`, `startTime`/`endTime` `HH:mm`,
  `hoursPerDay` 1–24, `breakMinutes` 0–1440, `nightShift` boolean. Update is partial and must
  not accept `role`, `password`, `employeeId`, or `baseRateMinor` in a non-integer form.
  Contact update schema accepts only `contact.phone` (max 32) and `contact.address` (max 240).
  Verify: unit tests for empty `workDays`, invalid time, float rate, unknown key, and a valid
  payload; covered again in `PS-206`.

- [ ] **PS-203 — Bank encryption and audited reveal**
  Build: encrypt at rest, hide by default, reveal only on an explicit admin request.
  Files: `server/src/modules/employees/bank.service.js`, extend `employee.service.js`.
  Rules: encrypt `accountNumber` with `shared/utils/crypto` AES-256-GCM into
  `accountNumberEncrypted` (`v1:iv:tag:cipher`). Store `bankName` and `accountName` as plain
  text but keep the whole `bank` subdocument `select:false`. Default DTOs omit `bank` entirely.
  `GET /api/employees/:id/bank` (admin) decrypts and returns
  `{ bankName, accountName, accountNumber }`, writes `employee.bank.reveal` audit with masked
  values, and never caches. Decryption failure returns `500 BANK_DECRYPT_FAILED` without
  echoing the ciphertext. Updates may omit `accountNumber` to keep the stored value.
  Verify: `PS-206` asserts the ciphertext differs from the plaintext, no list/detail response
  contains bank fields, and reveal writes exactly one audit row.

- [ ] **PS-204 — Employee controller and routes**
  Build: admin endpoints plus the self-profile endpoints.
  Files: `server/src/modules/employees/employee.controller.js`, `employee.routes.js`;
  mount in `app.js`.
  Rules: `router.get('/me', ...)` **before** `router.get('/:id', ...)` (CR-2).
  Admin: `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `GET /:id/bank` — all
  `authenticate` + `authorize(ROLES.ADMIN)`. Self: `GET /me`, `PATCH /me` — any authenticated
  user; resolve `employeeId` from `req.user`; if null → `404 NOT_FOUND`; PATCH accepts only
  `contact`. Validate `:id` as a 24-hex ObjectId (`422 VALIDATION_ERROR` otherwise).
  Verify: covered by `PS-206`.

- [ ] **PS-205 — Employee audit hooks**
  Build: one audit row per sensitive employee action.
  Files: extend `employee.service.js`; constants in `shared/constants/auditActions.js`.
  Rules: `employee.create` (after), `employee.update` (before/after, redacted), 
  `employee.salary.update` (before/after `baseRateMinor` and `payType`, plus `effectiveFrom`),
  `employee.status.update`, `employee.bank.reveal` (masked). Write in the same transaction as
  the mutation where one exists; bank reveal writes before returning. Never put the encrypted
  or plain account number in audit.
  Verify: integration test asserts one row per action with `actorId`, `entity`, `entityId`.

- [ ] **PS-206 — Employee tests and API documentation**
  Build: the P2 proof and the first `docs/API.md` section.
  Files: `server/tests/integration/employees.test.js`,
  `Payroll_System/docs/API.md`.
  Rules: cover create 201 (user + employee created, `mustChangePassword` true), duplicate email
  409, duplicate employeeNo 409, empty workDays 422, float rate 422, unknown `role` 422,
  list/detail without bank or hash, bank reveal 200 for admin / 403 for user, reveal audit row,
  salary audit row, deactivation disables login, `/employees/me` 200 for a linked employee and
  404 for an unlinked admin, `PATCH /employees/me` cannot change salary (422).
  Verify: `pnpm --filter server test -- employees` → all green; `docs/API.md` matches the
  mounted routes.

---

## Exit gate

- [ ] Employee + login account are created atomically; a failure leaves neither behind.
- [ ] Duplicate `employeeNo`, duplicate email, and empty `workDays` are rejected with the right
      codes.
- [ ] No employee response contains credentials or bank values.
- [ ] Bank reveal is admin-only and audited.
- [ ] Salary/status changes are audited; deactivation blocks login.
- [ ] `/employees/me` works for a linked employee and cannot edit protected fields.
- [ ] `docs/API.md` lists the implemented employee endpoints.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P0-05 hash/document leakage | Explicit DTOs; `select:false`; no raw documents |
| P1-01 required-field mismatch | One strict schema used by route and service tests |
| P1-02 empty `workingDays` | Non-empty validator at schema and model level |
| P1-26 email case duplicates | Lowercase/trim + unique index |
| P1-24 orphan payroll rows | Employee must exist and be linked before any attendance/payroll |
| P2-11 missing schedule/status flags | Model requires schedule, `hoursPerDay`, `status` |
