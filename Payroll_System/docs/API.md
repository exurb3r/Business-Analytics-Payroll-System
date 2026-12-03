# API

Base path: `/api`. JSON only. Authentication uses the `ba_access` httpOnly cookie or an
`Authorization: Bearer <access token>` header on every protected route.

## Envelopes

Success:

```json
{ "success": true, "data": {} }
```

Lists add pagination metadata:

```json
{
  "success": true,
  "data": [],
  "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

Errors:

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] }
}
```

Common codes: `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404),
`DUPLICATE` (409), `PAYROLL_LOCKED` (409), `VALIDATION_ERROR` (422),
`BANK_DECRYPT_FAILED` (500).

## Dashboard

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/dashboard/me` | Linked employee | Own dashboard summary |
| GET | `/dashboard/admin?date=YYYY-MM-DD` | Admin | System overview |

The response is scoped to `req.user.employeeId`; an unlinked account returns `404 NOT_FOUND`.
Counts come from a server aggregation over `dateKey` for the current month through `todayKey()`.
The latest payslip is the newest by period start date, and `nextPayDate` is the earliest open
period whose pay date is today or later.

```json
{
  "latestPayslip": {
    "id": "…",
    "period": {
      "label": "2026-12",
      "startDate": "2026-12-01",
      "endDate": "2026-12-31"
    },
    "netMinor": 95000,
    "runStatus": "approved"
  },
  "attendanceThisMonth": {
    "presentDays": 12,
    "lateDays": 1,
    "overtimeMinutes": 90,
    "pendingCount": 0
  },
  "nextPayDate": "2027-01-05"
}
```

`latestPayslip` is `null` when the employee has none. `presentDays`, `lateDays`, and
`overtimeMinutes` count approved rows only; `pendingCount` counts pending rows. Amounts are
integer minor units and are never recomputed by the client.

`GET /dashboard/admin` defaults `date` to `todayKey()` and returns only aggregate/summary data:

```json
{
  "headcount": 42,
  "activeEmployees": 40,
  "pendingAttendance": 3,
  "currentRun": {
    "id": "…",
    "status": "calculated",
    "periodLabel": "2026-12",
    "netMinor": 18450000
  },
  "upcomingPayDate": "2027-01-05",
  "monthToDate": { "approvedDays": 18, "overtimeMinutes": 240 },
  "recentAudit": [
    {
      "id": "…",
      "action": "payroll.calculate",
      "entity": "payroll",
      "entityId": "…",
      "actorEmail": "admin@example.com",
      "createdAt": "2026-12-03T10:00:00.000Z"
    }
  ]
}
```

`headcount` counts all employees; `activeEmployees` counts status `active`. `pendingAttendance`
counts pending rows across dates. `monthToDate` counts approved, non-absent rows from the first
of the selected date's month through that date. `currentRun` is the latest run by creation time;
`upcomingPayDate` is the earliest open period whose pay date is on or after `date`. Recent audit
entries are capped at five and omit snapshots, IP addresses, and request ids. Employees receive
`403 FORBIDDEN`; an empty database returns zeros and nulls.

## Employees

