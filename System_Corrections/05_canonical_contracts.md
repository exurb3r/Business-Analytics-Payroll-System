# 05 — Canonical Contracts

**This file is the build contract.** If code and this file disagree, fix one of them before continuing. If this file and `../mern-project-architecture-and-design.md` disagree, the Design Doc wins on architecture; this file wins on payroll math and data integrity, and the conflict must be resolved in both documents.

---

## 1. Stack and repository contract

| Layer | Decision |
|---|---|
| Language | Pure JavaScript, no TypeScript |
| Client | React + Vite, `.jsx` components, plain CSS/CSS Modules |
| Server | Node.js + Express 5, ES modules (`"type": "module"`) |
| Database | MongoDB + Mongoose |
| Auth | JWT access + refresh in httpOnly SameSite cookies |
| Validation | Schema middleware (Zod/Joi/express-validator) |
| Money | Integer minor units (centavos) |
| API | `/api`, JSON, `success/data/meta` / `success/error` envelopes |
| Tests | Vitest + Supertest; React Testing Library |

Target tree:

```text
payroll-system/
├── client/
├── server/
├── docs/
│   ├── API.md
│   ├── ROLES.md
│   └── PAYROLL-RULES.md
└── package.json
```

---

## 2. Domain model

### 2.1 `users` — login and role

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | PK |
| `email` | String | required, unique, lowercase, trimmed |
| `passwordHash` | String | required, `select: false` |
| `role` | String | enum `admin`, `user`; required |
| `isActive` | Boolean | default `true`; inactive users cannot authenticate |
| `mustChangePassword` | Boolean | default `true` for created accounts |
| `lastLoginAt` | Date | nullable |
| `tokenVersion` | Number | default 0; increment on logout/password change |
| `createdAt`, `updatedAt` | Date | automatic |

Invariants:

- No salary, bank, schedule, or `employeeId` field in `users`. The user-to-employee link is stored once, as `employees.userId`; DTOs resolve `employeeId` with an indexed lookup.
- Never accept `role` from a self-service or employee payload.
- The last active admin cannot be demoted or deactivated.

### 2.2 `employees` — HR and pay record

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | PK |
| `userId` | ObjectId | ref `users`, unique, required |
| `employeeNo` | String | required, unique, trimmed |
| `firstName`, `lastName` | String | required, trimmed |
| `middleName` | String | optional |
| `department` | String | required |
| `position` | String | required |
| `employmentType` | String | `full-time`, `part-time`, `contractual` |
| `dateHired` | Date | required |
| `payType` | String | `monthly`, `daily`, `hourly` |
| `baseRateMinor` | Number | integer > 0; monthly/daily/hourly per `payType` |
| `schedule.workDays` | [String] | `mon`…`sun`; at least 1 |
| `schedule.hoursPerDay` | Number | 1–24 |
| `schedule.startTime`, `endTime` | String | `HH:mm` |
| `schedule.breakMinutes` | Number | >= 0 |
| `schedule.nightShift` | Boolean | default false |
| `bank` | Object | encrypted fields; `select: false` |
| `status` | String | `active`, `inactive`, `terminated` |
| `taxStatus` | String | `single`, `married`, etc. (settings-driven) |
| `createdAt`, `updatedAt` | Date | automatic |

Invariants:

- `userId` and `employeeNo` are unique.
- `schedule.workDays` non-empty; `startTime` and `endTime` valid.
- Bank details never appear in list responses; reveal is a separate audited endpoint.
- Changing `payType`/`baseRateMinor` requires an audit entry and an effective date.

### 2.3 `attendance` — one row per employee-day

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | PK |
| `employeeId` | ObjectId | ref `employees`, required |
| `dateKey` | String | `YYYY-MM-DD`, Asia/Manila |
| `date` | Date | UTC midnight of `dateKey` |
| `timeIn`, `timeOut` | String | `HH:mm`; required unless `isAbsent` |
| `breakMinutes` | Number | default from schedule |
| `isAbsent` | Boolean | default false; if true, times are null |
| `minutesWorked` | Number | computed net minutes |
| `lateMinutes` | Number | >= 0 |
| `undertimeMinutes` | Number | >= 0 |
| `overtimeMinutes` | Number | >= 0 |
| `nightDiffMinutes` | Number | >= 0 |
| `dayType` | String | `regular`, `rest_day`, `special_working`, `special_non_working`, `regular_holiday` |
| `dayMultiplier` | Number | from settings/holiday source |
| `status` | String | `pending`, `approved`, `rejected` |
| `source` | String | `self`, `admin`, `import` |
| `approvedBy` | ObjectId | ref `users`, null until approved |
| `approvedAt` | Date | null until approved |
| `note` | String | optional |
| `createdAt`, `updatedAt` | Date | automatic |

Indexes:

```js
attendanceSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ dateKey: 1, status: 1 });
```

