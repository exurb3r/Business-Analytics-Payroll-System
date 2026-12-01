# Payroll System Architecture (MERN, Role-Based Access)

A payroll system built on a MERN stack using **pure JavaScript** (no TypeScript), **React + Vite** (no Next.js), **Express**, and **MongoDB (Mongoose)**.
The UI is built from reusable components with plain React and CSS. No MUI, shadcn/ui, or other component libraries.

**Package manager:** pnpm, with a workspace containing `client` and `server` (see section 7).

**Two roles:** Admin (payroll/HR staff) and User (Employee).

---

## 1. Product scope

### MVP

| Module | What it does |
|---|---|
| Auth | Login, logout, token refresh, change password |
| Users | Admin creates accounts, assigns roles, deactivates accounts |
| Employees | HR record per employee: department, position, pay rate, bank details |
| Attendance | Daily time records (DTR) or timesheets, with admin approval |
| Payroll | Pay periods and payroll runs: compute, review, approve, lock |
| Payslips | Per-employee, per-period payslip with PDF download |
| Audit | Log of sensitive actions (who changed what, and when) |

### Later

Leave management, loans and cash advances, overtime rules, reports and exports, 13th-month/bonus runs, email delivery of payslips.

---

## 2. Roles and access model

Every login is a `User` document with a `role`. Every employee is a separate `Employee` (HR) document linked to a user. This keeps account concerns (login, role) apart from HR and pay concerns (salary, bank).

| Role | Value | Purpose |
|---|---|---|
| Admin | `admin` | Manages employees, attendance, payroll runs, and settings |
| User (Employee) | `user` | Sees only their own profile, attendance, leave, and payslips |

Roles are constants, never raw strings in code. Adding a role later (e.g. `accountant`, `manager`) is a one-file change.

### Permission matrix (starting point, adjust to your needs)

| Action | Admin | User (Employee) |
|---|:---:|:---:|
| Log in, change own password | ✓ | ✓ |
| View own profile | ✓ | ✓ |
| Edit own contact details (phone, address) | ✓ | ✓ |
| Edit salary, position, bank details | ✓ | ✗ (can request a change) |
| Create / deactivate users, change roles | ✓ | ✗ |
| Create / edit employee records | ✓ | ✗ |
| Submit own attendance / time entries | ✓ | ✓ |
| Approve or correct attendance | ✓ | ✗ |
| Submit own leave request | ✓ | ✓ |
| Approve leave | ✓ | ✗ |
| Create and run payroll, approve, lock | ✓ | ✗ |
| View all payslips | ✓ | ✗ |
| View and download **own** payslips | ✓ | ✓ |
| Manage deduction/tax/contribution settings | ✓ | ✗ |
| View audit logs and reports | ✓ | ✗ |
| Dashboard | Admin dashboard (payroll status, headcount, upcoming pay date) | Employee dashboard (latest payslip, attendance summary, leave balance) |

### Where access is enforced

Access control must live on the **server**. The client only hides UI for convenience; hiding a button is not security.

1. **Route level:** `authenticate` then `authorize(...roles)` middleware.
2. **Service level:** ownership checks. An employee can only read their own payslips, attendance, and leave. Compare the record's employee to `req.user`, never to an id sent by the client.
3. **Client level:** `ProtectedRoute` / `RoleGuard` to redirect and hide UI.

Payroll data is highly sensitive, so a failed ownership check should respond with `404` (or `403`) and never reveal whether another person's record exists.

### Shared role constants

```js
// server/src/shared/constants/roles.js
export const ROLES = Object.freeze({
  ADMIN: 'admin',
  USER: 'user',   // Employee
});

export const ALL_ROLES = Object.values(ROLES);
```

```js
// client/src/config/roles.js  (mirror of the server constants)
export const ROLES = Object.freeze({
  ADMIN: 'admin',
  USER: 'user',
});
```

### Server middleware

```js
// server/src/middleware/auth.middleware.js  -> who are you?
// Verifies the JWT, loads the user, rejects inactive accounts,
// attaches req.user ({ id, role, employeeId }).

// server/src/middleware/role.middleware.js  -> are you allowed?
export const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) return next(new UnauthorizedError());
  if (!allowedRoles.includes(req.user.role)) return next(new ForbiddenError());
  next();
};
```