Admin-only unless marked **self**. Default employee responses never include `bank`,
`accountNumber`, `accountNumberEncrypted`, or `passwordHash`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/employees?page=&limit=&q=&status=` | Admin | Search and paginate |
| POST | `/employees` | Admin | Create the login and employee record together |
| GET | `/employees/:id` | Admin | Safe employee detail |
| PATCH | `/employees/:id` | Admin | Partial update |
| GET | `/employees/:id/bank` | Admin | Audited bank reveal |
| GET | `/employees/me` | Self | Own safe employee profile |
| PATCH | `/employees/me` | Self | Update own contact fields only |

`/employees/me` is registered before `/employees/:id`. `:id` must be a 24-character hex
ObjectId; anything else returns `422 VALIDATION_ERROR`.

### Create

`POST /employees` creates a `users` row and an `employees` row in one transaction. The new
account always gets role `user` and `mustChangePassword: true`.

```json
{
  "email": "juan@example.com",
  "password": "temporary-1234",
  "employeeNo": "EMP-0001",
  "firstName": "Juan",
  "middleName": "Santos",
  "lastName": "Dela Cruz",
  "department": "Finance",
  "position": "Payroll Officer",
  "employmentType": "full-time",
  "dateHired": "2026-01-15",
  "payType": "monthly",
  "baseRateMinor": 2600000,
  "schedule": {
    "workDays": ["mon", "tue", "wed", "thu", "fri"],
    "startTime": "08:00",
    "endTime": "17:00",
    "breakMinutes": 60,
    "hoursPerDay": 8,
    "nightShift": false
  },
  "contact": { "phone": "", "address": "" }
}
```

To link an existing account that has no employee profile, send `userId` instead of `email`
and `password`:

```json
{ "userId": "64b000000000000000000001", "employeeNo": "EMP-0001", "...": "other fields" }
```

Rules:

- `password` must be 12–128 characters.
- `password`, `email`, and `userId` are mutually exclusive by mode.
- `baseRateMinor` is a positive integer (centavos); a float returns `422`.
- `schedule.workDays` must contain at least one of `mon`…`sun`.
- Unknown keys (`role`, `status`, etc.) return `422`.
- Duplicate `email`, `employeeNo`, or `userId` returns `409 DUPLICATE`; the transaction leaves
  no orphaned user or employee row.

Response: `201` with the safe employee DTO.

### List and detail

Query parameters: `page` (default 1), `limit` (default 20, max 100), `q` (employee number,
first/last name, or an exact email), `status` (`active`, `inactive`, `terminated`). Results are
sorted by last name, then first name.

The safe DTO contains: `id`, `userId`, `email`, `employeeNo`, `firstName`, `middleName`,
`lastName`, `department`, `position`, `employmentType`, `dateHired` (`YYYY-MM-DD`), `payType`,
`baseRateMinor`, `schedule`, `contact`, `status`, `taxStatus`, `createdAt`, `updatedAt`.

### Update

`PATCH /employees/:id` accepts any of: `firstName`, `middleName`, `lastName`, `department`,
`position`, `employmentType`, `dateHired`, `payType`, `baseRateMinor`, `schedule`, `contact`,
`status`, `taxStatus`, `bank`, `effectiveFrom`.

- `email` is immutable here; sending it returns `422`.
- Salary (`payType` / `baseRateMinor`) applies immediately and writes
  `employee.salary.update` with `effectiveFrom = todayKey()`.
- A future `effectiveFrom` returns `422` until rate history exists.
- Setting `status` to `inactive` or `terminated` also sets the linked `user.isActive = false`.
  Reactivating the employee does not reactivate the login.
- Bank updates accept `bankName`, `accountName`, and optional `accountNumber`. Omitting
  `accountNumber` keeps the stored encrypted value.

### Bank reveal

`GET /employees/:id/bank` returns:

```json
{
  "success": true,
  "data": {
    "bankName": "BPI",
    "accountName": "Juan Dela Cruz",
    "accountNumber": "1234567890"
  }
}
```

The response is `Cache-Control: no-store`. Exactly one `employee.bank.reveal` audit row is
written with masked values. If no bank details exist, the route returns `404 NOT_FOUND`. A
decryption failure returns `500 BANK_DECRYPT_FAILED` without echoing ciphertext.

### Self profile

`GET /employees/me` resolves the employee from the authenticated user. An account with no
employee profile returns `404 NOT_FOUND`.

`PATCH /employees/me` accepts only:

```json
{ "contact": { "phone": "0917 555 0100", "address": "Manila" } }
```

Any other field (salary, position, status, bank) returns `422`.

## Attendance

Attendance returns minutes, never money. `date` is a `YYYY-MM-DD` business date. The server
computes `minutesWorked`, `lateMinutes`, `undertimeMinutes`, `overtimeMinutes`, and
`nightDiffMinutes`; clients must not infer them from times. Payroll consumes `approved` rows only.

### Employee self routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/attendance/me?from=&to=&page=&limit=` | Own attendance in a date range |
| POST | `/attendance/me` | Submit or resubmit a pending day |
| PATCH | `/attendance/me/:id` | Edit own pending day only |

`from`/`to` default to the current month and the range cannot exceed 366 days. An account with
no employee profile returns `404 NOT_FOUND`. Employee payloads cannot contain `employeeId`,
`dayType`, `dayMultiplier`, `status`, `source`, or `approvedBy` (`422` unknown field).

Submit body:

```json
{
  "date": "2026-12-01",
  "timeIn": "08:10",
  "timeOut": "18:00",
  "breakMinutes": 60,
  "isAbsent": false,
  "note": "Traffic"
}
```

- `isAbsent: true` requires omitted/`null` times and stores zero minutes.
- Otherwise both `timeIn` and `timeOut` are required.
- A future date returns `422` for employees; admins may enter one.
- `timeOut <= timeIn` is accepted only for a `nightShift` schedule.
- A pending row is updated in place; an approved or rejected row returns
  `409 INVALID_STATE`.

