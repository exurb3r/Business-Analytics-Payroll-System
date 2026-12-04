# Permission and test matrix

This file is the written counterpart of
`server/tests/integration/permissions.matrix.test.js`. It lists every mounted route that
requires authentication, the expected response for each principal, and the cross-employee
denial cases.

Run it with:

```bash
pnpm --filter server test permissions
```

That selects the three permission files (`permissions.auth`, `permissions.matrix`, and the
attendance permission suite). `pnpm --filter server test` runs the full server suite.

The matrix runs on the in-memory single-node replica set used by the other payroll integration
suites, so employee creation and payroll mutations exercise the same transaction paths as
production.

## Legend

| Symbol | Meaning |
|---|---|
| A | Authenticated admin (`admin` role) |
| E | Authenticated employee (`user` role) with a linked employee record |
| 200 / 201 | Allowed; create routes return 201 |
| 403 | Authenticated but role is not allowed (`FORBIDDEN`) |
| 401 | Missing, expired, revoked, or inactive session |
| 404 | Cross-employee lookup denied without revealing that the row exists |

Every row is exercised five ways by the suite:

1. No `Authorization` header and no cookie → `401 UNAUTHENTICATED`.
2. Expired access token → `401 TOKEN_EXPIRED`.
3. Token for an inactive account → `401 UNAUTHENTICATED`.
4. Wrong role (where the route is role-restricted) → `403 FORBIDDEN`.
5. Allowed principal → the listed 2xx status.

Successful responses are also checked for the absence of `passwordHash`, for expected status
transitions, and for PDF content type where relevant.

## Users

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/users/me` | 200 | 200 | No `passwordHash`; returns linked `employeeId` |
| PATCH | `/api/users/me` | 200 | 200 | Self payload is the empty object; role/status are admin-only |
| PATCH | `/api/users/me/password` | 200 | 200 | Requires the current password; revokes the session |
| GET | `/api/users` | 200 | 403 | Admin-only list |
| POST | `/api/users` | 201 | 403 | Admin-only account creation |
| PATCH | `/api/users/:id/role` | 200 | 403 | Last-active-admin guard returns `409 LAST_ADMIN` |
| PATCH | `/api/users/:id/status` | 200 | 403 | Deactivation revokes future sessions |

## Employees

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/employees/me` | 200 | 200 | Requires a linked employee; unlinked accounts get `404` |
| PATCH | `/api/employees/me` | 200 | 200 | Contact fields only |
| GET | `/api/employees` | 200 | 403 | Admin-only |
| POST | `/api/employees` | 201 | 403 | Transactional user + employee create |
| GET | `/api/employees/:id` | 200 | 403 | Admin-only |
| GET | `/api/employees/:id/bank` | 200 | 403 | Admin-only; reveal is audited |
| PATCH | `/api/employees/:id` | 200 | 403 | Admin-only; salary and status changes audited |

## Attendance

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/attendance/me` | 200 | 200 | Scoped to the caller's `employeeId` |
| POST | `/api/attendance/me` | 201 | 201 | 200 when an editable pending row already exists |
| PATCH | `/api/attendance/me/:id` | 200 | 200 | Owner only; another employee's row returns `404` |
| GET | `/api/attendance` | 200 | 403 | Admin-only review list |
| POST | `/api/attendance` | 201 | 403 | Admin-created rows are approved immediately |
| PATCH | `/api/attendance/:id/approve` | 200 | 403 | Admin-only |
| PATCH | `/api/attendance/:id/reject` | 200 | 403 | Rejection note required |
| PATCH | `/api/attendance/:id` | 200 | 403 | Admin override; audited |

## Settings and calendar

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/settings` | 200 | 403 | Admin-only effective-dated values |
| GET | `/api/settings/:key` | 200 | 403 | Key must be a known setting |
| PATCH | `/api/settings/:key` | 200 | 403 | Future `effectiveFrom` creates a new version |
| GET | `/api/calendar/holidays?year=` | 200 | 200 | Shared read-only calendar |

## Pay periods

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/pay-periods` | 200 | 403 | Admin-only |
| POST | `/api/pay-periods` | 201 | 403 | Overlap and label conflicts return 409/422 |
| GET | `/api/pay-periods/:id` | 200 | 403 | Admin-only |
| PATCH | `/api/pay-periods/:id` | 200 | 403 | Close or change the pay date |

## Payroll adjustments

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/payroll/adjustments` | 200 | 403 | Admin-only |
| POST | `/api/payroll/adjustments` | 201 | 403 | Locked period returns `409 PAYROLL_LOCKED` |
| PATCH | `/api/payroll/adjustments/:id/cancel` | 200 | 403 | Admin-only |

