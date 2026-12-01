# 03 — Backend Fix Guide (step by step)

Apply these in order. Each step lists **why**, **files**, **change**, and **verify**. Paths are relative to `Business Analytics Prototype/Backend_and_Database/`.

Conventions used below:

- Target API prefix: `/api/v1` (keep the old mounts temporarily as deprecated aliases during migration).
- Error envelope: `{ "error": { "code": "STRING_CODE", "message": "Human text", "details": [] } }`.
- Express 5 forwards rejected async handlers to the error middleware automatically — but only if you **do not** swallow errors in each controller.
- Use `employeeId` as the identity key everywhere. `email` is a login identifier only.

---

## B0 — Baseline and safety net

**Why:** every later step depends on a clean rollback point and reproducible config.

1. Create a branch and tag the current state:

```bash
cd "Business Analytics Prototype"
git checkout -b fix/flow-consistency
git tag pre-flow-fix
```

2. Add `Backend_and_Database/.env.example` (never commit `.env`):

```dotenv
NODE_ENV=development
PORT=3500
DATABASE_URI=mongodb://127.0.0.1:27017/businessanalytics
ACCESS_TOKEN_SECRET=<generate: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))">
REFRESH_TOKEN_SECRET=<generate a DIFFERENT value>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d
CORS_ORIGINS=http://localhost:5173
COOKIE_SECURE=false
BOOTSTRAP_ADMIN_TOKEN=<one-time, long random; remove after first admin exists>
```

3. Generate new secrets and rotate the existing ones. The current file uses the **same** value for access and refresh.

**Verify:** `git status` is clean except the new example file; `.env` is ignored.

---

## B1 — Security and authentication

### B1.1 Remove public admin signup (P0-01)

**Why:** `routes/admin_routes/adminAuth.js:6` mounts `POST /signup` before `verifyJWT`, and `authController.signup` assigns `role: 765`. Anyone on the network can create an admin.

**Change `routes/admin_routes/adminAuth.js`:**

```js
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authController = require('../../controllers/admin_controllers/authController');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/login', loginLimiter, authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
// No public /signup. Admin creation is a CLI/bootstrap operation (see B1.1b).
module.exports = router;
```

### B1.1b Bootstrap the first admin safely

Create `scripts/create-admin.js` and run it manually:

```js
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const Admin = require('../models/admin_models/Admins');

(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_USERNAME } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('ADMIN_EMAIL/ADMIN_PASSWORD required');

  await mongoose.connect(process.env.DATABASE_URI);
  const exists = await Admin.findOne({ email: ADMIN_EMAIL.toLowerCase() });
  if (exists) { console.log('Admin already exists'); process.exit(0); }

  await Admin.create({
    firstname: process.env.ADMIN_FIRSTNAME || 'System',
    lastname: process.env.ADMIN_LASTNAME || 'Administrator',
    username: ADMIN_USERNAME || 'admin',
    email: ADMIN_EMAIL.toLowerCase(),
    password: await bcrypt.hash(ADMIN_PASSWORD, 12),
    contactNum: process.env.ADMIN_CONTACT || 'N/A',
    address: process.env.ADMIN_ADDRESS || 'N/A',
    role: 765,
  });
  console.log('Admin created');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
```

**Verify:** `POST /admins/auth/signup` returns `404`. `POST /admins/auth/login` still works for the bootstrapped account.

### B1.2 Fix `verifyJWT` (P0-03, P0-04)

**Why:** it prints the signing secret to the console and accepts malformed headers.

Replace `middleware/verifyJWT.js` with `07_reference_fixes/backend/src/middleware/verifyJWT.js`:

```js
const jwt = require('jsonwebtoken');

module.exports = function verifyJWT(req, res, next) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);

  if (!match) {
    return res.status(401).json({
      error: { code: 'UNAUTHENTICATED', message: 'Missing bearer token' },
    });
  }

  jwt.verify(match[1], process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({
        error: {
          code: err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
          message: 'Session is invalid or expired',
        },
      });
    }
    req.user = decoded;
    next();
  });
};
```

Rules: **never** log the token, secret, or decoded payload. If you need observability, log `req.id`, `err.name`, and the route.