Response fields: `id`, `employeeId`, `date`, `timeIn`, `timeOut`, `breakMinutes`, `isAbsent`,
`minutesWorked`, `lateMinutes`, `undertimeMinutes`, `overtimeMinutes`, `nightDiffMinutes`,
`dayType`, `dayMultiplier`, `status`, `source`, `approvedBy`, `approvedAt`, `note`. Admin list
rows also include `employee: { id, employeeNo, name }`, so clients never need a client-side join
for employee names, plus `locked` and `lockedReason` when the containing period is closed or its
run is `calculated`, `approved`, or `paid`.

### Admin routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/attendance?date=&from=&to=&employeeId=&status=&page=&limit=` | Review attendance |
| POST | `/attendance` | Create an approved row |
| PATCH | `/attendance/:id` | Override and approve |
| PATCH | `/attendance/:id/approve` | Approve a pending/rejected row |
| PATCH | `/attendance/:id/reject` | Reject with `{ "note": "…" }` |

Admin create body is the employee submit body plus `employeeId` and optional `dayType` /
`dayMultiplier` (`>= 1`). With neither day field the server resolves the schedule/holiday day
type; explicit values are stored as given. It stores `source: admin`, `status: approved`, and the
caller as `approvedBy`/`approvedAt`. A duplicate employee/date returns `409 DUPLICATE`.

Admin override accepts the same partial fields plus `dayType` and `dayMultiplier` (`>= 1`),
recomputes minutes, sets the row to `approved`, and writes `attendance.override`. Approve and
reject write `attendance.approve` / `attendance.reject`; admin create writes
`attendance.create`. No-op transitions return `409 INVALID_STATE`. Rejected rows remain readable
and are excluded from payroll by status, not deletion.

## Settings and calendar

All settings routes are admin-only. Settings are effective-dated; `asOf` defaults to today and
is a `YYYY-MM-DD` business date.

| Method | Path | Purpose |
|---|---|---|
| GET | `/settings?asOf=` | Resolved values and versions |
| GET | `/settings/:key?asOf=` | One key with version history |
| PATCH | `/settings/:key` | Create or replace a version |
| GET | `/calendar/holidays?year=` | Holiday list for either role |

`GET /calendar/holidays` is authenticated for both administrators and employees. `year`
defaults to the current business year and must be between 2000 and 2100. Entries come from the
effective `holidays` setting and include the multiplier resolved from the same `dayMultipliers`
setting used by payroll:

```json
{
  "year": 2026,
  "holidays": [
    {
      "date": "2026-12-25",
      "name": "Christmas Day",
      "dayType": "regular_holiday",
      "dayMultiplier": 2
    }
  ]
}
```

This route is read-only. Holiday changes go through the admin-only `holidays` setting.

Update body:

```json
{ "value": 1.5, "effectiveFrom": "2027-01-01" }
```

- A future `effectiveFrom` closes the current window the day before and starts a new version.
- The same `effectiveFrom` as the open window replaces its value and increments `version`.
- Backdating before the open window starts returns `409 INVALID_STATE`.
- An invalid value for the key returns `422 VALIDATION_ERROR`.
- Each change writes `settings.update` with the old/new version and effective date.

Required keys: `payFrequency`, `dayMultipliers`, `overtimeMultiplier`, `nightDiffMultiplier`,
`sss`, `philhealth`, `hdmf`, `withholdingTax`, `holidays`. Seeded contribution and tax tables
are samples to be replaced by the employer's current tables.

## Pay periods

Admin only. Dates are `YYYY-MM-DD`; `payDate` is on or after `endDate`.

| Method | Path | Body / notes |
|---|---|---|
| GET | `/pay-periods?year=&status=` | Sorted `startDate desc` |
| POST | `/pay-periods` | `{ label, startDate, endDate, payDate }` |
| GET | `/pay-periods/:id` | — |
| PATCH | `/pay-periods/:id` | `{ payDate?, status? }` only |

Overlapping ranges and duplicate labels return `409 DUPLICATE`. A period can close only when it
has no run or its run is `paid`; otherwise `409 INVALID_STATE`. Dates cannot change after a run
exists, and closed periods cannot be reopened. Create/close write `payroll.period.create` and
`payroll.period.close`.

## Payroll runs

Admin only. A period has at most one run.