```js
// Usage in routes
router.post('/runs', authenticate, authorize(ROLES.ADMIN), validate(createRunSchema), payrollController.createRun);
router.get('/me', authenticate, payslipController.listMine);               // scoped to req.user.employeeId in the service
router.get('/:id', authenticate, payslipController.getOne);                // service checks ownership unless admin
```

### Client guards

```jsx
// <ProtectedRoute />                  -> must be logged in
// <RoleGuard allow={[ROLES.ADMIN]} />  -> must have one of the roles

<Route element={<ProtectedRoute />}>
  <Route path="/dashboard" element={<DashboardRedirect />} />   {/* sends admin / employee to the right dashboard */}
  <Route path="/payslips" element={<MyPayslipsPage />} />
  <Route element={<RoleGuard allow={[ROLES.ADMIN]} />}>
    <Route path="/admin/employees" element={<EmployeesPage />} />
    <Route path="/admin/payroll" element={<PayrollRunsPage />} />
  </Route>
</Route>
```

---

## 3. Project structure

```text
payroll-system/
│
├── client/                          # React frontend (Vite)
│   ├── public/
│   │   └── images/
│   │
│   ├── src/
│   │   ├── app/
│   │   │   ├── App.jsx
│   │   │   ├── router.jsx           # Route tree + guards
│   │   │   └── providers.jsx        # AuthProvider, ToastProvider, etc.
│   │   │
│   │   ├── assets/
│   │   │   ├── images/
│   │   │   └── icons/
│   │   │
│   │   ├── components/              # Global reusable UI
│   │   │   ├── ui/                  # Generic, no business logic
│   │   │   │   ├── Button/
│   │   │   │   ├── Input/
│   │   │   │   ├── Select/
│   │   │   │   ├── DatePicker/
│   │   │   │   ├── Modal/
│   │   │   │   ├── Card/
│   │   │   │   ├── Badge/           # Role and status badges
│   │   │   │   ├── Table/
│   │   │   │   ├── Toast/
│   │   │   │   ├── Skeleton/
│   │   │   │   ├── Spinner/
│   │   │   │   └── Pagination/
│   │   │   │
│   │   │   └── common/              # App-aware shared pieces
│   │   │       ├── Navbar/
│   │   │       ├── Sidebar/         # Renders links based on role
│   │   │       ├── Footer/
│   │   │       ├── PageHeader/
│   │   │       ├── ConfirmDialog/
│   │   │       ├── CurrencyText/    # Consistent money formatting
│   │   │       ├── EmptyState/
│   │   │       └── ErrorBoundary/
│   │   │
│   │   ├── layouts/
│   │   │   ├── MainLayout.jsx
│   │   │   ├── AuthLayout.jsx       # Login / forgot password
│   │   │   └── DashboardLayout.jsx  # Sidebar + content shell
│   │   │
│   │   ├── features/                # Feature-based modules
│   │   │   ├── auth/
│   │   │   │   ├── components/      # LoginForm, ChangePasswordForm
│   │   │   │   ├── context/         # AuthContext.jsx
│   │   │   │   ├── guards/          # ProtectedRoute.jsx, RoleGuard.jsx
│   │   │   │   ├── hooks/           # useAuth.js, usePermission.js
│   │   │   │   ├── pages/           # LoginPage, UnauthorizedPage
│   │   │   │   ├── api/             # auth.api.js
│   │   │   │   └── index.js
│   │   │   │
│   │   │   ├── users/               # Admin: accounts and roles
│   │   │   ├── employees/           # Admin: employee records, salary, bank
│   │   │   │   ├── components/      # EmployeeTable, EmployeeForm, SalaryForm
│   │   │   │   ├── pages/           # EmployeesPage, EmployeeDetailsPage, CreateEmployeePage
│   │   │   │   ├── hooks/
│   │   │   │   ├── api/
│   │   │   │   └── index.js
│   │   │   │
│   │   │   ├── attendance/          # Employee: my timesheet. Admin: review/approve
│   │   │   ├── payroll/             # Admin: periods, runs, review, approve
│   │   │   │   ├── components/      # PayrollRunTable, RunSummaryCard, AdjustmentForm
│   │   │   │   ├── pages/           # PayrollRunsPage, RunDetailsPage, CreateRunPage
│   │   │   │   └── ...
│   │   │   ├── payslips/            # Employee: my payslips. Admin: all payslips
│   │   │   │   ├── components/      # PayslipCard, PayslipBreakdown
│   │   │   │   ├── pages/           # MyPayslipsPage, PayslipDetailsPage
│   │   │   │   └── ...
│   │   │   ├── profile/             # Any logged-in user: own profile
│   │   │   └── dashboard/
│   │   │       ├── pages/           # AdminDashboardPage, EmployeeDashboardPage
│   │   │       └── components/
│   │   │
│   │   ├── hooks/                   # Global hooks (useDebounce, useToast...)
│   │   ├── lib/                     # Shared setup (axios instance, query client)
│   │   ├── utils/                   # formatCurrency, formatDate, etc.
│   │   ├── config/
│   │   │   ├── roles.js
│   │   │   ├── navigation.js        # Nav items + allowed roles per item
│   │   │   └── env.js               # Reads import.meta.env
│   │   ├── styles/
│   │   │   ├── tokens.css           # Colors, spacing, type, shadows
│   │   │   └── global.css
│   │   │
│   │   └── main.jsx
│   │
│   ├── .env
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── server/                          # Node.js + Express backend
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js
│   │   │   └── env.js               # Validates env vars at startup
│   │   │
│   │   ├── modules/
│   │   │   ├── auth/                # login, logout, refresh, change password
│   │   │   ├── users/               # accounts, roles, /me
│   │   │   ├── employees/           # HR record, salary, bank details
│   │   │   ├── attendance/          # time records, approvals
│   │   │   ├── payroll/             # pay periods, runs, computation
│   │   │   ├── payslips/            # generated payslips, PDF
│   │   │   ├── settings/            # pay schedule, deduction/tax/contribution tables
│   │   │   └── audit/               # audit log writes and queries
│   │   │
│   │   ├── middleware/
│   │   │   ├── auth.middleware.js       # authenticate (verify JWT)
│   │   │   ├── role.middleware.js       # authorize(...roles)
│   │   │   ├── validate.middleware.js
│   │   │   ├── rateLimit.middleware.js  # Stricter on /auth routes
│   │   │   └── error.middleware.js
│   │   │
│   │   ├── shared/
│   │   │   ├── errors/              # AppError, UnauthorizedError, ForbiddenError...
│   │   │   ├── utils/               # money.js, dates.js, token helpers, asyncHandler
│   │   │   └── constants/           # roles.js, payrollStatus.js, attendanceStatus.js
│   │   │
│   │   ├── scripts/
│   │   │   └── seed-admin.js        # Creates the first admin account
│   │   │
│   │   ├── app.js                   # Express app (middleware + routes)
│   │   └── server.js                # Starts DB + HTTP server
│   │
│   ├── tests/
│   ├── .env
│   ├── .env.example
│   └── package.json
│
├── docs/
│   ├── API.md
│   ├── ROLES.md                     # Permission matrix, kept in sync with code
│   └── PAYROLL-RULES.md             # Formulas: gross, deductions, net, rounding
│
├── .gitignore
├── .npmrc                           # pnpm settings (e.g. engine-strict)
├── .nvmrc                           # Node version for everyone on the team
├── package.json                     # Root scripts + "packageManager" field
├── pnpm-lock.yaml                   # Single lockfile for the workspace (commit it)
├── pnpm-workspace.yaml              # Lists client and server as workspace packages
└── README.md
```