**Verify:** start the server, call a protected route without a token → `401 UNAUTHENTICATED`; console contains no secret.

### B1.3 One token policy + refresh (P0-15, P2-08)

**Why:** admin tokens live 24 h, employee tokens 1 h, there is no refresh endpoint, and the refresh secret is unused.

Recommended: httpOnly cookies.

`controllers/admin_controllers/authController.js` — login issues two cookies:

```js
const ACCESS_COOKIE = 'ba_access';
const REFRESH_COOKIE = 'ba_refresh';

const cookieBase = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

function issueTokens(res, admin) {
  const access = jwt.sign(
    { sub: admin._id.toString(), role: admin.role, email: admin.email },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_TTL || '15m' }
  );
  const refresh = jwt.sign(
    { sub: admin._id.toString(), tokenVersion: admin.tokenVersion || 0 },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_TTL || '7d' }
  );

  res.cookie(ACCESS_COOKIE, access, { ...cookieBase, maxAge: 15 * 60 * 1000 });
  res.cookie(REFRESH_COOKIE, refresh, { ...cookieBase, maxAge: 7 * 24 * 60 * 60 * 1000 });

  return { access, refresh };
}
```

Add `tokenVersion: { type: Number, default: 0 }` to `Admins` and `Employees`. `logout` increments it and clears cookies; `refresh` verifies the refresh token, checks `tokenVersion`, and rotates.

If cookies are deferred, at minimum: `Authorization` header only, 15-minute access token, no refresh token stored in `localStorage`, and a written decision in the README.

**Verify:** login returns `Set-Cookie` (or a short-lived token); `/refresh` rotates; `/logout` invalidates.

### B1.4 Lock down the test write endpoint (P0-02)

**Why:** `server.js:16` mounts `/test` with no auth, and `addData` creates attendance + payroll.

Options, in order of preference:

1. Delete `app.use('/test', ...)` and `routes/test.js`; use the authenticated attendance endpoint from B5.
2. If you need it for demos, mount it behind auth and an explicit flag:

```js
if (process.env.ENABLE_TEST_ENDPOINTS === 'true') {
  app.use('/api/v1/test', verifyJWT, permit(ROLES.ADMIN), require('./routes/test'));
}
```

**Verify:** anonymous `POST /test/addData` → `404` (or `401` if mounted but unauthenticated).

### B1.5 CORS from environment (P2-02)

```js
// config/corsOptions.js
const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',').map((s) => s.trim()).filter(Boolean);

module.exports = {
  origin(origin, cb) {
    if (!origin || origins.includes(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};
```

**Verify:** a request from an origin not in the list fails; the configured origin succeeds with credentials.

### B1.6 Roles: one enum, server-derived (P2-05, P2-06)

```js
// shared/constants/roles.js
const ROLES = Object.freeze({ EMPLOYEE: 777, ADMIN: 765, SUPERADMIN: 999 });
module.exports = { ROLES };
```

- `role: { type: Number, enum: Object.values(ROLES), required: true }` in both models.
- Never accept `role` from a request body.
- Apply `verifyJWT` + `permit(ROLES.ADMIN)` to every admin route and `verifyJWT` + `permit(ROLES.EMPLOYEE)` to employee routes. Today `routes/employee.js` has no protected routes at all.

### B1.7 Hardening (P2-07)

```bash
npm i helmet express-rate-limit
```

```js
app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use('/api/v1/auth', rateLimiter);
```

Also: `bcrypt` cost 12 (currently 10), no password in logs, generic login errors ("Invalid credentials" for both unknown email and wrong password) to avoid account enumeration.

**Verify:** `curl -I` shows Helmet headers; the 11th login attempt in 15 minutes returns `429`.

---

## B2 — Validation, DTOs, and errors

### B2.1 Validate employee input against the schema (P1-01, P1-02)

Add a validation module (plain JS, no dependency required; `zod` is optional):