| Method | Path | Transition / notes |
|---|---|---|
| GET | `/payroll/runs?periodId=&status=&page=&limit=` | Includes period label and totals |
| POST | `/payroll/runs` | `{ periodId }` → `draft` |
| GET | `/payroll/runs/:runId` | Run, period, totals, `payslipCount`, `warningsCount` |
| POST | `/payroll/runs/:runId/calculate` | `draft`/`calculated` → `calculated` |
| POST | `/payroll/runs/:runId/approve` | `calculated` → `approved` |
| POST | `/payroll/runs/:runId/pay` | `approved` → `paid` |
| GET | `/payroll/runs/:runId/payslips?page=&limit=` | Admin payslip list |

Lifecycle rules:

- `draft → calculated → approved → paid`; no other transition is accepted.
- Calculate uses **approved attendance only**, resolves settings at the period end date, and
  includes active employees plus any employee with approved attendance in the period.
- Recalculate replaces all payslips in one transaction and does not double-apply adjustments.
- Approve and pay are transactional; approve requires at least one payslip and integer amounts.
- Approved payslips are immutable. Approve does not recalculate, and a later salary edit changes
  only future runs.
- Duplicate run, unknown period, and invalid state return `409 DUPLICATE` / `404` / `409
  INVALID_STATE`; recalculating approved or paid returns `409 PAYROLL_LOCKED`.
- Create/calculate/approve/pay write `payroll.create`, `payroll.calculate`, `payroll.approve`,
  and `payroll.pay`.

## Payroll adjustments

Admin only.

| Method | Path | Body |
|---|---|---|
| GET | `/payroll/adjustments?periodId=&employeeId=&page=&limit=` | — |
| POST | `/payroll/adjustments` | `{ employeeId, periodId, type, amountMinor, reason }` |
| PATCH | `/payroll/adjustments/:id/cancel` | — |

`type` is `allowance`, `bonus`, `deduction`, or `loan`; `amountMinor` is a positive integer.
Only `pending` adjustments can be cancelled. Create/cancel returns `409 PAYROLL_LOCKED` once the
period run is `calculated`, `approved`, or `paid`, and `409 INVALID_STATE` when the period is
closed. `status`, `createdBy`, and `_id` are never accepted from the body. Create/cancel write
`payroll.adjustment.create` / `payroll.adjustment.cancel`.

## Payslips

| Method | Path | Access |
|---|---|---|
| GET | `/payslips/me?page=&limit=` | Linked employee |
| GET | `/payslips/:id` | Owner or admin |
| GET | `/payslips/:id/pdf` | Owner or admin |
| GET | `/payslips?runId=&employeeId=&page=&limit=` | Admin |

Cross-employee access returns `404 NOT_FOUND`; unlinked accounts get `404` from `/me`. Amounts
are integer minor units. The response is a snapshot, not a live recalculation:

```json
{
  "id": "…",
  "employee": { "id": "…", "employeeNo": "EMP-0001", "name": "Juan Dela Cruz" },
  "period": { "label": "2026-12", "startDate": "2026-12-01", "endDate": "2026-12-31" },
  "runStatus": "approved",
  "earnings": [{ "code": "BASE_PAY", "label": "Basic pay", "amountMinor": 120000 }],
  "deductions": [{ "code": "SSS", "label": "SSS", "amountMinor": 25000 }],
  "grossMinor": 120000,
  "deductionsMinor": 25000,
  "netMinor": 95000,
  "warnings": [],
  "createdAt": "2026-12-02T00:00:00.000Z"
}
```

`GET /payslips/:id/pdf` streams `application/pdf` with
`Content-Disposition: attachment; filename="payslip-<periodLabel>-<employeeNo>.pdf"`. It renders
the stored snapshot only and never reads current salary or bank data. Errors before streaming use
the JSON envelope; a failure after streaming destroys the response.

## Audit log

Admin only and append-only. There are no update or delete routes.

| Method | Path | Purpose |
|---|---|---|
| GET | `/audit?actorId=&action=&entity=&from=&to=&page=&limit=` | Filtered, newest first |

Rows return `id`, `actor: { id, email }`, `action`, `entity`, `entityId`, `before`, `after`,
`ip`, `requestId`, `createdAt`. `from`/`to` are `YYYY-MM-DD` business dates. Bank reveal rows are
written with masked account values; decrypted numbers never enter the audit collection.

## Payroll locks

Attendance writes, settings effective in the period, and adjustment writes are rejected with
`409 PAYROLL_LOCKED` when the containing run is `calculated`, `approved`, or `paid`. A closed
period returns `409 INVALID_STATE` with `PERIOD_CLOSED` in the message. Reads remain available.
Unrelated dates with no period remain editable. The check and write happen in the same request;
MVP accepts the small race with a concurrent calculate.