Invariants:

- One record per employee per date. Re-submission updates the pending row.
- Payroll uses **approved** rows only.
- Attendance stores minutes, not money. The calculator computes money.
- Rejected rows remain for audit but are excluded from payroll.
- Editing an approved row against a calculated/approved/paid run is blocked.

### 2.4 `payPeriods`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | PK |
| `label` | String | e.g. `2026-12` or `2026-12-A` |
| `startDate`, `endDate` | Date | inclusive |
| `payDate` | Date | required |
| `status` | String | `open`, `closed` |
| `createdBy` | ObjectId | admin |
| `createdAt`, `updatedAt` | Date | automatic |

Index: unique `(startDate, endDate)`.

### 2.5 `payrollRuns`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | PK |
| `periodId` | ObjectId | ref `payPeriods`, **unique** |
| `status` | String | `draft`, `calculated`, `approved`, `paid` |
| `totals.grossMinor` | Number | integer |
| `totals.deductionsMinor` | Number | integer |
| `totals.netMinor` | Number | integer |
| `totals.employeeCount` | Number | integer |
| `createdBy` | ObjectId | admin |
| `calculatedAt` | Date | nullable |
| `approvedBy` | ObjectId | nullable |
| `approvedAt` | Date | nullable |
| `paidAt` | Date | nullable |

Invariants:

- One run per period.
- Only `draft`/`calculated` can be recalculated.
- `approved`/`paid` are locked.

### 2.6 `payslips`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | PK |
| `runId` | ObjectId | ref `payrollRuns` |
| `employeeId` | ObjectId | ref `employees` |
| `periodId` | ObjectId | ref `payPeriods` |
| `earnings[]` | Array | `{ code, label, minutes?, rateMinor?, amountMinor }` |
| `deductions[]` | Array | `{ code, label, amountMinor }` |
| `grossMinor` | Number | integer |
| `netMinor` | Number | integer |
| `snapshot` | Object | pay type, rates, schedule, settings versions |
| `createdAt`, `updatedAt` | Date | automatic |

Index: unique `(runId, employeeId)`.

Invariants:

- Approved/paid payslips are immutable.
- The snapshot is the source for display/PDF; current employee data must not change it.
- Every amount is an integer minor unit.

### 2.7 `adjustments`

| Field | Type | Rules |
|---|---|---|
| `employeeId` | ObjectId | required |
| `periodId` | ObjectId | period it applies to |
| `type` | String | `allowance`, `bonus`, `deduction`, `loan` |
| `amountMinor` | Number | integer > 0 |
| `reason` | String | required |
| `createdBy` | ObjectId | admin |
| `status` | String | `pending`, `applied`, `cancelled` |

Rules:

- `allowance`/`bonus` add; `deduction`/`loan` subtract.
- An adjustment is applied once. Mark `applied` when included in a calculated run.
- Corrections after approval go to a later period or a reversal run.

### 2.8 `settings`

| Field | Type | Rules |
|---|---|---|
| `key` | String | `sss`, `philhealth`, `hdmf`, `withholdingTax`, `payFrequency`, `holidays`, … |
| `value` | Mixed | table/object/array |
| `effectiveFrom` | Date | required |
| `effectiveTo` | Date | nullable |
| `version` | Number | increment on change |
| `updatedBy` | ObjectId | admin |

Rules:

- Contribution/tax tables and holiday multipliers are data, not code.
- Resolve by period dates, not “current date”, so historical runs are reproducible.
- Store the resolved version in each payslip snapshot.

### 2.9 `auditLogs`

| Field | Type | Rules |
|---|---|---|
| `actorId` | ObjectId | required |
| `action` | String | e.g. `employee.salary.update`, `payroll.approve` |
| `entity` | String | collection/module |
| `entityId` | ObjectId | target |
| `before`, `after` | Mixed | redacted where required |
| `ip` | String | request IP |
| `requestId` | String | correlation id |
| `createdAt` | Date | automatic |

Rules:

- Append-only; no update/delete API.
- Application logs must not contain salary, passwords, tokens, or full bodies.
- Audit detail is the controlled exception for salary changes; audit reads are admin-only; bank values are masked.

---

## 3. Identity, roles, and permissions

### 3.1 Constants

```js
export const ROLES = Object.freeze({
  ADMIN: 'admin',
  USER: 'user',
});

export const ALL_ROLES = Object.values(ROLES);
```

No numeric roles. No `superadmin` in the MVP.

### 3.2 Permission matrix

