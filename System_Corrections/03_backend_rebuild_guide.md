# 03 — Backend Rebuild Guide (design-doc aligned)

**Applies to:** the new `server/` folder described in `../mern-project-architecture-and-design.md`.

**Do not apply this to** `Business Analytics Prototype/Backend_and_Database/`. That folder is CommonJS prototype code and is archived as evidence. The prototype-patch version of this guide is in `archive/03_backend_fix_guide.prototype.md`.

**Reference code:** `07_reference_fixes/server/`. Read the file header before copying.

---

## Conventions

- ES modules (`"type": "module"`), `.js` files.
- Feature layout: `server/src/modules/<feature>/`.
- API base: `/api`.
- Response envelope:
  - Success: `{ "success": true, "data": ..., "meta": { ... } }`
  - Failure: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`
- Roles: string constants `admin`, `user`.
- Money: **integer minor units** (centavos). Never store floats.
- Dates: business date key `YYYY-MM-DD` in `Asia/Manila`; timestamps in UTC.
- Validation: schema middleware before the controller.
- Controllers: HTTP only. Services: rules and transactions. Models: persistence.

---

## B0 — Scaffold and safety net

**Why:** the rebuild must start from a clean structure, not by copying prototype folders.

1. Create the target tree:

```text
server/
├── src/
│   ├── config/          # env.js, database.js
│   ├── modules/         # auth, users, employees, attendance, payroll, payslips, settings, audit
│   ├── middleware/      # authenticate, authorize, validate, error
│   ├── shared/          # constants, errors, utils
│   ├── scripts/         # seed-admin.js
│   ├── app.js
│   └── server.js
├── tests/
├── .env.example
├── package.json
└── README.md
```

2. `server/package.json`:

```json
{
  "name": "payroll-server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "node --watch src/server.js",
    "start": "node src/server.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "seed:admin": "node src/scripts/seed-admin.js"
  },
  "dependencies": {
    "bcrypt": "^6.0.0",
    "cookie-parser": "^1.4.7",
    "cors": "^2.8.5",
    "dotenv": "^17.2.4",
    "express": "^5.2.1",
    "express-rate-limit": "^8.0.0",
    "helmet": "^8.0.0",
    "jsonwebtoken": "^9.0.3",
    "mongoose": "^9.2.0",
    "pdfkit": "^0.17.0",
    "zod": "^4.0.0"
  },
  "devDependencies": {
    "supertest": "^7.0.0",
    "vitest": "^3.0.0"
  }
}
```

3. Add `server/.env.example` exactly as in `07_reference_fixes/server/.env.example`.

4. `git tag pre-rebuild` before the first commit. Keep the prototype branch/tag for reference.

**Verify:** `cd server && npm install && node --check src/server.js` succeeds; `.env` is ignored.

---

## B1 — Shared primitives

### B1.1 Roles and statuses

Create `src/shared/constants/roles.js`:

```js
export const ROLES = Object.freeze({
  ADMIN: 'admin',
  USER: 'user',
});

export const ALL_ROLES = Object.values(ROLES);
```

Create `src/shared/constants/payrollStatus.js`:

```js
export const PAYROLL_STATUS = Object.freeze({
  DRAFT: 'draft',
  CALCULATED: 'calculated',
  APPROVED: 'approved',
  PAID: 'paid',
});