```js
// modules/employees/employee.validation.js
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateEmployee(body, { partial = false } = {}) {
  const errors = [];
  const required = ['firstname','lastname','username','email','contactNum','address','position','basicPay','timeIn','timeOut','breakStart','breakEnd'];

  for (const key of required) {
    if (!partial && (body[key] === undefined || body[key] === '')) {
      errors.push({ field: key, message: 'is required' });
    }
  }

  const days = body.workingDays;
  if (!partial && (!Array.isArray(days) || days.length === 0)) {
    errors.push({ field: 'workingDays', message: 'select at least one day' });
  } else if (days) {
    const invalid = days.map((d) => (typeof d === 'string' ? d : d.day))
      .filter((d) => !DAYS.includes(d));
    if (invalid.length) errors.push({ field: 'workingDays', message: `invalid: ${invalid.join(', ')}` });
  }

  for (const key of ['timeIn','timeOut','breakStart','breakEnd']) {
    if (body[key] !== undefined && !TIME.test(body[key])) {
      errors.push({ field: key, message: 'must be HH:mm' });
    }
  }

  if (body.basicPay !== undefined && (!Number.isFinite(Number(body.basicPay)) || Number(body.basicPay) <= 0)) {
    errors.push({ field: 'basicPay', message: 'must be a positive number' });
  }

  if (body.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push({ field: 'email', message: 'is invalid' });
  }

  if (errors.length) {
    const err = new Error('Validation failed');
    err.status = 422;
    err.code = 'VALIDATION_ERROR';
    err.details = errors;
    throw err;
  }
}
module.exports = { validateEmployee, DAYS };
```

Important decision to make once and keep: **`contactPerson`/`contactPersonNum` are optional in both the schema and the validator, or required in both.** Do not leave the current mismatch.

In the controller, call `validateEmployee(req.body)` before touching Mongo, and return `422` through the central handler.

**Verify:** create an employee with `workingDays: []` → `422 VALIDATION_ERROR`; with all valid fields → `201`.

### B2.2 Normalize identity fields (P1-26)

```js
// models/admin_models/Employee.js
email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
username: { type: String, required: true, unique: true, trim: true },
```

Do the same for `Admins`. In every login/create query: `email: String(email).trim().toLowerCase()`.

**Verify:** creating `JUAN@X.COM` then `juan@x.com` → second returns `409 DUPLICATE`.

### B2.3 Never return passwords (P0-05)

Add one mapper and use it everywhere:

```js
// modules/employees/employee.dto.js
function toEmployeeDto(doc) {
  const e = doc.toObject ? doc.toObject() : doc;
  const { password, __v, ...safe } = e;
  return safe;
}
module.exports = { toEmployeeDto };
```

Replace:

```js
const employees = await Employee.find();
res.status(200).json(employees);
```

with:

```js
const employees = await Employee.find().select('-password -__v').lean();
res.status(200).json(employees.map(toEmployeeDto));
```

Apply the same `.select('-password')` to `getEmployeeByEmail`, `addEmployee`, and `updateEmployeeByEmail`.

**Verify:** `GET /admins/employees` response contains no `"password"` key.

### B2.4 One error handler (P2-04)

```js
// middleware/errorHandler.js
module.exports = function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const status = err.status || (err.name === 'ValidationError' ? 422 : 500);
  const code = err.code || (status === 422 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR');
  const details = err.details
    || (err.errors ? Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })) : undefined);

  if (status >= 500) console.error({ requestId: req.id, message: err.message, stack: err.stack });

  res.status(status).json({
    error: {
      code,
      message: status >= 500 ? 'Something went wrong' : err.message,
      ...(details ? { details } : {}),
    },
  });
};
```

```js
// app.js (after all routes)
app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});
app.use(errorHandler);
```

**Verify:** hit an unknown route → `404 NOT_FOUND`; force a Mongoose validation error → `422` with `details`; no stack trace in the response.

---

## B3 — Data model and migration

### B3.1 Replace the embedded array with `AttendanceLog` (P1-17, P0-12)

**Why:** `EmployeeDailyLog` stores every day inside one document. It cannot be uniquely indexed per day, grows unbounded, and the duplicate check is a racy in-memory scan.