## Payroll runs

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/payroll/runs` | 200 | 403 | Admin-only |
| POST | `/api/payroll/runs` | 201 | 403 | Starts as `draft`; duplicate period returns 409 |
| GET | `/api/payroll/runs/:runId` | 200 | 403 | Admin-only |
| GET | `/api/payroll/runs/:runId/payslips` | 200 | 403 | Admin-only |
| POST | `/api/payroll/runs/:runId/calculate` | 200 | 403 | Draft only; locks period inputs |
| POST | `/api/payroll/runs/:runId/approve` | 200 | 403 | Calculated only; freezes payslips |
| POST | `/api/payroll/runs/:runId/pay` | 200 | 403 | Approved only; final |

## Payslips

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/payslips/me` | 200 | 200 | Empty list when the linked employee has none |
| GET | `/api/payslips/:id` | 200 | 200 | Employee must own the row; foreign id returns `404` |
| GET | `/api/payslips/:id/pdf` | 200 | 200 | Same ownership rule; response is `application/pdf` |
| GET | `/api/payslips` | 200 | 403 | Admin-only list |

## Audit

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/audit` | 200 | 403 | Admin-only, append-only log |

> The phase plan calls this `/api/audit-logs`. The built and documented route is `/api/audit`
> (see `docs/API.md` and `client/src/features/audit/api/audit.api.js`); the matrix tests the
> mounted path. An alias was not added because no client or contract uses one.

## Dashboards

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| GET | `/api/dashboard/admin` | 200 | 403 | Admin-only aggregates |
| GET | `/api/dashboard/me` | 200 | 200 | Requires a linked employee; unlinked is `404` |

## Auth

| Method | Path | A | E | Notes |
|---|---|:---:|:---:|---|
| POST | `/api/auth/logout` | 200 | 200 | Revokes the session (token version increments) |
| POST | `/api/auth/login` | public | public | Rate-limited; invalid credentials `401 INVALID_CREDENTIALS` |
| POST | `/api/auth/refresh` | public | public | Requires the refresh cookie; missing `401 UNAUTHENTICATED` |
| GET | `/api/health` | public | public | Liveness probe, no auth |

## Cross-employee denial

The matrix asserts these cases separately because they are ownership checks inside a service,
not role checks:

| Request | Principal | Result |
|---|---|---|
| `GET /api/payslips/:otherEmployeePayslipId` | Employee A | `404 NOT_FOUND` |
| `GET /api/payslips/:otherEmployeePayslipId/pdf` | Employee A | `404 NOT_FOUND` |
| `PATCH /api/attendance/me/:otherEmployeeAttendanceId` | Employee A | `404 NOT_FOUND` |
| `GET /api/employees/:otherEmployeeId` | Employee A | `403 FORBIDDEN` (admin-only route) |
| `GET /api/employees/:otherEmployeeId/bank` | Employee A | `403 FORBIDDEN` (admin-only route) |
| `GET /api/payroll/runs/:runId` | Employee A | `403 FORBIDDEN` (admin-only route) |
| `GET /api/attendance/me` | Employee A | `200`; every row belongs to Employee A |

Payslip ownership intentionally returns `404` rather than `403`, so an employee cannot probe
whether another employee's payslip exists. Attendance self-updates follow the same rule.

## Fixtures used by the suite

- One admin account linked to its own employee record.
- Two employee accounts (`A` and `B`), each with a linked employee record.
- Approved attendance for A and B in the `2026-12` period, producing payslips.
- Pending attendance rows outside payroll periods for approve, reject, and override checks.
- One open period/run per lifecycle step (calculate, approve, pay) so each 2xx is real.
- One open period for adjustment create/cancel, and separate periods for pay-period list,
  create, read, and update checks.
- One inactive account and one expired access token for the failure-mode rows.

## Maintenance

When a protected route is added:

1. Add it to the route file and to `rows` in `permissions.matrix.test.js`.
2. Give it a real allowed call that reaches the service, not just middleware.
3. Add the row to the table above with the correct create status.
4. Add an ownership case if the route accepts an id that an employee can reach.
5. Run `pnpm --filter server test permissions`.