export const EDITABLE_PAYROLL_STATUSES = [PAYROLL_STATUS.DRAFT, PAYROLL_STATUS.CALCULATED];
```

Create `src/shared/constants/attendanceStatus.js`:

```js
export const ATTENDANCE_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});
```

**Rule:** no raw `'admin'`, `'draft'`, or `'approved'` literals in modules. Import the constant. This is what prevents the prototype's magic-number drift.

### B1.2 Errors and response helpers

Create `src/shared/errors/AppError.js` and subclasses (or use the reference file). Every service throws an `AppError` with `status`, `code`, and optional `details`.

```js
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code, message, details) => new AppError(400, code, message, details);
export const unauthorized = (code = 'UNAUTHENTICATED') => new AppError(401, code, 'Authentication required');
export const forbidden = (code = 'FORBIDDEN') => new AppError(403, code, 'You do not have access to this resource');
export const notFound = (code = 'NOT_FOUND') => new AppError(404, code, 'Resource not found');
export const conflict = (code, message) => new AppError(409, code, message);
export const unprocessable = (details) => new AppError(422, 'VALIDATION_ERROR', 'Validation failed', details);
```

### B1.3 Date and money helpers

- `src/shared/utils/dates.js`: `todayKey()`, `dateKeyOf(date)`, `utcMidnight(dateKey)`, `periodKeyOf(dateKey)`, `assertDateKey(value)`.
- `src/shared/utils/money.js`: `toMinor(value)`, `fromMinor(value)`, `roundMinor(value)`, `formatMinor` (server-side debugging only).

Rules:

- Store `baseRateMinor`, `grossMinor`, `netMinor`, every earning/deduction in minor units.
- Compute with integer minor units; use `Math.round` on a line, then sum lines.
- Never send a float in an API payload for money.

**Verify:** unit tests for `toMinor('1234.56') === 123456`, `fromMinor(123456) === '1234.56'`, `dateKeyOf` around midnight in `Asia/Manila`.

---

## B2 — Config, database, app bootstrap

### B2.1 Validate environment at boot

Create `src/config/env.js` with the reference implementation. It must fail fast when a required variable is missing or a secret is too short.

Required: `NODE_ENV`, `PORT`, `MONGODB_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `CORS_ORIGINS`, `COOKIE_SECURE`.

Rules:

- Access and refresh secrets must be **different** and at least 32 characters.
- `COOKIE_SECURE=true` in production.
- Never print secret values.

### B2.2 Database connection

`src/config/database.js` connects with retry and exposes `connectDatabase()` / `disconnectDatabase()`. Do not call `app.listen` inside `mongoose.connection.once('open')` as the prototype does; start HTTP after an awaited connection, or fail with a clear error.

### B2.3 App and server

`src/app.js`:

```js
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error.js';
import { notFound } from './middleware/notFound.js';
// route imports...

const app = express();
app.use(helmet());
app.use(cors({ origin: env.corsOrigins, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => res.json({ success: true, data: { ok: true } }));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/payslips', payslipRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/pay-periods', payPeriodRoutes);

app.use(notFound);
app.use(errorHandler);
export default app;
```

`src/server.js` connects the DB, starts the HTTP server, and handles `SIGTERM`/`SIGINT` by closing the server and Mongo connection.

**Verify:** `GET /api/health` → `{ success: true, data: { ok: true } }`; unknown route → `404 NOT_FOUND` envelope; DB down on boot → clear error, no half-started server.

---

## B3 — Auth and users

### B3.1 Models

`modules/users/user.model.js`:

```js
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ALL_ROLES, required: true },
  isActive: { type: Boolean, default: true },
  mustChangePassword: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
  tokenVersion: { type: Number, default: 0 },
}, { timestamps: true });
```

Rules:

- `passwordHash` is never returned; DTOs omit it.
- `email` unique + lowercase.
- `tokenVersion` invalidates refresh tokens on logout/password change.
- Do **not** put salary or bank data in `users`.
- Do **not** store `employeeId` on `users`; the one link is `employees.userId`.

### B3.2 Auth flow

`modules/auth/auth.service.js` + `auth.controller.js`:

- `login(email, password)`:
  - normalize email;
  - find user with `+passwordHash`;
  - generic `401 INVALID_CREDENTIALS` for unknown email **and** wrong password;
  - reject `isActive === false`;
  - compare bcrypt;
  - update `lastLoginAt`;
  - issue access + refresh cookies;
  - return safe user + `employeeId` resolved from `employees.userId`.
- `refresh(refreshToken)`:
  - verify with `REFRESH_TOKEN_SECRET`;
  - load user;
  - require `isActive`;
  - compare `tokenVersion`;
  - rotate both cookies.