| Action | Admin | User (Employee) |
|---|:---:|:---:|
| Log in, refresh, log out | ✓ | ✓ |
| Change own password | ✓ | ✓ |
| View/edit own contact profile | ✓ | ✓ |
| View all users, create accounts, change roles/status | ✓ | ✗ |
| Create/edit/deactivate employees | ✓ | ✗ |
| Edit salary, position, bank | ✓ | ✗ |
| Submit own attendance | ✓ (if linked) | ✓ |
| Approve/reject/override attendance | ✓ | ✗ |
| View all attendance | ✓ | own only |
| Create/close pay periods | ✓ | ✗ |
| Create/calculate/approve/pay payroll runs | ✓ | ✗ |
| View all payslips | ✓ | own only |
| Download own payslip | ✓ | ✓ |
| Manage settings/tax/contributions | ✓ | ✗ |
| View audit logs | ✓ | ✗ |
| Admin dashboard | ✓ | ✗ |
| Employee dashboard | ✓ (own) | ✓ (own) |

### 3.3 Enforcement

- Route: `authenticate` → `authorize(...roles)`.
- Service: ownership check. Employee routes derive `employeeId` from `req.user`, never from the body/query.
- Cross-employee access returns `404` (preferred) or `403`.
- Client guards hide UI only.
- Last active admin guard on role/status changes.

---

## 4. Money contract

### 4.1 Units

- All stored and API money values are **integers in centavos**.
- Names end in `Minor`: `baseRateMinor`, `grossMinor`, `netMinor`, `amountMinor`.
- A peso value `₱1,234.56` is `123456`.
- Never send `1234.56` for money.
- Validate `Number.isSafeInteger(value) && value >= 0` for amounts; `baseRateMinor > 0`.

### 4.2 Parsing and formatting

```js
// shared/utils/money.js
export function toMinor(input) {
  if (typeof input === 'number') return Math.round(input * 100);
  const normalized = String(input).replace(/[₱,\s]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) throw new Error('Invalid money value');
  return Math.round(Number(normalized) * 100);
}

export function fromMinor(minor) {
  return (minor / 100).toFixed(2);
}
```

Client display:

```js
export const formatCurrency = (minor) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
    .format(Number(minor || 0) / 100);
```

### 4.3 Rounding

- Compute a line, round half-up to the nearest centavo (`Math.round`), then sum rounded lines.
- Do not round intermediate `perMinute` values; keep the rational and round the line.
- Clamp negative day pay/net pay at zero and record a warning; never store a negative net.
- Store the rounded value; do not re-round on read.

---

## 5. Date and time contract

- Business timezone: `Asia/Manila` (UTC+8, no DST).
- Business date key: `YYYY-MM-DD` string (`dateKey`).
- `date` field: UTC midnight of `dateKey` for range queries/sorting.
- Times: `HH:mm`, 24-hour, no timezone suffix.
- Period boundaries are inclusive: `startDate`/`endDate` and `dateKey >= startKey && dateKey <= endKey`.
- Overnight: only when `schedule.nightShift === true` and `timeOut <= timeIn`; add 1440 minutes.
- Never mix `new Date('YYYY-MM-DD')` (UTC) with local `T23:59:59`. Query `dateKey`.
- Timestamps (`createdAt`, `updatedAt`, `approvedAt`) are UTC.

Helpers:

```js
todayKey()                 // '2026-12-01' in Asia/Manila
dateKeyOf(date)            // 'YYYY-MM-DD'
utcMidnight(dateKey)       // Date at 00:00Z
periodKeyOf(dateKey)       // '2026-12'
assertDateKey(value)       // throws on invalid/real-date failure
```

---

## 6. Attendance contract

### 6.1 Input

```json
{
  "date": "2026-12-01",
  "timeIn": "08:10",
  "timeOut": "18:00",
  "breakMinutes": 60,
  "isAbsent": false,
  "note": ""
}
```

Admin create also includes `employeeId`. Employee create derives it from `req.user.employeeId`.

### 6.2 Validation

- `date` matches `^\d{4}-\d{2}-\d{2}$` and is a real date.
- `timeIn`/`timeOut` match `^([01]\d|2[0-3]):[0-5]\d$`.
- If `isAbsent: true`, `timeIn`/`timeOut` must be `null`, and the record pays 0.
- If `isAbsent: false`, both times are required.
- `breakMinutes` integer 0..(shift span).
- `timeOut <= timeIn` is allowed only for `nightShift`; otherwise `422`.
- Cannot submit a future date beyond today unless admin.
- Unique `(employeeId, dateKey)`.

### 6.3 Status workflow

```text
employee submit → pending
admin approve   → approved (approvedBy, approvedAt)
admin reject    → rejected (note required)
admin create    → approved (source: admin, audited)
admin override  → approved with audit before/after
```

Rules:

- Employee can edit/delete only `pending` own records.
- Admin can correct, approve, or reject.
- Payroll counts `approved` only.
- If the period has a run in `calculated`, `approved`, or `paid`, attendance changes for that period are blocked with `409 PAYROLL_LOCKED`.
- Rejected/absent rows remain visible but contribute 0.

### 6.4 Minute derivation