```js
// models/attendance/AttendanceLog.js
const mongoose = require('mongoose');

const attendanceLogSchema = new mongoose.Schema({
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employees', required: true, index: true },
  dateKey:    { type: String, required: true },          // 'YYYY-MM-DD' (store timezone-free)
  date:       { type: Date, required: true },            // UTC midnight of dateKey
  timeIn:     { type: String, default: null },           // 'HH:mm'
  timeOut:    { type: String, default: null },
  breakStart: { type: String, default: null },
  breakEnd:   { type: String, default: null },
  dayType:    { type: String, enum: ['REGULAR_DAY','REST_DAY','SPECIAL_WORKING','SPECIAL_NON_WORKING','REGULAR_HOLIDAY'], default: 'REGULAR_DAY' },
  dayMultiplier: { type: Number, default: 1 },
  absent:     { type: Boolean, default: false },
  lateMinutes:     { type: Number, default: 0 },
  undertimeMinutes:{ type: Number, default: 0 },
  overtimeMinutes: { type: Number, default: 0 },
  nightDiffMinutes:{ type: Number, default: 0 },
  basePay:      { type: Number, default: 0 },
  overtimePay:  { type: Number, default: 0 },
  nightDiffPay: { type: Number, default: 0 },
  lateDeduction:      { type: Number, default: 0 },
  undertimeDeduction: { type: Number, default: 0 },
  grossDayPay:  { type: Number, default: 0 },
  source: { type: String, enum: ['MANUAL','CLOCK','IMPORT'], default: 'MANUAL' },
}, { timestamps: true });

attendanceLogSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });
attendanceLogSchema.index({ dateKey: 1 });
module.exports = mongoose.model('AttendanceLog', attendanceLogSchema);
```

Delete `SystemDailyLog` usage from reads after migration. Optionally keep the collection as a legacy archive.

### B3.2 Payroll period with a sortable key (P1-08, P1-11, P1-18, P2-10)

```js
// models/payroll/PayrollPeriod.js
const mongoose = require('mongoose');

const payrollPeriodSchema = new mongoose.Schema({
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employees', required: true, index: true },
  periodKey:  { type: String, required: true },     // 'YYYY-MM'
  periodStart:{ type: Date, required: true },
  periodEnd:  { type: Date, required: true },

  daysWorked: { type: Number, default: 0 },
  daysAbsent: { type: Number, default: 0 },
  regularPay: { type: Number, default: 0 },

  lessPay: {
    lateMinutes:          { type: Number, default: 0 },
    undertimeMinutes:     { type: Number, default: 0 },
    lateDeduction:        { type: Number, default: 0 },
    undertimeDeduction:   { type: Number, default: 0 },
    absentDeduction:      { type: Number, default: 0 },
    damages:              { type: Number, default: 0 },
    advancements:         { type: Number, default: 0 },
  },
  addPay: {
    overtimeMinutes:      { type: Number, default: 0 },
    overtimePay:          { type: Number, default: 0 },
    holidayPremium:       { type: Number, default: 0 },
    nightDiffMinutes:     { type: Number, default: 0 },
    nightDiffPay:         { type: Number, default: 0 },
    otherAdditions:       { type: Number, default: 0 },
  },
  mandatoryDeductions: {
    sss:             { type: Number, default: 0 },
    philHealth:      { type: Number, default: 0 },
    hdmf:            { type: Number, default: 0 },
    withholdingTax:  { type: Number, default: 0 },
  },
  grossPay: { type: Number, default: 0 },
  netPay:   { type: Number, default: 0 },
  computedAt: { type: Date, default: Date.now },
}, { timestamps: true });

payrollPeriodSchema.index({ employeeId: 1, periodKey: 1 }, { unique: true });
module.exports = mongoose.model('PayrollPeriod', payrollPeriodSchema);
```

Remove the unused `startingDate`/`endingDate` sub-schema from the old file (or map it to `periodStart`/`periodEnd` as above).

### B3.3 Employee model additions (P2-11)

```js
workingDays: {
  type: [workingDaysSchema],
  validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one working day is required'],
},
hoursPerDay: { type: Number, default: 8, min: 1, max: 24 },
nightShift:  { type: Boolean, default: false },
active:      { type: Boolean, default: true },
tokenVersion:{ type: Number, default: 0 },
```

