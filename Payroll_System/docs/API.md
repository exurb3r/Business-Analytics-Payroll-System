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