- `logout(userId)`:
  - increment `tokenVersion`;
  - clear cookies.
- `changePassword(userId, current, next)`:
  - verify current;
  - hash with cost 12;
  - set `mustChangePassword: false`;
  - increment `tokenVersion`.

Cookie rules:

```js
const cookieBase = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.cookieSecure,
  path: '/',
};
```

Access cookie 15 minutes, refresh cookie 7 days. Do not return tokens in the JSON body.

Routes:

```text
POST /api/auth/login       public, rate-limited
POST /api/auth/refresh     public, refresh cookie required, rate-limited
POST /api/auth/logout      authenticated
```

### B3.3 Users module (admin only)

```text
GET   /api/users
POST  /api/users                 { email, password?, role }
PATCH /api/users/:id/role        { role }
PATCH /api/users/:id/status      { isActive }
GET   /api/users/me
PATCH /api/users/me              { name/contact fields only }
PATCH /api/users/me/password     { currentPassword, newPassword }
```

Rules:

- Only an admin can create accounts, change roles, or deactivate users.
- Never accept `role` from an employee/self-service payload.
- Guard the **last active admin**: cannot demote or deactivate the final one.
- New accounts get `mustChangePassword: true` unless the admin explicitly sets a temporary password flow.
- `POST /api/users` never accepts `employeeId`; create the employee with `userId` to link the account.
- `GET /api/users/me` returns `{ id, email, role, employeeId, mustChangePassword }`; `employeeId` is resolved from `employees.userId`, not stored on `users`; no hash.

### B3.4 Seed the first admin

`src/scripts/seed-admin.js`:

- Requires `ADMIN_EMAIL`, `ADMIN_PASSWORD`, optional `ADMIN_NAME`.
- Refuses to run if an admin already exists (unless `--force` with an explicit flag).
- Hashes with bcrypt cost 12.
- Creates the admin `users` record only; link an employee later through `employees.userId`.
- Never exposed as an HTTP endpoint.

**Verify:** `POST /api/auth/signup` → `404`; seed script runs once; login works; wrong password and unknown email return the same 401; refresh rotates; logout invalidates.

---

## B4 — Middleware and authorization

Create:

- `middleware/authenticate.js` - parse `/^Bearer\s+(.+)$/i` **or** the access cookie; verify; load user; reject inactive; resolve `employeeId` from `employees.userId`; attach `req.user = { id, role, employeeId, mustChangePassword }`.
- `middleware/authorize.js` — `authorize(...roles)`; 403 when the role is wrong.
- `middleware/validate.js` — Zod/Joi schema for `body`, `query`, `params`; 422 with field details.
- `middleware/error.js` — one handler; stable codes; no stack in production.
- `middleware/notFound.js` — 404 envelope.

Rules:

- Authentication is not authorization. Every route gets both.
- Ownership is enforced in the **service**, not only the route.
- An employee requesting another employee's record gets `404` or `403`, not a hint that it exists.
- Never log tokens, secrets, passwords, salary amounts, or full request bodies. Log `requestId`, `method`, `path`, `status`, `error.name`.

**Verify:** for each protected route: no token → 401; wrong role → 403; allowed → 200; cross-employee → 404/403.

---

## B5 — Employees

### B5.1 Model

`modules/employees/employee.model.js`:

- `userId` (unique, ref `users`), `employeeNo` (unique), name fields.
- `department`, `position`, `employmentType` (`full-time`, `part-time`, `contractual`), `dateHired`.
- `payType`: `monthly` | `daily` | `hourly`; `baseRateMinor`.
- `schedule`: `workDays` (`['mon', ...]` or `1..7`), `hoursPerDay`, `startTime`, `endTime`, `breakMinutes`, `nightShift`.
- `bank`: encrypted account name/number; `select: false`.
- `status`: `active` | `inactive` | `terminated`.
- `taxStatus`, `contributions` flags if needed.

