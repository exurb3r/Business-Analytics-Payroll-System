# 00 — Build Conventions

Non-negotiable rules for every phase. If code disagrees with this file, fix the code. If this
file disagrees with `../../System_Corrections/05_canonical_contracts.md` on a **contract** value
(schema field, route, formula), `05` wins; fix this file. For the payslip grouping conflict, the
resolution is `README.md` §2 CR-1.

---

## 1. The twelve invariants

1. `users` and `employees` are separate collections, linked by the unique `employees.userId`.
2. One `attendance` row per `(employeeId, dateKey)`.
3. One `payrollRun` per `periodId`; one `payslip` per `(runId, employeeId)`.
4. Every stored or returned money value is an integer minor unit (centavos).
5. Only `approved` attendance contributes to payroll.
6. One pure calculator computes money. No controller, model, page, or component duplicates it.
7. Tax is computed after SSS, PhilHealth, and HDMF.
8. Approved or paid payslips are immutable.
9. No public signup; no role from a request body; the last active admin cannot be removed.
10. No `passwordHash`, bank details, or tokens in default responses.
11. Sensitive actions write an audit row.
12. Application logs contain no secrets, tokens, passwords, full bodies, or salary amounts.

---

## 2. Stack and tooling

| Item | Choice |
|---|---|
| Language | JavaScript only (no TypeScript) |
| Client | React 19 + Vite, `.jsx` for components, plain CSS |
| Server | Node.js >= 20, Express 5, ES modules (`"type": "module"`) |
| DB | MongoDB 7 + Mongoose |
| Validation | Zod |
| Tests | Vitest + Supertest + `mongodb-memory-server`; React Testing Library |
| Package manager | pnpm workspace rooted at `Payroll_System/` |
| API base | `/api` |
| Icons | `lucide-react`, one stroke weight; no emoji |

Do not add a dependency without a task that needs it. Do not add TypeScript, Next.js, Vue,
Tailwind, MUI, shadcn, Redux, React Query, or a chart library.

---

## 3. Folder ownership

```text
server/src/
├── config/          env.js, database.js
├── middleware/      authenticate, authorize, validate, originCheck, error, notFound, requestId
├── shared/
│   ├── constants/   roles.js, payrollStatus.js, attendanceStatus.js, dayTypes.js
│   ├── errors/      AppError.js
│   ├── http/        respond.js
│   └── utils/       money.js, dates.js, crypto.js, pagination.js
├── modules/<feature>/
│   ├── <feature>.model.js
│   ├── <feature>.validation.js
│   ├── <feature>.routes.js
│   ├── <feature>.controller.js
│   ├── <feature>.service.js
│   ├── <feature>.repository.js      # only when queries are non-trivial
│   └── <feature>.dto.js             # only when the response is not 1:1
├── app.js
└── server.js
```

```text
client/src/
├── app/             App.jsx, router.jsx, providers.jsx
├── components/
│   ├── ui/          Button, Input, Select, Card, Badge, Table, Modal, Toast, ...
│   └── common/      Navbar, Sidebar, PageHeader, CurrencyText, EmptyState, ErrorBoundary
├── features/<feature>/
│   ├── api/         <feature>.api.js
│   ├── hooks/       use<Feature>.js
│   ├── components/
│   ├── pages/
│   └── index.js
├── hooks/           global hooks only
├── lib/             apiClient.js, authEvents.js
├── utils/           formatCurrency.js, formatDate.js, status.js
├── config/          roles.js, navigation.js, routes.js
├── styles/          tokens.css, global.css
└── main.jsx
```

A feature imports from another feature only through that feature's `index.js`.

---

## 4. Server request flow

```text
route → authenticate → authorize(...roles) → validate({ body, query, params })
      → controller (HTTP only) → service (rules, ownership, transactions) → model
```

### 4.1 Route skeleton

```js
// modules/employees/employee.routes.js
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './employee.controller.js';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
  listEmployeesQuery,
} from './employee.validation.js';

const router = Router();
router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listEmployeesQuery }), controller.list);
router.post('/', validate({ body: createEmployeeSchema }), controller.create);
router.get('/:id', controller.getOne);
router.patch('/:id', validate({ body: updateEmployeeSchema }), controller.update);

export default router;
```

### 4.2 Validation writes to `req.validated`