### B3.4 Migration script (old → new)

Create `scripts/migrate-logs.js`:

1. For each `EmployeeDailyLog` document, iterate `employeeDailyLog`.
2. Resolve the employee: prefer `employeeId` if present; otherwise `Employee.findOne({ email })`.
3. Compute `dateKey` from the stored date using the **original local timezone** (Asia/Manila) — do not use `toISOString()` blindly.
4. `AttendanceLog.updateOne({ employeeId, dateKey }, { $set: {...} }, { upsert: true })`.
5. Recompute every `PayrollPeriod` from `AttendanceLog` with the new engine (B4).
6. Compare old vs new `grossPay`/`netPay`, write a CSV diff, and **do not delete** the old collections until the diff is reviewed.

**Verify:** `AttendanceLog.countDocuments()` equals the number of unique employee-days in the old array; every `PayrollPeriod` has `periodKey` matching `^\d{4}-\d{2}$`.

---

## B4 — One payroll engine (P0-10, P0-11, P0-13, P0-14, P1-07, P1-14, P1-15)

**Why:** this is the root money defect. Do not patch the three formulas; replace them with one module.

Copy `07_reference_fixes/backend/src/payroll/payroll.engine.js` into `math/payroll.engine.js` (or a new `payroll/` module). It exports:

- `monthlyWorkDays(workingDays)`
- `dailyRate(basicPay, workingDays)`
- `resolveDayType(dateKey, workingDays, holidays)`
- `computeDay({ employee, log, holiday })`
- `computePeriod({ employee, logs, holidays, adjustments })`
- `computeMandatory(gross)`

Then **delete/replace** the old paths:

| Old code | Replace with |
|---|---|
| `math/dailywageCalcu.js` `dailyWage` | `engine.dailyRate(employee.basicPay, employee.workingDays)` |
| `math/dailywageCalcu.js` `dailyGrossWage` | `engine.computeDay(...)` |
| `attendanceController.js:45-60` local math | `AttendanceLog` stored `grossDayPay` (no recompute) |
| `payrollController.js:46-125` | `engine.computePeriod(...)` |

### The exact rules to implement

```
monthlyWorkDays = workingDaysPerWeek × 52 / 12
dailyRate       = monthlyBasicPay / monthlyWorkDays
perMinute       = dailyRate / hoursPerDay / 60

dayMultiplier:
  REGULAR_DAY 1.00 | REST_DAY 1.30 | SPECIAL_WORKING 1.00
  SPECIAL_NON_WORKING 1.30 | REGULAR_HOLIDAY 2.00

lateMinutes      = max(0, actualIn  - scheduledIn)
undertimeMinutes = max(0, scheduledOut - actualOut)      (0 if out >= scheduledOut)
rawOvertime      = max(0, actualOut - scheduledOut)
breakOverrun     = max(0, actualBreakMinutes - scheduledBreakMinutes)
overtimeMinutes  = max(0, rawOvertime - breakOverrun)     (prevents double deduction)
nightDiffMinutes = overlap of [in,out] with 22:00–06:00   (handles midnight rollover)

basePay       = absent ? 0 : dailyRate × dayMultiplier
overtimePay   = overtimeMinutes × perMinute × 1.25
nightDiffPay  = nightDiffMinutes × perMinute × 0.10
lateDeduct    = lateMinutes × perMinute
utDeduct      = undertimeMinutes × perMinute
grossDayPay   = max(0, basePay + overtimePay + nightDiffPay − lateDeduct − utDeduct)

periodGross = Σ grossDayPay
taxable     = max(0, periodGross − sss − philHealth − hdmf)
tax         = computeTax(taxable)        ← contributions first, tax last
netPay      = periodGross − sss − philHealth − hdmf − tax
```

Holiday display: `holidayPremium = dailyRate × (dayMultiplier − 1) × days` — a **premium**, not the whole day wage. Show it in `addPay.holidayPremium`. Never add the full `daywage` on top of a monthly salary.

### Mandatory contributions

Replace `governmentCalculations.js` with capped versions:

```js
const sssTable = require('../system_data/sssContribution');

const computeSSS = (monthly) => {
  const bracket = sssTable.find((b) => monthly >= b.min && monthly <= b.max);
  return bracket ? bracket.employee : sssTable[sssTable.length - 1].employee;
};

const computePhilHealth = (monthly) => {
  const floor = 10000, ceiling = 100000, rate = 0.05;
  const base = Math.min(Math.max(monthly, floor), ceiling);
  return (base * rate) / 2;               // employee share
};

const computeHDMF = (monthly) => {
  const base = Math.min(Math.max(monthly, 0), 10000);
  return Math.min(base * 0.02, 200);      // employee share, capped
};

const computeTax = (taxableMonthly) => {
  if (taxableMonthly <= 20833) return 0;
  if (taxableMonthly <= 33332) return (taxableMonthly - 20833) * 0.15;
  if (taxableMonthly <= 66666) return 1875 + (taxableMonthly - 33333) * 0.20;
  if (taxableMonthly <= 166666) return 8541.8 + (taxableMonthly - 66667) * 0.25;
  if (taxableMonthly <= 666666) return 33541.8 + (taxableMonthly - 166667) * 0.30;
  return 183541.8 + (taxableMonthly - 666667) * 0.35;
};
```

> These tables are configurable policy inputs, not business logic. Keep them in `system_data/` and version them by effectivity date. If the business uses different 2026 rates, change the constants in one place.

**Verify (worked example):** `basicPay = 26 000`, Mon–Fri (5 days), regular day, 08:00–17:00, 1 h break, in 08:10, out 18:00:
`monthlyWorkDays = 21.667`, `dailyRate = 1200.00`, `perMinute = 2.50`, late `10 × 2.5 = 25`, OT `60 × 2.5 × 1.25 = 187.50`, `grossDayPay = 1362.50`. The old code would produce a different number on each of its three formulas.

---

## B5 — Attendance write flow

### B5.1 New contract (P1-13, P1-27, P1-15)

```
POST /api/v1/attendance
{
  "employeeId": "65f...",
  "date": "2026-12-01",
  "timeIn": "08:10",
  "timeOut": "18:00",
  "breakStart": "12:00",
  "breakEnd": "13:00",
  "isAbsent": false
}
```

No positional arrays. Validate:

- `date` matches `^\d{4}-\d{2}-\d{2}$` and is a real date.
- times match `^([01]\d|2[0-3]):[0-5]\d$`.
- `isAbsent` true → all times must be `null`.
- `isAbsent` false → `timeIn` and `timeOut` are required; if `timeOut <= timeIn`, treat as overnight (`+1440`) **only if** `employee.nightShift` is true; otherwise reject.
- `breakStart`/`breakEnd` both present or both absent; `breakEnd > breakStart`.

### B5.2 Atomic write + recompute (P0-12)

```js
// services/attendance.service.js (shape)
const session = await mongoose.startSession();
try {
  await session.withTransaction(async () => {
    const employee = await Employee.findById(employeeId).session(session);
    if (!employee) throw notFound('EMPLOYEE_NOT_FOUND');

    const holiday = await getHoliday(dateKey);
    const day = engine.computeDay({ employee, log: input, holiday });

    await AttendanceLog.updateOne(
      { employeeId: employee._id, dateKey },
      { $set: { ...input, ...day, employeeId: employee._id, dateKey, date: utcMidnight(dateKey) } },
      { upsert: true, session }
    );

    await recomputePayrollPeriod(employee, periodKeyOf(dateKey), session);
  });
} finally {
  await session.endSession();
}
```

`recomputePayrollPeriod` loads **all** `AttendanceLog` rows for that employee and `YYYY-MM`, calls `engine.computePeriod`, and upserts `PayrollPeriod` with `{ employeeId, periodKey }`.

**If the local MongoDB is standalone (default local install), transactions are unavailable.** Two acceptable fallbacks:

1. Run a single-node replica set (`mongod --replSet rs0` + `rs.initiate()`) — recommended; it is still local.
2. Make the flow idempotent without transactions: unique indexes + "write log, then recompute from source of truth" with a retry queue. A crash after the log write is safe because the next recompute reads all logs; a crash before the log write changes nothing. This is only safe because `AttendanceLog` is the single source and `PayrollPeriod` is derived.

**Never** write two independent sources and hope they match.

### B5.3 Recalculation trigger

- On attendance create/update/delete → recompute that employee's **period**.
- On employee pay/schedule change → recompute the current and previous period (or mark dirty).
- Nightly job → recompute the previous day as a consistency check.
- Provide `POST /api/v1/payroll/:employeeId/recompute?period=YYYY-MM` (admin only) for manual repair.

**Verify:** post the same employee/date twice → second call updates (upsert), no duplicate; payroll row count stays 1.

---

## B6 — Read APIs

### B6.1 Attendance list (P1-03, P1-16)

Replace the N+1 loop with one aggregation:

```js
const match = {};
if (filter === 'today') match.dateKey = todayKey();
if (filter === 'custom' && date) match.dateKey = date;   // pure string comparison

const rows = await AttendanceLog.aggregate([
  { $match: match },
  { $sort: { dateKey: -1, timeIn: -1 } },
  { $lookup: { from: 'employees', localField: 'employeeId', foreignField: '_id', as: 'employee' } },
  { $unwind: '$employee' },
  { $project: {
      _id: 1, employeeId: 1, dateKey: 1, timeIn: 1, timeOut: 1,
      breakStart: 1, breakEnd: 1, lateMinutes: 1, undertimeMinutes: 1,
      overtimeMinutes: 1, absent: 1, grossDayPay: 1, dayType: 1,
      name: { $concat: ['$employee.firstname', ' ', '$employee.lastname'] },
      position: '$employee.position',
  } },
]);
```

Return `200 []` for no rows, not `404`.

### B6.2 Dashboard analytics (P1-04, P1-05)

- **Present today** = `AttendanceLog.countDocuments({ dateKey: today, absent: false })`.
- **Late/OT/UT today** = counts of rows with the respective minutes > 0 (they can overlap; that is expected and documented).
- **Absent today** = `activeEmployeesScheduledFor(today) − presentEmployeeIds.length`. This is the missing piece: employees with no log must appear.
- **Donut** = a partition: `onTime`, `late`, `absent`, `noRecord`. Do not add OT/UT to the pie.
- **Weekly series** = one aggregation grouped by `dateKey`/day-of-week with `$sum` conditions.
- Optional: cache for 30–60 s and invalidate on attendance write.

### B6.3 Status helper (P1-06)

Backend returns flags, not a single label:

```json
{ "absent": false, "late": true, "overtime": true, "undertime": false }
```

The frontend `deriveStatus()` renders all true flags as badges. No precedence contest between pages.

### B6.4 Payroll endpoints (P1-08, P1-11, P1-12)

```
GET /api/v1/employees/:employeeId/payrolls
  → 200 [ { periodKey, periodLabel, grossPay, netPay, daysWorked } ] sorted by periodKey desc

GET /api/v1/employees/:employeeId/payrolls/:periodKey
  → 200 { ... PayrollPeriod, employee: { id, name, position, basicPay } }
  → 404 only if the employee does not exist; 200 with null data if the period is not yet computed
```

Keep `grossPay`, `netPay`, and every line item in the response. The client renders them; it must not recalculate.

---

## B7 — Notifications and calendar

**Notifications (P1-19):** either implement `GET /api/v1/notifications`, `PATCH /:id/read`, `DELETE /:id` against the existing `Notifications` model, or delete the model and label the page demo-only. If implemented, add `recipientRole`/`recipientId`, `read`, `type` enum, and create notifications on attendance events.

**Calendar (P1-22):** move the single holiday source to a collection (`Holiday`) or a versioned JSON file keyed by date, and expose:

```
GET /api/v1/calendar/holidays?year=2026
→ 200 [ { date: '2026-12-25', name: 'Christmas Day', type: 'REGULAR_HOLIDAY', multiplier: 2 } ]
```

Delete the duplicates in `Admin_Frontend/src/views/Calendar.vue` and `src/data/data.json`. The payroll engine must read the same source.