---

## 4. Frontend feature structure

Each feature owns its pages, components, API functions, hooks, and helpers. Other features import only from the feature's `index.js`.

```text
features/
└── payslips/
    ├── components/
    │   ├── PayslipCard.jsx
    │   ├── PayslipBreakdown.jsx       # Earnings, deductions, net pay
    │   └── PayslipFilters.jsx
    │
    ├── pages/
    │   ├── MyPayslipsPage.jsx         # Employee
    │   ├── PayslipDetailsPage.jsx
    │   └── AllPayslipsPage.jsx        # Admin
    │
    ├── hooks/
    │   └── usePayslips.js
    │
    ├── api/
    │   └── payslip.api.js
    │
    ├── utils/
    │   └── payslip.helpers.js
    │
    └── index.js
```

### Role-aware UI

```jsx
// features/auth/hooks/usePermission.js
export function usePermission() {
  const { user } = useAuth();
  const hasRole = (...roles) => !!user && roles.includes(user.role);
  return { hasRole, isAdmin: user?.role === ROLES.ADMIN };
}

// In a component
const { isAdmin } = usePermission();
{isAdmin && <Button onClick={openCreateRun}>New payroll run</Button>}
```

Sidebar items come from `config/navigation.js`, each with an `allowedRoles` array, so the menu and route guards share one source of truth.