Inputs: scheduled `startTime`, `endTime`, `breakMinutes`, actual `timeIn`, `timeOut`, `breakMinutes`, `nightShift`.

```text
toMin('HH:mm') = hh*60 + mm
if overnight (nightShift && out <= in): out += 1440

scheduledSpan    = schedOut - schedIn            (+1440 if scheduled overnight)
scheduledWork    = max(0, scheduledSpan - schedBreak)
actualSpan       = actualOut - actualIn
minutesWorked    = max(0, actualSpan - actualBreak)

lateMinutes      = max(0, actualIn - schedIn)
undertimeMinutes = max(0, schedOut - actualOut)
rawOvertime      = max(0, actualOut - schedOut)
breakOverrun     = max(0, actualBreak - schedBreak)
overtimeMinutes  = max(0, rawOvertime - breakOverrun)
nightDiffMinutes = overlap([actualIn, actualOut], [22:00, 06:00]) across midnight
```

`late`, `undertime`, and `overtime` must not double-count the same minutes. A late arrival that stays late does not create overtime; break overrun reduces overtime before deduction.

---

## 7. Payroll contract

### 7.1 Pay types and rates

```text
monthlyWorkDays = workDaysPerWeek × 52 / 12        // 21.6667 for 5 days

monthlyRateMinor =
  payType monthly: baseRateMinor
  payType daily:   round(baseRateMinor × monthlyWorkDays)
  payType hourly:  round(baseRateMinor × hoursPerDay × monthlyWorkDays)

dailyRateMinor  = round(monthlyRateMinor / monthlyWorkDays)
hourlyRateMinor = round(dailyRateMinor / hoursPerDay)
perMinute       = dailyRateMinor / (hoursPerDay × 60)   // keep rational; round each line
```

`workDaysPerWeek = employee.schedule.workDays.length` (1–7).

### 7.2 Day multipliers

| Day type | Multiplier |
|---|---:|
| `regular` | 1.00 |
| `rest_day` | 1.30 |
| `special_working` | 1.00 |
| `special_non_working` | 1.30 |
| `regular_holiday` | 2.00 |

Multipliers come from `settings`/holiday data, effective-dated. Do not hard-code them in the calculator; pass them in.

### 7.3 Day pay

For each approved attendance row:

```text
if isAbsent or status != approved: dayEarnings = 0

baseMinor      = round(dailyRateMinor)                            // one regular day
premiumMinor   = round(dailyRateMinor × (dayMultiplier − 1))      // holiday/rest premium
overtimeMinor  = round(overtimeMinutes × perMinute × overtimeMultiplier)  // 1.25 default
nightDiffMinor = round(nightDiffMinutes × perMinute × nightDiffMultiplier) // 0.10 default
lateMinor      = round(lateMinutes × perMinute)
undertimeMinor = round(undertimeMinutes × perMinute)

dayEarnings      = baseMinor + premiumMinor + overtimeMinor + nightDiffMinor
dayNetPreview    = max(0, dayEarnings − lateMinor − undertimeMinor)
```

Important:

- `BASE_PAY` is the regular day value; `HOLIDAY_PREMIUM` is the extra multiplier amount. Their sum is the day's gross; do not add the multiplier twice.
- Overtime is computed once. It is not embedded in `baseMinor`.
- A holiday is not a second full day wage on top of a monthly salary. It is a multiplier/premium on the day actually worked.
- Absence pays 0. Do not start from a full monthly salary and subtract absences.
- `lateMinor` and `undertimeMinor` are **deductions** from gross, not negative earnings. They also reduce the taxable gross.

### 7.4 Period gross and taxable gross

```text
periodEarnings  = Σ dayEarnings for approved attendance in the period
additions       = Σ allowance + bonus adjustments (applied to this period)
grossMinor      = max(0, periodEarnings + additions)

attendanceDeductionsMinor = Σ lateMinor + undertimeMinor
taxableGrossMinor         = max(0, grossMinor − attendanceDeductionsMinor)

loansAndOtherDeductionsMinor = Σ loan + deduction adjustments
```

Only active employees with a payslip for the run are included. An employee with no approved attendance gets a zero-pay payslip with a warning; this is visible, not hidden. `grossMinor` is the payslip gross before attendance/statutory deductions; `netMinor` is after all deductions.

### 7.5 Contributions and tax

Contributions and tax tables are settings values. Monthlyize the taxable gross:

```text
periodsPerMonth     = settings.payFrequency.periodsPerMonth   // 1 monthly, 2 semi-monthly, 4.333 weekly
monthlyEquivalent   = round(taxableGrossMinor × periodsPerMonth)

sssMonthly          = sssTable(monthlyEquivalent)
philHealthMonthly   = round(clamp(monthlyEquivalent, floor, ceiling) × rate × employeeShare)
hdmfMonthly         = min(round(clamp(monthlyEquivalent, 0, ceiling) × rate), maxEmployee)

taxableMonthly      = max(0, monthlyEquivalent − sssMonthly − philHealthMonthly − hdmfMonthly)
taxMonthly          = taxTable(taxableMonthly)

sssMinor            = round(sssMonthly / periodsPerMonth)
philHealthMinor     = round(philHealthMonthly / periodsPerMonth)
hdmfMinor           = round(hdmfMonthly / periodsPerMonth)
taxMinor            = round(taxMonthly / periodsPerMonth)
```