---

## B8 — Seeder (P1-24)

Rewrite `seeder.js`:

1. Connect with `DATABASE_URI`.
2. Find the employee by normalized email. If absent, **exit with an error** — do not invent an `ObjectId`.
3. Build daily logs through the payroll engine (or call the same service), not hand-written numbers.
4. Upsert by `{ employeeId, periodKey }`.
5. Refuse to run when `NODE_ENV === 'production'` unless `ALLOW_SEED=true`.

**Verify:** running it twice produces the same rows (idempotent), and `employeeId` resolves to a real employee.

---

## B9 — Route mounting (summary)

After the changes, `app.js` should look like:

```js
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const corsOptions = require('./config/corsOptions');
const { verifyJWT, permit } = require('./middleware/auth');
const { ROLES } = require('./shared/constants/roles');
const errorHandler = require('./middleware/errorHandler');

const app = express();
app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/health', (req, res) => res.json({ ok: true }));

app.use('/api/v1/auth', require('./routes/auth.routes'));
app.use('/api/v1/employees', verifyJWT, permit(ROLES.ADMIN), require('./routes/employee.routes'));
app.use('/api/v1/attendance', verifyJWT, require('./routes/attendance.routes'));
app.use('/api/v1/payroll', verifyJWT, permit(ROLES.ADMIN), require('./routes/payroll.routes'));
app.use('/api/v1/dashboard', verifyJWT, permit(ROLES.ADMIN), require('./routes/dashboard.routes'));
app.use('/api/v1/notifications', verifyJWT, require('./routes/notification.routes'));
app.use('/api/v1/calendar', verifyJWT, require('./routes/calendar.routes'));

app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }));
app.use(errorHandler);
module.exports = app;
```

Keep the old `/admins`, `/employees`, `/test` mounts only as a temporary compatibility layer with a `Deprecation` header; remove them after the frontend migrates.

---

## B10 — Bootstrap, logging, shutdown (P2-03, P2-09)

```js
// server.js
const mongoose = require('mongoose');
const app = require('./app');

const PORT = Number(process.env.PORT || 3500);

async function connectWithRetry(attempt = 1) {
  try {
    await mongoose.connect(process.env.DATABASE_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('DB connected');
  } catch (err) {
    console.error(`DB connect failed (attempt ${attempt})`);
    if (attempt >= 5) throw err;
    await new Promise((r) => setTimeout(r, Math.min(30000, 1000 * 2 ** attempt)));
    return connectWithRetry(attempt + 1);
  }
}

(async () => {
  await connectWithRetry();
  const server = app.listen(PORT, () => console.log(`API on ${PORT}`));

  const shutdown = async (signal) => {
    console.log(`${signal} received`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
})().catch((err) => { console.error(err); process.exit(1); });
```

Remove or fix `middleware/logEvents.js` (`HH::mm:ss` typo, never imported). Prefer `pino` + request ids.

---

## B11 — Backend verification checklist

Run in order; all must pass before moving to `04`.

- [ ] `node --check` on every `.js` file (excluding `node_modules`).
- [ ] `POST /admins/auth/signup` → `404`.
- [ ] Login → 200; wrong password and unknown email both → generic `401`.
- [ ] Protected route without token → `401 UNAUTHENTICATED`; with expired token → `401 TOKEN_EXPIRED`.
- [ ] `GET /admins/employees` contains no `password`.
- [ ] `POST /test/addData` anonymously → `404`.
- [ ] Create employee with empty `workingDays` → `422`.
- [ ] Create valid employee → `201`; duplicate email (different case) → `409`.
- [ ] Post attendance twice for the same employee/date → one `AttendanceLog`, one `PayrollPeriod`.
- [ ] Post attendance for a new month → `PayrollPeriod.periodKey` is `YYYY-MM`, sorted correctly.
- [ ] Payroll detail returns the same `grossPay` as the sum of `AttendanceLog.grossDayPay`.
- [ ] `GET /health` → `{ ok: true }` with the DB up.
- [ ] Kill the DB → server retries, does not crash on boot; SIGTERM exits cleanly.
