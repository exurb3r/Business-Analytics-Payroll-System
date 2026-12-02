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
`DUPLICATE` (409), `VALIDATION_ERROR` (422), `BANK_DECRYPT_FAILED` (500).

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
`dayType`, `dayMultiplier`, `status`, `source`, `approvedBy`, `approvedAt`, `note`.

### Admin routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/attendance?date=&from=&to=&employeeId=&status=&page=&limit=` | Review attendance |
| POST | `/attendance` | Create an approved row |
| PATCH | `/attendance/:id` | Override and approve |
| PATCH | `/attendance/:id/approve` | Approve a pending/rejected row |
| PATCH | `/attendance/:id/reject` | Reject with `{ "note": "…" }` |

Admin create body is the employee submit body plus `employeeId`. It stores `source: admin`,
`status: approved`, and the caller as `approvedBy`/`approvedAt`. A duplicate employee/date
returns `409 DUPLICATE`.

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
| GET | `/calendar/holidays?year=` | Authenticated holiday list |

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