Express 5 makes `req.query` a read-only getter. Do **not** assign back to `req.body`,
`req.query`, or `req.params`. Write the reference `validate.js` so it stores parsed output:

```js
// middleware/validate.js
import { unprocessable } from '../shared/errors/AppError.js';

export function validate({ body, query, params }) {
  return (req, _res, next) => {
    const out = {};
    for (const [key, schema] of Object.entries({ body, query, params })) {
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) {
        return next(unprocessable(
          result.error.issues.map((issue) => ({
            field: issue.path.join('.') || key,
            message: issue.message,
          }))
        ));
      }
      out[key] = result.data;
    }
    req.validated = out;
    next();
  };
}
```

Controllers read `req.validated.body`, `req.validated.query`, `req.validated.params`. No
controller reads `req.body` or `req.query` directly.

### 4.3 Controller skeleton

```js
export async function create(req, res) {
  const employee = await employeeService.create(req.validated.body, actorOf(req));
  sendData(res, employee, 201);
}

function actorOf(req) {
  return { actorId: req.user.id, role: req.user.role, ip: req.ip, requestId: req.id };
}
```

Controllers never contain business rules, never compute money, and never return a raw Mongoose
document.

### 4.4 Service skeleton

```js
export async function create(input, actor) {
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // 1. validate business rules (uniqueness beyond the index, schedule, rate)
      // 2. create linked documents
      // 3. write audit in the same session
      created = await Employee.create([doc], { session });
      await writeAudit({ ... }, { session });
    });
    return employeeDto(created);
  } finally {
    await session.endSession();
  }
}
```

Services throw `AppError` subclasses. They never touch `req`/`res`.

### 4.5 Response helpers

```js
// shared/http/respond.js
export const sendData = (res, data, status = 200) =>
  res.status(status).json({ success: true, data });

export const sendList = (res, items, meta) =>
  res.json({ success: true, data: items, meta });
```

`meta` is present only for lists: `{ page, limit, total, totalPages }`. Empty list is
`200 { success: true, data: [], meta: { total: 0 } }`, never `404`.

Errors are thrown, never shaped by controllers. `middleware/error.js` produces:

```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] } }
```

---

## 5. Identity, auth, and ownership

- `ROLES.ADMIN` / `ROLES.USER` only. No raw role strings, no numeric roles.
- Access cookie `ba_access` (15m), refresh cookie `ba_refresh` (7d), both `httpOnly`,
  `sameSite: 'lax'`, `secure` from env, `path: '/'`.
- Token payload: `{ sub: userId, role, tokenVersion, type: 'access' | 'refresh' }`.
- `authenticate` verifies the token, loads the user, rejects `isActive === false`, compares
  `tokenVersion`, and resolves `employeeId` from `Employee.findOne({ userId })`.
- **Do not store `employeeId` on `users`** (D-2). One link: `employees.userId`.
- `authorize(...roles)` only checks role. Ownership is checked in the service:

```js
if (actor.role !== ROLES.ADMIN && payslip.employeeId.toString() !== actor.employeeId) {
  throw notFound('NOT_FOUND');   // do not reveal existence
}
```

- Employee routes derive `employeeId` from `req.user`, never from body or query.

---

## 6. Money

```js
// shared/utils/money.js
roundMinor(value)                 // Math.round; line-level only
toMinor('1,234.56')               // 123456
fromMinor(123456)                 // '1234.56'
assertMinor(value, field, opts)   // integer, >= 0 (or > 0)
formatMinor(minor)                // server-side debugging only
```

Rules:

- Names end in `Minor`: `baseRateMinor`, `amountMinor`, `grossMinor`, `netMinor`.
- Never send or store `1234.56` for money.
- Round a line, then sum rounded lines. Never round a `perMinute` rate before multiplying.
- Clamp a net at zero and record a warning; never store a negative amount.
- One client formatter: `formatCurrency(minor)` using `Intl.NumberFormat('en-PH', …)`.
  Components receive minor units and render through `CurrencyText`.

---

## 7. Dates and times

- Business timezone `Asia/Manila`; business key `YYYY-MM-DD`.
- Use `todayKey()`, `dateKeyOf(date)`, `utcMidnight(key)`, `assertDateKey`, `toMinutes('HH:mm')`,
  `fromMinutes`, `eachDateKey(start, end)` from `shared/utils/dates.js`.