---

## 5. Backend structure and data model

```text
modules/
└── payroll/
    ├── payrollRun.model.js
    ├── payrollRun.validation.js
    ├── payroll.routes.js
    ├── payroll.controller.js
    ├── payroll.service.js           # Lifecycle and orchestration
    ├── payroll.calculator.js        # Pure functions: gross, deductions, net (easy to unit test)
    ├── payroll.repository.js
    └── payroll.test.js
```

### Core collections

| Collection | Key fields |
|---|---|
| `users` | `email`, `passwordHash` (select: false), `role`, `isActive`, `mustChangePassword`, `lastLoginAt` |
| `employees` | `userId`, `employeeNo`, `name`, `department`, `position`, `employmentType`, `dateHired`, `payType` (monthly/daily/hourly), `baseRate`, `bank` (encrypted), `status` |
| `attendance` | `employeeId`, `date`, `timeIn`, `timeOut`, `hoursWorked`, `overtimeHours`, `status` (pending/approved/rejected), `approvedBy` |
| `payPeriods` | `startDate`, `endDate`, `payDate`, `status` |
| `payrollRuns` | `periodId`, `status`, `totals`, `createdBy`, `approvedBy`, `approvedAt` |
| `payslips` | `runId`, `employeeId`, `earnings[]`, `deductions[]`, `gross`, `net`, snapshot of rate used |
| `adjustments` | `employeeId`, `type` (allowance/bonus/deduction/loan), `amount`, `periodId`, `reason` |
| `auditLogs` | `actorId`, `action`, `entity`, `entityId`, `before`, `after`, `ip`, `createdAt` |

### Payroll rules that matter

- **Money is never a floating-point number.** Store amounts as integers in the smallest unit (e.g. centavos/cents) and convert only for display. Keep helpers in `shared/utils/money.js`. Decide the rounding rule once and document it in `PAYROLL-RULES.md`.
- **Run lifecycle:** `draft` → `calculated` → `approved` → `paid` (locked). Only `draft` and `calculated` runs can be recalculated.
- **Payslips are snapshots.** When a run is approved, store the rates, hours, and deduction amounts used. Later changes to an employee's salary must never alter past payslips. Fix mistakes with an adjustment in the next run or a reversal, not by editing history.
- **Keep the calculator pure.** `payroll.calculator.js` takes plain inputs and returns plain outputs, so it can be tested with many cases without a database.
- **Deduction and contribution rates are data, not code.** Keep tax and contribution tables in `settings` with effective dates so rate changes don't need a deploy.
- **Use a transaction** when approving a run (update run, create payslips, write audit log together). MongoDB transactions need a replica set, including in local development.
- **Prevent double processing:** one run per period, enforced with a unique index.

### Auth approach

- Passwords hashed with **bcrypt**.
- **Access token** (short-lived) plus **refresh token** (longer-lived), delivered in **httpOnly, SameSite cookies**, not `localStorage`.
- `authenticate` re-checks `isActive`, so a deactivated employee loses access immediately.
- The first admin is created by `seed-admin.js`. Only an admin can create accounts or change roles. New employee accounts get `mustChangePassword: true`.
- Guard against an admin demoting or deactivating the **last remaining admin**.

### Example API routes