Net:

```text
netMinor = max(0,
  grossMinor
  − attendanceDeductionsMinor
  − sssMinor − philHealthMinor − hdmfMinor − taxMinor
  − loansAndOtherDeductionsMinor
)
```

Rules:

- Tax is computed **after** mandatory contributions.
- Late/undertime reduce the taxable gross; loans and other deductions do not.
- Use effective-dated tables; a historical run uses the table effective for its period.
- Record the table versions in the payslip snapshot.
- Sample tables are policy inputs, not legal advice. Replace with the employer's current tables.

Reference tax table (monthly, sample effective 2026-01-01):

```text
≤ 20,833          → 0
≤ 33,332          → (x − 20,833) × 0.15
≤ 66,666          → 1,875 + (x − 33,333) × 0.20
≤ 166,666         → 8,541.80 + (x − 66,667) × 0.25
≤ 666,666         → 33,541.80 + (x − 166,667) × 0.30
> 666,666         → 183,541.80 + (x − 666,667) × 0.35
```

(Values in pesos; store as minor units in settings.)

### 7.6 Payslip lines

Recommended earnings codes:

- `BASE_PAY` — regular day pay (`dailyRate × days`).
- `HOLIDAY_PREMIUM` — `dailyRate × (multiplier−1) × days`.
- `OVERTIME` — OT minutes × rate × 1.25.
- `NIGHT_DIFF` — ND minutes × rate × 0.10.
- `ALLOWANCE` / `BONUS` — adjustments.

Deduction codes:

- `LATE`, `UNDERTIME` — deductions from gross; they also reduce taxable gross.
- `SSS`, `PHILHEALTH`, `HDMF`, `WITHHOLDING_TAX`.
- `LOAN`, `OTHER_DEDUCTION`.
- `ABSENCE` is **not** a deduction line: an absent day pays 0, so adding an absence deduction would double-count it.

`grossMinor` equals the sum of earnings. `netMinor` equals gross minus deductions. The client never recomputes these.

### 7.7 Run lifecycle

```text
draft
  → calculate → calculated
  → approve   → approved   (transaction: run + payslips frozen + audit)
  → pay       → paid       (locked)
```

Rules:

- One run per period (unique index).
- `calculate` only from `draft`/`calculated`.
- `approve` only from `calculated`.
- `pay` only from `approved`.
- Recalculate after approval → `409 PAYROLL_LOCKED`.
- Attendance changes on a calculated/approved/paid period → `409 PAYROLL_LOCKED`.
- Corrections: new adjustment in the next period, or a reversal run. Never edit an approved payslip.
- Approval is transactional. If payslip creation fails, the run stays `calculated`.

### 7.8 Worked example (test fixture)

```text
baseRateMinor = 2_600_000        // ₱26,000.00 monthly
workDaysPerWeek = 5
monthlyWorkDays = 21.6667
dailyRateMinor = 120_000         // ₱1,200.00
hoursPerDay = 8; scheduled break = 60
scheduled 08:00–17:00
actual 08:10–18:00, break 60

lateMinutes = 10
overtimeMinutes = 60
perMinute = 120_000 / 480 = 250
lateMinor = 2_500
overtimeMinor = round(60 × 250 × 1.25) = 18_750

grossMinor = base 120_000 + overtime 18_750 = 138_750   // ₱1,387.50
attendanceDeductionsMinor = late 2_500
dayNetPreview / net before statutory = 138_750 − 2_500 = 136_250   // ₱1,362.50
```

The prototype produced three different values for this case. The calculator must produce `grossMinor = 138750`, `lateMinor = 2500`, and `net before statutory = 136250`.

---

## 8. API conventions

### 8.1 Base and format

- Base: `/api`
- Content: `application/json; charset=utf-8`
- Auth: httpOnly cookies (`ba_access`, `ba_refresh`) by default. If a bearer token is supported for tooling, it is additive, never the only browser path.
- CORS: explicit origins, `credentials: true`.
- CSRF: SameSite=Lax plus an `Origin` check on state-changing requests; add a CSRF token if cross-site cookies are ever enabled.

### 8.2 Success envelope

```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 84, "totalPages": 5 }
}
```

- `meta` only for lists.
- `data` is `null` for actions with no payload.
- `201` for create, `200` for read/update/action, `204` only if you also return no envelope (prefer `200` + envelope).

