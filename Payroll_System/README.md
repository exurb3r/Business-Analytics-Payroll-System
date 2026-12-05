# Payroll System

MERN payroll system built from `../mern-project-architecture-and-design.md` and the contracts in
`../System_Corrections/`. The Vue prototype in `../Business Analytics Prototype/` is reference
material only; no code is added there.

**Current phase:** Release — Testing and Release (`PS-1007` next). The acceptance script and its
dry run are in `docs/ACCEPTANCE.md`; see `Step-by-step-development/STATUS.md` for the live
tracker.

---

## Stack

- React 19 + Vite, plain CSS, no component library
- Node.js 22 + Express 5 + Mongoose, ES modules
- MongoDB 7 (single-node replica set for transactions)
- pnpm workspace (`client`, `server`)
- Vitest + Supertest + Testing Library

---

## Local setup

Prerequisites: Node 20+ (22 recommended), pnpm, Docker Desktop (optional if MongoDB is already
available).

```bash
# from the repository root
cd Payroll_System
corepack enable
pnpm install

# environment files (never commit these)
cp server/.env.example server/.env
cp client/.env.example client/.env

# local Mongo replica set (skip if you already run one)
docker compose up -d

# create the first admin (requires ADMIN_EMAIL and ADMIN_PASSWORD in server/.env)
pnpm seed:admin

# effective-dated settings tables
pnpm seed:settings

# optional demo employees (requires EMPLOYEE_SEED_PASSWORD in server/.env)
pnpm seed:employees

# run both apps
pnpm dev
```

- Client: http://localhost:5173
- API: http://localhost:3500/api
- Health: http://localhost:3500/api/health

Change the placeholder secrets in `server/.env` before using anything beyond local development.

If port 27017 is already used by a standalone MongoDB, either stop it and run
`docker compose up -d`, or point `MONGODB_URI` at the existing instance for phases that do not
need transactions. Payroll approval transactions need a replica set from phase P5 onward.

---

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Run client and server together |
| `pnpm dev:client` / `pnpm dev:server` | Run one app |
| `pnpm build` | Production client build |
| `pnpm test` | Server tests, then client tests |
| `pnpm check` | `node --check` over every server source file |
| `pnpm seed:admin` | Create the first admin (phase P1) |
| `pnpm seed:settings` | Seed effective-dated tables (phase P4) |
| `pnpm seed:employees` | Optional demo employees with linked logins |

---

## Structure

```text
Payroll_System/
├── client/                 React + Vite
│   ├── src/app/            App, providers, router
│   ├── src/components/     ui/ primitives, common/ app-aware pieces
│   ├── src/config/         env, routes, navigation, roles
│   ├── src/features/       auth, dashboard, employees, attendance, payroll, payslips,
│   │                       profile, settings, users, audit
│   ├── src/lib/            api client, auth events
│   ├── src/pages/          status pages (403, 404, session expired)
│   ├── src/styles/         tokens, global CSS, print CSS
│   └── tests/
├── server/                 Express + Mongoose
│   ├── src/config/         env validation, database
│   ├── src/middleware/     auth, validation, errors, logging
│   ├── src/modules/        auth, users, employees, audit
│   ├── src/shared/         constants, errors, http, utils
│   ├── src/app.js          app wiring
│   ├── src/server.js       process bootstrap
│   └── tests/
├── Step-by-step-development/   build plan and tracker
└── docs/                   API, roles, payroll rules (built in phases)
```

---

## Conventions

The full rules live in `Step-by-step-development/00_BUILD_CONVENTIONS.md`. The short version:

- API base is `/api`; success is `{ success, data, meta? }`; errors are
  `{ success: false, error: { code, message, details? } }`.
- Roles are `admin` and `user` constants.
- Money is integer minor units (centavos) named `*Minor`.
- Business dates are `dateKey` strings (`YYYY-MM-DD`, `Asia/Manila`).
- Only the payroll calculator computes pay; the client renders server totals.
- Authorization is enforced on the server; client guards are convenience only. The matrix is
  in [`docs/ROLES.md`](docs/ROLES.md).
- No public signup, no secrets in logs, no mock data presented as live.

---

## Design

Warm paper, muted teal, charcoal ink, vermilion accent. Space Grotesk display, DM Sans body,
thin ink borders, offset shadows used sparingly, tabular money. Tokens live in
`client/src/styles/tokens.css`. Contrast-safe text tokens are used on accent surfaces, and
`client/src/styles/print.css` strips application chrome and colour for payslip printing.

---

## Notes

- `server/.env` and `client/.env` are ignored; only `.env.example` is committed.
- The local Mongo must be a replica set for payroll approval transactions. `docker-compose.yml`
  starts a single-node set named `rs0`.
- Authentication is cookie-based (`ba_access`, `ba_refresh`); no token is stored in
  `localStorage`.
- The first admin is created only by `pnpm seed:admin`; there is no public signup route.
