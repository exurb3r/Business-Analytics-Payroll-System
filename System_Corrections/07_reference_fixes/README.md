# 07 — Reference Fixes

These are **templates**, not a complete application. They implement the highest-risk parts of the design-doc-aligned rebuild:

- one integer-money payroll calculator;
- payroll run lifecycle with immutable payslips;
- auth with httpOnly cookies and token rotation;
- models with the right identity, unique indexes, and sensitive-field defaults;
- React auth context, route guards, API client, design tokens, and payslip primitives.

## What is included

### Server (`server/`)

| File | Purpose |
|---|---|
| `src/config/env.js` | Fail-fast env validation; separate access/refresh secrets |
| `src/config/database.js` | Mongo connection helpers |
| `src/shared/constants/*` | String roles, payroll status, attendance status |
| `src/shared/errors/AppError.js` | Stable error codes/statuses |
| `src/shared/utils/money.js` | Integer minor-unit parsing/formatting |
| `src/shared/utils/dates.js` | Asia/Manila date keys, UTC midnight, HH:mm minutes |
| `src/middleware/authenticate.js` | Bearer/cookie JWT + active user + tokenVersion |
| `src/middleware/authorize.js` | Role guard |
| `src/middleware/validate.js` | Zod validation middleware |
| `src/middleware/error.js` / `notFound.js` | Envelope-preserving errors |
| `src/modules/users/user.model.js` | Login/role account, `passwordHash` hidden |
| `src/modules/employees/employee.model.js` | HR/pay record linked to `userId`, bank hidden |
| `src/modules/attendance/attendance.model.js` | One row per employee-day, approval status |
| `src/modules/payroll/payPeriod.model.js` | Pay period |
| `src/modules/payroll/payrollRun.model.js` | Run lifecycle, unique period |
| `src/modules/payroll/payslip.model.js` | Snapshot payslip, unique run+employee |
| `src/modules/payroll/adjustment.model.js` | Allowance/bonus/deduction/loan |
| `src/modules/payroll/payroll.calculator.js` | **Pure** integer-money calculator |
| `src/modules/payroll/payroll.service.js` | Create/calculate/approve/pay + locks + audit |
| `src/modules/settings/settings.model.js` / `settings.seed.js` | Effective-dated policy tables |
| `src/modules/audit/*` | Append-only audit log |
| `src/modules/auth/*` | Login/refresh/logout/change password |
| `src/modules/users/user.routes.js` | `/me` and `/me/password` |
| `src/scripts/seed-admin.js` | First admin only; no public signup |
| `src/scripts/seed-settings.js` | Seed sample effective-dated tables |
| `src/app.js` / `src/server.js` | Minimal runnable bootstrap |
| `tests/payroll.calculator.test.js` | Canonical payroll fixtures |

### Client (`client/`)

| File | Purpose |
|---|---|
| `src/lib/apiClient.js` | Axios instance, envelope unwrap, 401 refresh, typed errors |
| `src/main.jsx`, `index.html`, `vite.config.js`, `package.json` | Minimal Vite bootstrap for the reference client |
| `src/features/auth/AuthContext.jsx` | Session restore, login/logout, role checks |
| `src/features/auth/guards/*` | Protected route, role guard, role home, must-change-password |
| `src/app/router.jsx` | Design-doc route contract (admin + employee) |
| `src/config/navigation.js` | One source for nav items + allowed roles |
| `src/components/common/DashboardLayout.jsx` | Retro/editorial shell |
| `src/styles/tokens.css` | Paper/teal/ink/vermilion tokens, buttons, tables, print |
| `src/components/common/CurrencyText.jsx` | One money formatter |
| `src/features/payroll/components/RunStatusBadge.jsx` | Lifecycle badges |
| `src/features/payslips/components/PayslipBreakdown.jsx` | Printed-slip layout |

## What is intentionally not included

- CRUD controllers/routes for employees, attendance, payroll, payslips, settings, audit, dashboard. The guides provide the endpoint contracts and service shape; build them in the order in `06_rollout_and_tests.md`.
- PDF generation implementation (`pdfkit` is in `package.json`; generate from the stored payslip snapshot).
- React feature pages beyond login, change password, and the route scaffold. Replace every `PlaceholderPage` in `router.jsx`.
- Bank encryption implementation. Set `BANK_ENCRYPTION_KEY` and implement field-level encryption before storing real bank data; the reference server can boot without it only because no bank field is written yet.
- Migrations. See `06_rollout_and_tests.md` §P10.

## How to use

1. Read the file header and the corresponding step in `03_backend_rebuild_guide.md` or `04_frontend_rebuild_guide.md`.
2. Copy into the new `server/` or `client/` folder, preserving paths.
3. Install dependencies from the reference `package.json` (or merge into your own).
4. Run `npm test` in `server/`; the calculator tests must pass before any payroll UI work.
5. Do not copy the prototype's CommonJS modules or Vue components into this structure.

## Important assumptions

- MongoDB runs as a **single-node replica set** in development and CI, because approval uses transactions. If it does not, the service throws a clear error instead of silently writing partial state.
- Money is integer **centavos** everywhere. Do not pass pesos into the calculator.
- The sample SSS/PhilHealth/HDMF/tax values are placeholders. Replace them with the employer's effective-dated tables and get sign-off.
- `pdfkit` is listed but the PDF renderer must be implemented against the stored payslip snapshot.
- The reference `server/src/app.js` only mounts auth/users; the remaining mounts are commented with the required order.