### 8.3 Error envelope

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "date", "message": "must be YYYY-MM-DD" }]
  }
}
```

- No stack traces, Mongoose internals, or secrets in production.
- `401` not logged in / invalid token; `403` logged in but not allowed; `404` not found or ownership hidden; `409` state conflict; `422` validation; `429` rate limit; `500` unexpected.

### 8.4 Pagination and sorting

- `page` default 1, `limit` default 20, max 100.
- `meta.total`, `meta.totalPages`.
- Sort whitelist per module; default deterministic (`createdAt desc` or `dateKey desc`).
- Empty list is `200` with `[]`, never `404`.

### 8.5 Error codes

| Code | HTTP | Meaning |
|---|---:|---|
| `UNAUTHENTICATED` | 401 | No/invalid session |
| `TOKEN_EXPIRED` | 401 | Access/refresh expired |
| `INVALID_CREDENTIALS` | 401 | Generic login failure |
| `FORBIDDEN` | 403 | Wrong role |
| `NOT_FOUND` | 404 | Missing or hidden resource |
| `VALIDATION_ERROR` | 422 | Schema/field failure |
| `DUPLICATE` | 409 | Unique key conflict |
| `PAYROLL_LOCKED` | 409 | Approved/paid period |
| `INVALID_STATE` | 409 | Illegal lifecycle transition |
| `LAST_ADMIN` | 409 | Would remove the final admin |
| `RATE_LIMITED` | 429 | Too many attempts |
| `INTERNAL_ERROR` | 500 | Unexpected |

---

## 9. Endpoint catalog

All routes are under `/api`. `A` = admin, `U` = user (employee), `Auth` = any logged-in user.

### 9.1 Auth

| Method | Path | Access | Body / notes |
|---|---|---|---|
| POST | `/auth/login` | Public | `{ email, password }`; sets cookies |
| POST | `/auth/refresh` | Public + refresh cookie | rotates cookies |
| POST | `/auth/logout` | Auth | increments `tokenVersion`, clears cookies |
| GET | `/users/me` | Auth | current user + `employeeId` |
| PATCH | `/users/me` | Auth | own contact fields |
| PATCH | `/users/me/password` | Auth | `{ currentPassword, newPassword }` |

`POST /auth/login` response:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "…",
      "email": "admin@example.com",
      "role": "admin",
      "employeeId": null,
      "mustChangePassword": false
    }
  }
}
```

### 9.2 Users (admin)

| Method | Path | Body |
|---|---|---|
| GET | `/users?page=&limit=&q=&role=&isActive=` | — |
| POST | `/users` | `{ email, password?, role }`; link an employee with `employees.userId`, never here |
| PATCH | `/users/:id/role` | `{ role }` |
| PATCH | `/users/:id/status` | `{ isActive }` |

### 9.3 Employees (admin)

| Method | Path | Body |
|---|---|---|
| GET | `/employees?page=&limit=&q=&status=` | — |
| POST | `/employees` | employee payload |
| GET | `/employees/:id` | — |
| PATCH | `/employees/:id` | partial payload |
| GET | `/employees/:id/bank` | audited reveal |

Create payload:

```json
{
  "email": "juan@example.com",
  "employeeNo": "EMP-0001",
  "firstName": "Juan",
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
  }
}
```

### 9.4 Attendance

| Method | Path | Access | Body |
|---|---|---|---|
| GET | `/attendance/me?from=&to=` | U | — |
| POST | `/attendance/me` | U | `{ date, timeIn, timeOut, breakMinutes, isAbsent, note }` |
| PATCH | `/attendance/me/:id` | U (pending only) | partial |
| GET | `/attendance?date=&from=&to=&employeeId=&status=&page=&limit=` | A | — |
| POST | `/attendance` | A | employeeId + attendance body (+ optional `dayType`, `dayMultiplier`); creates approved |
| PATCH | `/attendance/:id` | A | override; audited |
| PATCH | `/attendance/:id/approve` | A | — |
| PATCH | `/attendance/:id/reject` | A | `{ note }` |

### 9.5 Pay periods (admin)

| Method | Path | Body |
|---|---|---|
| GET | `/pay-periods?year=&status=` | — |
| POST | `/pay-periods` | `{ label, startDate, endDate, payDate }` |
| GET | `/pay-periods/:id` | — |
| PATCH | `/pay-periods/:id` | `{ payDate?, status? }` |

### 9.6 Payroll runs (admin)

| Method | Path | Body / notes |
|---|---|---|
| GET | `/payroll/runs?periodId=&status=&page=&limit=` | — |
| POST | `/payroll/runs` | `{ periodId }` → draft |
| GET | `/payroll/runs/:runId` | run + totals |
| POST | `/payroll/runs/:runId/calculate` | → calculated |
| POST | `/payroll/runs/:runId/approve` | → approved; transactional |
| POST | `/payroll/runs/:runId/pay` | → paid; locked |
| GET | `/payroll/runs/:runId/payslips?page=&limit=` | — |