| Method | Route | Access |
|---|---|---|
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Authenticated |
| POST | `/api/auth/refresh` | Public (valid refresh cookie) |
| GET / PATCH | `/api/users/me` | Authenticated |
| PATCH | `/api/users/me/password` | Authenticated |
| GET / POST | `/api/users` | Admin |
| PATCH | `/api/users/:id/role` | Admin |
| PATCH | `/api/users/:id/status` | Admin |
| GET / POST | `/api/employees` | Admin |
| GET / PATCH | `/api/employees/:id` | Admin |
| GET / POST | `/api/attendance/me` | Employee (own records) |
| GET / PATCH | `/api/attendance` and `/:id/approve` | Admin |
| GET / POST | `/api/payroll/runs` | Admin |
| POST | `/api/payroll/runs/:id/calculate` | Admin |
| POST | `/api/payroll/runs/:id/approve` | Admin |
| GET | `/api/payslips/me` | Employee (own payslips) |
| GET | `/api/payslips/:id` and `/:id/pdf` | Owner or Admin |
| GET | `/api/payslips` | Admin |
| GET | `/api/audit-logs` | Admin |

### Consistent response and error shape

```json
{ "success": true, "data": {}, "meta": { "page": 1, "limit": 20, "total": 84 } }
{ "success": false, "error": { "code": "FORBIDDEN", "message": "You do not have access to this resource." } }
```

Use `401` for "not logged in" and `403` for "logged in but not allowed".

### Security checklist for payroll data

- Encrypt bank account details at rest (field-level) and exclude them from default queries (`select: false`).
- Never log salary amounts or full request bodies.
- Write an audit log entry for every salary change, role change, attendance override, and payroll run action.
- Set `helmet`, strict `cors`, and `express-rate-limit` (tighter on login).
- Serve over HTTPS only; set `secure` cookies in production.
- Back up the database regularly and test restoring it.

---

## 6. Architecture notes

- Use `.jsx` for React components and `.js` for regular JavaScript files.
- Use ES modules (`"type": "module"`) on both client and server.
- Keep shared UI components generic and reusable; keep feature-specific components inside their feature folder.
- Pages compose components rather than contain all UI logic.
- Controllers handle HTTP only: read the request, call a service, send the response.
- Services hold business logic, including ownership and role rules.
- Models and repositories handle database operations.
- Validate every request body, query, and param (Zod, Joi, or express-validator) before it reaches the controller.
- Never return `passwordHash`, bank details, or tokens in API responses unless the endpoint exists for that purpose.
- Use plain CSS or CSS Modules for styling; no UI component library is required.
- Add libraries only when the project needs them. Typical picks: `react-router-dom`, `axios`, `mongoose`, `jsonwebtoken`, `bcrypt` (or `bcryptjs` to avoid native builds), `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, one validation library, and a PDF library (e.g. `pdfkit`) for payslips.
- Test the permission rules: each protected route needs a test for "no token" (401), "wrong role" (403), "allowed role" (200), and "employee requesting another employee's data" (404/403).
- Unit test `payroll.calculator.js` heavily (partial periods, overtime, zero hours, rounding).
- Keep `docs/ROLES.md` and `docs/PAYROLL-RULES.md` updated whenever rules change.

---

## 7. Tooling (pnpm workspace)

The repo is a pnpm workspace: one install at the root, one lockfile, and each app keeps its own `package.json`.

```yaml
# pnpm-workspace.yaml
packages:
  - client
  - server