Rules:

- `payType` and `baseRateMinor` are required.
- `workDays` must contain at least one valid day.
- `hoursPerDay` 1–24; `breakMinutes` >= 0.
- `employeeNo` unique; `userId` unique.
- Bank values never appear in list responses; use a `BankDetailsReveal` admin-only endpoint with audit.

### B5.2 Endpoints

```text
GET    /api/employees?page=&limit=&q=&status=
POST   /api/employees
GET    /api/employees/:id
PATCH  /api/employees/:id
GET    /api/employees/:id/bank        admin, audited, returns masked by default
```

Validation:

- Create: all required fields; `email` only if the account is created in the same transaction.
- Update: partial; role is not editable here.
- `baseRateMinor` must be a positive integer.
- If `payType` changes, require an effective date and write an audit entry.

**Verify:** create with empty `workDays` → 422; duplicate `employeeNo` → 409; list response has no bank/password; deactivated user cannot log in.

---

## B6 — Attendance

### B6.1 Model

`modules/attendance/attendance.model.js`:

```js
const attendanceSchema = new Schema({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  dateKey: { type: String, required: true },       // YYYY-MM-DD, Asia/Manila
  date: { type: Date, required: true },            // UTC midnight of dateKey
  timeIn: { type: String, default: null },         // HH:mm; null when isAbsent
  timeOut: { type: String, default: null },
  breakMinutes: { type: Number, default: 0 },
  isAbsent: { type: Boolean, default: false },
  minutesWorked: { type: Number, default: 0 },
  lateMinutes: { type: Number, default: 0 },
  undertimeMinutes: { type: Number, default: 0 },
  overtimeMinutes: { type: Number, default: 0 },
  nightDiffMinutes: { type: Number, default: 0 },
  dayType: { type: String, enum: [...], default: 'regular' },
  dayMultiplier: { type: Number, default: 1 },
  status: { type: String, enum: Object.values(ATTENDANCE_STATUS), default: 'pending' },
  source: { type: String, enum: ['self', 'admin', 'import'], default: 'self' },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  approvedAt: { type: Date, default: null },
  note: { type: String, default: '' },
}, { timestamps: true });

attendanceSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ dateKey: 1, status: 1 });
```

Rules:

- One record per employee per date. Submit again updates the pending record; it does not create a duplicate.
- Store **minutes**, not money. The payroll calculator computes money.
- Validate `dateKey` is a real date and times are `HH:mm`.
- `timeOut <= timeIn` is overnight only when `employee.schedule.nightShift`; add 1440 minutes. Otherwise reject.
- `breakMinutes` cannot exceed the shift span.
- Do not use `new Date('YYYY-MM-DD')` and local `23:59:59` together. Use `dateKey` for queries.

### B6.2 Submission and approval

```text
Employee:
  POST /api/attendance/me          { date, timeIn, timeOut, breakMinutes }
  GET  /api/attendance/me?from=&to=
  PATCH /api/attendance/me/:id     only while status = pending

Admin:
  GET   /api/attendance?date=&employeeId=&status=&page=
  POST  /api/attendance            create/override for any employee
  PATCH /api/attendance/:id/approve
  PATCH /api/attendance/:id/reject  { note }
```

Rules:

- Employee can only submit for their own `employeeId`, derived from `req.user`.
- Admin approval sets `approvedBy`, `approvedAt`, `status`.
- Rejected records are excluded from payroll.
- Editing an approved record after a payroll run is calculated/approved/paid is blocked with `409 PAYROLL_LOCKED`.
- Every approval/rejection/override writes an audit entry.

**Verify:** submit the same employee/date twice → one row; employee cannot submit for another employee; approval changes status; payroll counts only approved rows.

---

## B7 — Settings and payroll inputs

The Design Doc requires contribution/tax tables to be **data**, not code.

`modules/settings/settings.model.js`:

```js
{
  key: String,             // 'sss', 'philhealth', 'hdmf', 'withholdingTax', 'payFrequency', 'holidays'
  value: Schema.Types.Mixed,
  effectiveFrom: Date,
  effectiveTo: Date | null,
  version: Number,
  updatedBy: ObjectId
}
```

Rules:

- Every lookup is `effectiveFrom <= periodEnd` and (`effectiveTo` is null or `>= periodStart`).
- Seed defaults from `07_reference_fixes/server/src/modules/settings/settings.seed.js`.
- Never hard-code tax brackets in the calculator. The calculator receives resolved tables.
- Admin-only endpoints: `GET /api/settings`, `PATCH /api/settings/:key`.
- Holiday calendar is a settings key or a `holidays` collection; one source, effective-dated.

**Verify:** change a table for a future date; the old run still uses the old snapshot; a new run uses the new table.

---

## B8 — Pay period, payroll run, and payslip models

### B8.1 Models

`modules/payroll/payPeriod.model.js`:

```js
{
  label: String,             // '2026-12' or '2026-12-A'
  startDate: Date,
  endDate: Date,
  payDate: Date,
  status: 'open' | 'closed',
}
```

`modules/payroll/payrollRun.model.js`:

```js
{
  periodId: { type: ObjectId, ref: 'PayPeriod', required: true, unique: true },
  status: { type: String, enum: Object.values(PAYROLL_STATUS), default: 'draft' },
  totals: {
    grossMinor: Number,
    deductionsMinor: Number,
    netMinor: Number,
    employeeCount: Number,
  },
  createdBy: ObjectId,
  calculatedAt: Date,
  approvedBy: ObjectId,
  approvedAt: Date,
  paidAt: Date,
}
```

`modules/payroll/payslip.model.js`:

```js
{
  runId: ObjectId,
  employeeId: ObjectId,
  periodId: ObjectId,
  earnings: [{ code, label, minutes, rateMinor, amountMinor }],
  deductions: [{ code, label, amountMinor }],
  grossMinor: Number,
  netMinor: Number,
  snapshot: {
    payType, baseRateMinor, dailyRateMinor, hourlyRateMinor,
    workDays, hoursPerDay, contributionTablesVersion, taxTableVersion,
  },
}
payslipSchema.index({ runId: 1, employeeId: 1 }, { unique: true });
```

`modules/payroll/adjustment.model.js`:

```js
{
  employeeId, periodId, type: 'allowance'|'bonus'|'deduction'|'loan',
  amountMinor, reason, createdBy, status: 'pending'|'applied'|'cancelled'
}
```

Rules:

- One run per period (`unique: true` on `periodId`).
- One payslip per run+employee.
- Approved/paid payslips are immutable. Corrections are adjustments in a later period or a reversal run.
- Do not reuse the prototype's `EmployeePayrollLog`.

### B8.2 Run lifecycle

```text
POST /api/payroll/runs                 { periodId }          → draft (admin)
POST /api/payroll/runs/:id/calculate                          → calculated
POST /api/payroll/runs/:id/approve                            → approved (transaction)
POST /api/payroll/runs/:id/pay                                → paid (locked)
GET  /api/payroll/runs?periodId=&status=&page=
GET  /api/payroll/runs/:id
GET  /api/payroll/runs/:id/payslips
```

Service rules:

- `createRun`: period exists, no existing run, status `draft`.
- `calculate`:
  - only `draft` or `calculated`;
  - load **approved** attendance for the period;
  - load effective settings and adjustments;
  - call `calculatePayroll` per employee;
  - upsert payslip drafts in a transaction;
  - update run totals and status `calculated`;
  - write audit.
- `approve`:
  - only `calculated`;
  - transaction: set run `approved`, freeze payslips, write audit;
  - reject if any employee has no approved attendance? Decision: include zero-pay payslip with a warning, or skip? Default: include every active employee with a payslip; zero-pay is visible and intentional.