Adjustments:

| Method | Path | Body |
|---|---|---|
| GET | `/payroll/adjustments?periodId=&employeeId=` | — |
| POST | `/payroll/adjustments` | `{ employeeId, periodId, type, amountMinor, reason }` |
| PATCH | `/payroll/adjustments/:id/cancel` | — |

### 9.7 Payslips

| Method | Path | Access |
|---|---|---|
| GET | `/payslips/me?page=&limit=` | U |
| GET | `/payslips/:id` | owner or A |
| GET | `/payslips/:id/pdf` | owner or A |
| GET | `/payslips?runId=&employeeId=&page=&limit=` | A |

Payslip response (shape):

```json
{
  "success": true,
  "data": {
    "id": "…",
    "period": { "label": "2026-12", "startDate": "2026-12-01", "endDate": "2026-12-31" },
    "status": "approved",
    "earnings": [
      { "code": "BASE_PAY", "label": "Basic pay", "amountMinor": 2400000 },
      { "code": "OVERTIME", "label": "Overtime", "minutes": 60, "amountMinor": 18750 }
    ],
    "deductions": [
      { "code": "SSS", "label": "SSS", "amountMinor": 112500 },
      { "code": "WITHHOLDING_TAX", "label": "Withholding tax", "amountMinor": 0 }
    ],
    "grossMinor": 2418750,
    "netMinor": 2306250,
    "employee": { "id": "…", "employeeNo": "EMP-0001", "name": "Juan Dela Cruz" }
  }
}
```

### 9.8 Settings and holidays (admin)

| Method | Path | Body |
|---|---|---|
| GET | `/settings?asOf=YYYY-MM-DD` | — |
| GET | `/settings/:key?asOf=YYYY-MM-DD` | — |
| PATCH | `/settings/:key` | `{ value, effectiveFrom }` |
| GET | `/calendar/holidays?year=` | Auth | — |

### 9.9 Audit (admin)

| Method | Path |
|---|---|
| GET | `/audit-logs?actorId=&entity=&entityId=&action=&from=&to=&page=&limit=` |

### 9.10 Dashboard

| Method | Path | Access |
|---|---|---|
| GET | `/dashboard/admin?date=YYYY-MM-DD` | A |
| GET | `/dashboard/me` | U |