```

```json
// package.json (root)
{
  "name": "payroll-system",
  "private": true,
  "packageManager": "pnpm@<your version>",
  "engines": { "node": ">=20" },
  "scripts": {
    "dev": "pnpm --parallel -r dev",
    "dev:client": "pnpm --filter client dev",
    "dev:server": "pnpm --filter server dev",
    "build": "pnpm --filter client build",
    "start": "pnpm --filter server start",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint",
    "seed:admin": "pnpm --filter server seed:admin"
  }
}
```

```json
// server/package.json (scripts)
{
  "type": "module",
  "scripts": {
    "dev": "node --watch src/server.js",
    "start": "node src/server.js",
    "seed:admin": "node src/scripts/seed-admin.js",
    "test": "vitest run"
  }
}
```

```json
// client/package.json (scripts)
{
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "lint": "eslint ."
  }
}
```

### Everyday commands

| Task | Command |
|---|---|
| Install everything | `pnpm install` |
| Run client and server together | `pnpm dev` |
| Add a package to the server | `pnpm --filter server add express mongoose` |
| Add a dev dependency to the client | `pnpm --filter client add -D vite` |
| Add a tool to the whole repo | `pnpm add -D -w eslint prettier` |
| Run one app's script | `pnpm --filter server test` |
| Create the first admin | `pnpm seed:admin` |
| Remove a package | `pnpm --filter server remove <package>` |

### Notes

- **Commit `pnpm-lock.yaml`.** Never commit `node_modules`. Do not mix in `npm install` or `yarn`, which would create a second lockfile.
- **Pin the pnpm version** with the `packageManager` field (use the version `pnpm -v` shows) and run `corepack enable` so everyone gets the same one.
- **Native build scripts:** recent pnpm versions do not run dependency install scripts by default. If a package such as `bcrypt` or `esbuild` (used by Vite) needs one, run `pnpm approve-builds` once and commit the result. Using `bcryptjs` avoids this for password hashing.
- **Strict dependencies:** pnpm only lets a package import what is listed in its own `package.json`. If something imports a package you never added, add it to the right app instead of hoisting.
- **Environment variables:** keep `.env` files per app (`client/.env`, `server/.env`) and commit the `.env.example` files only.
- **Deployment and CI:** use `pnpm install --frozen-lockfile` so builds fail if the lockfile is out of date.
- The README should list the setup steps: `corepack enable`, `pnpm install`, copy `.env.example` files, `pnpm seed:admin`, `pnpm dev`.

---

# Visual direction

## Retro / Editorial

**Modern utility. Old soul.**
A warm, tactile interface inspired by vintage print, old editorial layouts, and understated retro technology.

**Structure:** calm. **Energy:** restrained, with one loud accent.

Warm paper · Muted teal · Charcoal ink · Vermilion accent

### 1. Color system

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#EFE8DD` | Main background, warm paper |
| `--teal` | `#76ABAE` | Secondary surfaces, selected states |
| `--ink` | `#303841` | Text, borders, dark panels |
| `--vermilion` | `#FF5722` | Primary action, highlights, alerts |

Use the warm cream as the dominant surface. The teal supports the composition, and the orange is reserved for moments that deserve attention. Avoid using all four colors equally, or the interface gets noisy.

**Accessibility note:** cream text on `#FF5722` is only about 2.6:1 contrast, which fails WCAG AA. Charcoal text on vermilion is better (about 3.7:1) and acceptable for large or bold button labels. For small text or links on cream, define a darker accent token (e.g. `--vermilion-deep`) and check it with a contrast tool. Charcoal on cream (about 9.8:1) and charcoal on teal (about 4.6:1) are both fine.

**Semantic and role colors:** avoid adding new hues for roles. Differentiate with fill style instead:

| Use | Style |
|---|---|
| Admin badge | Charcoal fill, cream text |
| Employee badge | Teal fill, charcoal text |
| Inactive / disabled | Cream with dashed charcoal border, muted text |
| Destructive action | Vermilion (with a confirm dialog) |

```css
/* styles/tokens.css */
:root {
  --paper: #EFE8DD;
  --teal: #76ABAE;
  --ink: #303841;
  --vermilion: #FF5722;
  --vermilion-deep: #D93F0B;      /* small text / links on paper; verify contrast */

  --radius-sm: 4px;
  --radius-md: 6px;
  --border: 1px solid var(--ink);
  --shadow-sm: 3px 3px 0 var(--ink);
  --shadow-md: 4px 4px 0 var(--ink);

  --space-1: 4px;  --space-2: 8px;  --space-3: 12px;
  --space-4: 16px; --space-6: 24px; --space-8: 32px;

  --font-display: 'Space Grotesk', system-ui, sans-serif;
  --font-body: 'DM Sans', system-ui, sans-serif;
  --font-accent: Georgia, 'Times New Roman', serif;  /* swap for a web serif if desired */
}
```

### 2. Typography

- **Display:** Space Grotesk, distinctive and slightly technical, for headings.
- **Body:** DM Sans, readable and clean for interface text.
- **Editorial accent (optional):** a restrained serif for quotes, section labels, or occasional large text.

Typography should establish hierarchy without relying on oversized headings everywhere.

| Element | Suggested size |
|---|---|
| Page title | 32–40px |
| Section heading | 22–26px |
| Card heading | 16–20px |
| Body | 14–16px |
| Labels | 12–13px (avoid going below 12px) |