- `pay`: only `approved`; set `paid`; audit.
- `calculate` again after approval → `409 PAYROLL_LOCKED`.
- Attendance edits for a period with an approved/paid run → `409 PAYROLL_LOCKED`.
- Corrections → new adjustment in the next run or a reversal run; never edit approved payslips.

**Verify:** two runs for one period → 409; approve twice → 409; a payslip amount cannot change after approval; audit rows exist for calculate/approve/pay.

---

## B9 — Payroll calculator (the single source of money)

Create `modules/payroll/payroll.calculator.js` from `07_reference_fixes/server/src/modules/payroll/payroll.calculator.js`. It must be **pure**:

```js
calculatePayroll({ employee, period, attendance, settings, adjustments })
  → { employeeId, earnings, deductions, grossMinor, netMinor, snapshot, warnings }
```

Rules:

- Input and output use integer minor units.
- `monthlyWorkDays = workDaysPerWeek × 52 / 12`.
- `dailyRateMinor`:
  - monthly: `round(baseRateMinor / monthlyWorkDays)`;
  - daily: `baseRateMinor`;
  - hourly: `round(baseRateMinor × hoursPerDay)`.
- Day pay uses the shared day multipliers from settings. `BASE_PAY` is one regular day; `HOLIDAY_PREMIUM` is `dailyRate × (multiplier−1)`.
- Overtime, night diff, late, and undertime are computed once from the same minute timeline.
- `grossMinor = Σ (base + premium + overtime + night diff) + allowances + bonuses`.
- `attendanceDeductionsMinor = Σ late + undertime`.
- `taxableGrossMinor = max(0, grossMinor − attendanceDeductionsMinor)`.
- Mandatory contributions are resolved from settings, monthlyized from `taxableGrossMinor`.
- Tax is computed **after** contributions.
- `netMinor = max(0, grossMinor − attendanceDeductionsMinor − sss − philHealth − hdmf − tax − loans − other)`.
- Round each line to the nearest centavo; sum rounded lines.
- Never return negative net without a warning; clamp at zero and record the shortfall.

Worked example (must be a test):

```text
baseRateMinor = 2_600_000        // ₱26,000.00
workDaysPerWeek = 5
monthlyWorkDays = 21.6667
dailyRateMinor = 120_000         // ₱1,200.00
hoursPerDay = 8; break = 60
scheduled 08:00–17:00; actual 08:10–18:00
late = 10 min; overtime = 60 min; perMinute = 250 minor
grossMinor = 120_000 + 18_750 = 138_750          // ₱1,387.50
attendanceDeductions = 2_500
net before statutory = 136_250                    // ₱1,362.50
```

The prototype would produce three different numbers; the calculator must produce `grossMinor = 138750`, `late = 2500`, and `net before statutory = 136250`.

**Verify:** table-driven tests for monthly/daily/hourly, partial period, zero attendance, OT, night diff, holiday, rounding, negative clamp. See `07_reference_fixes/server/tests/payroll.calculator.test.js`.

---

## B10 — Payslips and PDF

```text
GET /api/payslips/me              employee: own only
GET /api/payslips/:id             owner or admin
GET /api/payslips/:id/pdf         owner or admin
GET /api/payslips?runId=          admin
```

Rules:

- Ownership check in the service: `payslip.employeeId === req.user.employeeId` unless admin.
- Cross-employee access → 404/403.
- PDF is generated from the stored snapshot, never from current employee data.
- Do not expose bank details on the payslip.
- Payslip response includes `earnings[]`, `deductions[]`, `grossMinor`, `netMinor`, period dates, and status.

**Verify:** employee A cannot download employee B's payslip; PDF after a salary change still shows the approved snapshot.

---

## B11 — Audit log

`modules/audit/audit.model.js`:

```js
{
  actorId: ObjectId,
  action: String,           // 'employee.salary.update', 'payroll.approve', ...
  entity: String,
  entityId: ObjectId,
  before: Mixed,
  after: Mixed,
  ip: String,
  requestId: String,
  createdAt: Date,
}
```

Write audit entries for:

- salary/pay-type/schedule changes;
- role changes and activation/deactivation;
- attendance approval/rejection/override;
- payroll run create/calculate/approve/pay;
- bank detail reveal;
- settings changes.

Rules:

- Audit is append-only; no update/delete routes.
- Application logs must **not** contain salary amounts, passwords, tokens, or full bodies.
- Audit detail is the controlled exception for salary changes; restrict `GET /api/audit-logs` to admins and mask bank values.
- Use the same transaction as the mutation where possible.

**Verify:** each sensitive action creates exactly one audit row; the row identifies actor, entity, action, and timestamp.

---

## B12 — Dashboard, reports, and mock pages

- `GET /api/dashboard/admin`: headcount, active employees, pending attendance, current run status, upcoming pay date, recent audit activity.
- `GET /api/dashboard/me`: own latest payslip, attendance summary, leave balance (if later).
- Reports: implement `GET /api/reports/attendance?from=&to=` or show a clear `DemoData` flag. Do not present hardcoded numbers as live.
- Notifications: either implement `notifications` with `recipientId`, `read`, `type` or omit the feature. Do not ship a dead model + in-memory list.
- Calendar/holidays: one effective-dated source used by attendance and payroll. No duplicate hardcoded maps in the client.

**Verify:** every number on a dashboard/report traces to an API response; no fake success toasts.

---

## B13 — Migration from the prototype (optional but plan it)

Do not migrate blindly. The schemas do not match.

1. **Users:** for each `Admins` document, create a `users` row with role `admin`, `mustChangePassword: true`, and the existing bcrypt hash (or force a reset). Do not create public signup.
2. **Employees:** for each prototype `Employees` document, create a `users` row (role `user`) and an `employees` row linked by `userId`. Map `basicPay` to `baseRateMinor` (monthly), `workingDays` to `schedule.workDays`, and `timeIn/timeOut` to schedule.
3. **Attendance:** merge `EmployeeDailyLog` + `SystemDailyLog` by `(employeeId, dateKey)`. Prefer the more complete record; mark imported rows `status: 'approved'`, `source: 'import'`. Write a CSV diff for conflicts.
4. **Payroll history:** do not recreate old calculations. Create historical `payPeriods` + `payrollRuns` with status `paid` and `payslips` marked as imported snapshots. Preserve the old amounts as snapshots, not as recalculated values.
5. **Bank data:** if present, encrypt during import; never log it.
6. **Verification:** counts match, no duplicate `(employeeId, dateKey)`, every payslip has a run, every run has a period, and no orphan `userId`.
7. **Cutover:** run the new system in parallel for one period before disabling the prototype.

**Verify:** migration is idempotent (running twice does not duplicate); a sample of 10 employees matches by hand.

---

## B14 — Backend verification checklist

Run in order; all must pass before frontend integration.

- [ ] `npm test` passes; `node --check` passes on every source file.
- [ ] `POST /api/auth/signup` → 404; login works; wrong password and unknown email → same 401.
- [ ] Access/refresh cookies are httpOnly; refresh rotates; logout invalidates.
- [ ] Deactivated user cannot log in; last admin cannot be demoted/deactivated.
- [ ] Protected route without token → 401; wrong role → 403; allowed → 200.
- [ ] Employee A cannot read employee B's attendance or payslip.
- [ ] Employee list response has no `passwordHash`/bank fields.
- [ ] Create employee with empty `workDays` → 422; duplicate `employeeNo`/email → 409.
- [ ] Attendance submit twice for same employee/date → one row.
- [ ] Payroll calculates only approved attendance.
- [ ] One run per period; approve twice → 409; approved payslip immutable.
- [ ] Payslip totals equal the calculator output and the run totals.
- [ ] Heavy tax/contribution change is effective-dated and does not alter approved runs.
- [ ] Audit row exists for salary change, role change, attendance override, run calculate/approve/pay.
- [ ] `GET /api/health` works with the DB up; graceful shutdown works.
- [ ] No secret, token, password, or salary amount in application logs.