Admin dashboard data:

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
  "upcomingPayDate": "2026-12-30",
  "monthToDate": { "approvedDays": 18, "overtimeMinutes": 240 },
  "recentAudit": []
}
```

Employee dashboard data: latest payslip summary (`id`, `period.label`, `period.startDate`,
`period.endDate`, `netMinor`, `runStatus`), own `attendanceThisMonth` (`presentDays`,
`lateDays`, `overtimeMinutes`, `pendingCount`), and `nextPayDate` (or `null`).

### 9.11 Health

| Method | Path | Access |
|---|---|---|
| GET | `/health` | Public |

---

## 10. Environment contract

### 10.1 Server

```dotenv
NODE_ENV=development
PORT=3500
MONGODB_URI=mongodb://127.0.0.1:27017/payroll
ACCESS_TOKEN_SECRET=<64+ random chars>
REFRESH_TOKEN_SECRET=<different 64+ random chars>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d
CORS_ORIGINS=http://localhost:5173
COOKIE_SECURE=false
BCRYPT_ROUNDS=12
BANK_ENCRYPTION_KEY=<32-byte base64/hex key>
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<temporary strong password>
```

Rules:

- Validate at boot; fail fast.
- Never commit `.env`; commit `.env.example`.
- Access and refresh secrets must differ.
- `COOKIE_SECURE=true` in production.
- `BANK_ENCRYPTION_KEY` is required before any bank field is written; a seed-only local server may start without it.
- Rotate secrets on a schedule; rotating invalidates sessions.

### 10.2 Client

```dotenv
VITE_API_BASE_URL=http://localhost:3500/api
```

Only `VITE_*` variables are exposed to the browser. Never put secrets there.

### 10.3 Root scripts (suggested)

```json
{
  "scripts": {
    "dev": "concurrently \"npm --prefix server run dev\" \"npm --prefix client run dev\"",
    "test": "npm --prefix server test && npm --prefix client test",
    "build": "npm --prefix client run build"
  }
}
```

---

## 11. Frontend route contract

| Path | Access | Page |
|---|---|---|
| `/login` | Public | Login |
| `/change-password` | Auth | Change password |
| `/` | Auth | Redirect to `/dashboard` |
| `/dashboard` | Auth | Role-based redirect/dashboard |
| `/profile` | Auth | Own profile |
| `/attendance` | U | My attendance |
| `/payslips` | U | My payslips |
| `/payslips/:id` | Owner or admin | Payslip detail |
| `/holidays` | Auth | Holidays |
| `/admin/dashboard` | A | Admin dashboard |
| `/admin/users` | A | Users/roles |
| `/admin/employees` | A | Employees |
| `/admin/employees/new` | A | Create employee |
| `/admin/employees/:id` | A | Employee detail |
| `/admin/employees/:id/edit` | A | Employee edit |
| `/admin/attendance` | A | Attendance review |
| `/admin/pay-periods` | A | Pay periods |
| `/admin/payroll` | A | Payroll runs |
| `/admin/payroll/:runId` | A | Run details/payslips |
| `/admin/payslips` | A | All payslips |
| `/admin/settings` | A | Settings/tables |
| `/admin/audit` | A | Audit logs |
| `/unauthorized` | Auth | 403 |
| `*` | — | 404 |

Rules:

- `/` redirects; unknown routes render 404.
- Route params are opaque IDs (`runId`, `payslipId`, `employeeId`), never display labels.
- Navigation items and guards share `config/navigation.js`.
- Admin routes are never rendered for `user`; direct URL access renders 403.

---

## 12. Status derivation contract

### 12.1 Attendance

One helper, used by every screen:

```js
export function deriveAttendanceStatus(record) {
  if (record.status === 'rejected') return { key: 'rejected', label: 'Rejected' };
  if (record.status === 'pending') return { key: 'pending', label: 'Pending' };
  if (record.isAbsent) return { key: 'absent', label: 'Absent' };

  const flags = [];
  if (record.lateMinutes > 0) flags.push('Late');
  if (record.undertimeMinutes > 0) flags.push('Undertime');
  if (record.overtimeMinutes > 0) flags.push('Overtime');
  if (record.nightDiffMinutes > 0) flags.push('Night diff');
  if (flags.length === 0) flags.push('On time');

  return { key: 'approved', label: 'Approved', flags };
}
```

- Multiple flags are rendered as multiple badges. No precedence contest.
- The server returns minutes; the client does not infer flags from times.

### 12.2 Payroll

| Status | Label | Next action |
|---|---|---|
| `draft` | Draft | Calculate |
| `calculated` | Calculated | Approve |
| `approved` | Approved | Mark paid |
| `paid` | Paid | None (locked) |

---

## 13. Invariants (must be enforced in code + tests)

1. One `users` row per email; one `employees` row per `userId` and `employeeNo`.
2. One `attendance` row per `(employeeId, dateKey)`.
3. One `payrollRun` per `periodId`; one `payslip` per `(runId, employeeId)`.
4. Every stored/returned money value is an integer minor unit.
5. Only approved attendance contributes to payroll.
6. One calculator computes money; no controller, model, page, or component duplicates it.
7. Tax is computed after SSS, PhilHealth, and HDMF.
8. Approved/paid payslips are immutable.
9. No public signup; no role from request body; no last-admin removal.
10. No `passwordHash`, bank details, or tokens in default responses.
11. Sensitive actions write an audit row.
12. Every list has loading, empty, error, and forbidden states in the client.
13. Every protected route has 401/403/200/cross-employee tests.
14. Application logs contain no secrets, passwords, tokens, or salary amounts.
15. Business dates use `dateKey`; queries never mix UTC and local midnight.

---

## 14. Decision log

| Decision | Choice | Reason |
|---|---|---|
| API prefix | `/api` | Design Doc examples; versioning is not required for MVP |
| Roles | `admin`, `user` strings | Design Doc; removes magic numbers |
| Money | Integer minor units | Design Doc; prevents float drift |
| Pay frequency | Monthly default, configurable | Simplest MVP; calculator supports period monthlyization |
| Daily rate | `monthlyRate / (workDaysPerWeek×52/12)` | One formula; annualized work weeks |
| Overtime | 1.25×, approved attendance only | Common PH rule; data-driven multiplier |
| Night diff | 10%, 22:00–06:00 overlap | Common PH rule; computed from actual times |
| Holiday pay | Multiplier/premium on the day | Prevents full-month + holiday double pay |
| Absence | Zero day pay; no full-month base | Fixes partial-month full-pay defect |
| Tax timing | After mandatory contributions | Correct taxable base |
| Contributions | Effective-dated settings | Design Doc: rates are data |
| Payroll lifecycle | draft → calculated → approved → paid | Design Doc |
| Payslips | Immutable snapshots | Design Doc |
| Corrections | Future adjustment/reversal | Preserves history |
| Auth | httpOnly cookies + refresh rotation | Design Doc; XSS-resistant |
| Session expiry | Refresh once, then login with `next` | Prevents blank screens |
| Bank data | Encrypted + `select:false` + audited reveal | Design Doc security checklist |
| UI | Retro/editorial tokens | Design Doc visual direction |
| Icons | Line icons, no emoji | Design Doc |
| Tests | Calculator + permission matrix + flows | Design Doc architecture notes |