- Query ranges on `dateKey`, not on `date`. Never mix `new Date('YYYY-MM-DD')` with local
  `T23:59:59`.
- Overnight only when `schedule.nightShift === true` and `timeOut <= timeIn`; add 1440 minutes.
- Timestamps (`createdAt`, `approvedAt`) are UTC and are never business-date inputs.

---

## 8. Payroll lifecycle

```text
draft --calculate--> calculated --approve--> approved --pay--> paid
```

- `calculate` allowed only from `draft` or `calculated`.
- `approve` allowed only from `calculated`; transactional with payslip freeze and audit.
- `pay` allowed only from `approved`.
- Any attendance edit in a period with a run in `calculated`/`approved`/`paid` → `409 PAYROLL_LOCKED`.
- Corrections are adjustments in a later period or a reversal run. Never edit a frozen payslip.
- Attendance updates are `pending` for employees, `approved` for admin entries.

---

## 9. Audit

Append-only `auditLogs`. Write in the same transaction as the mutation where one exists.

Required actions:

| Action string | Trigger |
|---|---|
| `user.role.update` | role change |
| `user.status.update` | activate/deactivate |
| `employee.create`, `employee.update` | HR record change |
| `employee.salary.update` | `baseRateMinor` or `payType` change |
| `employee.bank.reveal` | bank details revealed |
| `attendance.create`, `attendance.approve`, `attendance.reject`, `attendance.override` | attendance decisions |
| `payroll.period.create`, `payroll.period.close` | pay period changes |
| `payroll.create`, `payroll.calculate`, `payroll.approve`, `payroll.pay` | run lifecycle |
| `payroll.adjustment.create`, `payroll.adjustment.cancel` | period adjustments |
| `settings.update` | effective-dated settings change |

Audit payloads may contain salary values (admin-only read); application logs may not. Mask bank
values in audit before/after.

---

## 10. Logging

- Log one line per request: `requestId`, method, path, status, duration, `error.name`.
- Never log `req.body`, cookies, headers, tokens, password hashes, bank values, or money amounts.
- `requestId` middleware sets `req.id` (from `crypto.randomUUID()`), returns it in the
  `x-request-id` response header, and includes it in error envelopes only in development.

---

## 11. Frontend rules

- One API client (`lib/apiClient.js`). No component imports `axios` or knows the host.
- Every feature has `api/<feature>.api.js`; hooks own fetching; pages compose.
- The API client unwraps `{ success, data, meta }` and throws `ApiError`
  (`{ code, message, status, details }`). `403` throws `ForbiddenError`.
- On `401`: attempt refresh once, retry once, then emit `session:expired`; never loop.
- Every list view renders four distinct states: loading, empty, error, forbidden.
- Money: API values are minor units; use `<CurrencyText minor={…} />`. Never divide by 100 in a
  page, never recompute totals, never derive pay from attendance.
- Routes come from `config/routes.js`; navigation from `config/navigation.js` with
  `allowedRoles`. No route string guesses.
- Register a route for every page. `/` redirects, unknown paths render 404.
- Forms: client validation is convenience; map server `422 details` to fields by `field` path.
- Modals/confirm dialogs: focus trap, `Esc`, restore focus, `role="dialog"`, `aria-modal`.
- Use the tokens in `styles/tokens.css`; no new hues, no emoji, no CSS framework.

---

## 12. Tests

| Layer | Tool | Required for |
|---|---|---|
| Unit | Vitest | money, dates, minute engine, calculator, status derivation, validators |
| Integration | Vitest + Supertest + `MongoMemoryReplSet` | routes, auth, ownership, transactions, lifecycle |
| Component | Testing Library | guards, forms, currency, empty/error states |
| E2E (optional) | Playwright | login → employee → attendance → run → approve → payslip |

- Use `MongoMemoryReplSet` (not standalone `MongoMemoryServer`) in tests that touch transactions.
- Every protected route test covers: no token `401`, wrong role `403`, allowed `2xx`,
  cross-employee `404/403`, inactive user `401`.
- Test names state the rule, e.g. `rejects a second run for the same period`.
- Never assert on Mongoose internals or snapshots of HTML.

---

## 13. Commits

```text
PS-304: add attendance approval endpoints

- validate dateKey/timeOut rules
- add approve/reject service with audit
- tests: 401/403/200 + cross-employee 404
```

One task per commit. Do not mix formatting or unrelated refactors into a task commit.