Use medium or semibold weights for headings. Avoid making every label uppercase or every heading bold. Self-host fonts or load only the weights you use (e.g. 400, 500, 600) to keep pages fast.

### 3. Layout and hierarchy

The interface should have a recognizable visual rhythm:

- A clear page title with a supporting description.
- Strong alignment and consistent spacing.
- Cards of varied importance, not identical boxes everywhere.
- Occasional asymmetry or editorial-style dividers.
- A visible distinction between primary content and secondary information.

Use a spacing scale in 4px or 8px increments. Keep content comfortably separated, but don't make every section excessively spacious.

**Dashboards by role:** the admin dashboard leads with system-wide numbers and recent activity; the employee dashboard leads with the person's own tasks and data. Same components, different content.

**Responsive:** design mobile-first. The sidebar collapses into a drawer on small screens, and tables scroll horizontally or collapse into stacked cards.

### 4. Shadows and surfaces

Retro doesn't mean every element needs a heavy shadow. Use:

- Thin charcoal borders.
- Subtle offset shadows on important cards or buttons only.
- Flat surfaces for most content (tables, lists, form fields).
- Slightly rounded corners rather than oversized pills.

```css
.card {
  background: var(--paper);
  border: var(--border);
  box-shadow: var(--shadow-md);
  border-radius: var(--radius-md);
}
```

This creates a tactile, printed-object feel without turning the interface into a cartoon.

### 5. Buttons and icons

Primary buttons use the vermilion accent. Use **one** primary button per view.

```css
.button-primary {
  background: var(--vermilion);
  color: var(--ink);
  border: var(--border);
  box-shadow: var(--shadow-sm);
  border-radius: var(--radius-sm);
  padding: 10px 18px;
  font-weight: 600;
  transition: transform 120ms ease, box-shadow 120ms ease;
}

.button-primary:hover {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 var(--ink);
}

.button-primary:active { transform: translate(3px, 3px); box-shadow: none; }

.button-primary:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}

.button-primary:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; }

@media (prefers-reduced-motion: reduce) {
  .button-primary { transition: none; }
}
```

Variants to define: `primary`, `secondary` (teal), `ghost` (border only), and `danger`.

For icons, use simple line icons with a consistent stroke weight. Don't mix outlined icons, filled icons, emojis, and decorative illustrations.

### 6. Feedback and microinteractions

Every meaningful interaction should communicate its state.

- **Buttons:** hover, pressed, focus, disabled, loading.
- **Forms:** inline validation and clear error messages.
- **Cards:** subtle hover movement only when clickable.
- **Toggles:** immediate visual feedback.
- **Notifications:** compact toast messages with clear status.
- **Loading:** skeletons or restrained progress indicators.
- **Access states:** a friendly "You don't have access to this page" screen (403) and a session-expired prompt (401) that returns the user to login.

Motion should be quick and purposeful, usually 120–200ms. Avoid excessive bouncing, floating cards, and animations that compete with the content. Respect `prefers-reduced-motion`.

### 7. Overlays

Modals, dropdowns, and drawers should feel like part of the same design system.

- Charcoal overlay behind dialogs, cream surface for the dialog itself.
- Orange only for the primary action or destructive emphasis.
- Clear title, concise description, and an obvious close or cancel action.
- Trap focus inside the dialog, close on `Esc`, and return focus to the trigger.
- Use `ConfirmDialog` for sensitive admin actions: changing a role, deactivating a user, deleting records.

### 8. Payroll-specific UI

- Use tabular figures for all money so columns align: `font-variant-numeric: tabular-nums;`. Right-align amounts in tables.
- Format currency in one place (`CurrencyText` / `formatCurrency`) and never in individual components.
- Style a payslip like a printed slip: cream paper surface, thin charcoal rules between earnings, deductions, and net pay, and the net pay as the single emphasized figure.
- Show payroll run status with badges (`draft`, `calculated`, `approved`, `paid`). Use vermilion only for the next action (e.g. "Approve run") and for warnings.
- Make irreversible actions (approve, lock, reverse) go through `ConfirmDialog` with a summary of totals and employee count.
- Add print styles for payslips (`@media print`): remove the sidebar, shadows, and colors, and keep ink on paper.
- Mask sensitive values (bank account) by default, e.g. `•••• 1234`, with an explicit reveal for admins.