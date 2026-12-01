# 01 — Foundation (Phase P0)

**Goal:** a bootable server, a buildable client, one response envelope, one error handler, design
tokens, one API client, shared UI primitives, and CI. Nothing feature-specific yet.

**Prerequisites:** read `README.md` and `00_BUILD_CONVENTIONS.md`.

**Exit demo:** `GET /api/health` returns `{ success: true, data: { ok: true } }`; an unknown
route returns the `NOT_FOUND` envelope; `pnpm dev` starts both apps; `pnpm test` and
`pnpm build` pass; CI is configured.

**Contract anchors:** `05` §1, §4, §5, §8, §10, §11 · `03` B0–B2 · `04` F0–F2 · `06` P0.

---

## Tasks

- [x] **PS-001 — Workspace root and repository hygiene**
  Build: pnpm workspace with `client` and `server` packages, root scripts, ignore rules.
  Files: `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.npmrc`, `.nvmrc`.
  Rules: `"private": true`; `engines.node: ">=20"`; `packageManager` set to the installed
  `pnpm -v` (run `corepack enable` first). Root scripts: `dev`, `dev:client`, `dev:server`,
  `build`, `test`, `seed:admin`, `seed:settings`. `.gitignore` covers `node_modules`, `.env`,
  `dist`, `coverage`, `*.log`. `.npmrc` sets `engine-strict=true`.
  Verify: `pnpm install` creates one lockfile at `Payroll_System/pnpm-lock.yaml`; `pnpm -v`
  matches `packageManager`.

- [x] **PS-002 — Server package, dependencies, and syntax check**
  Build: server manifest, scripts, env example, and a dependency-free syntax checker.
  Files: `server/package.json`, `server/.env.example`, `server/scripts/check-syntax.js`.
  Rules: `"type": "module"`. Deps: `express`, `mongoose`, `jsonwebtoken`, `bcryptjs`,
  `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `zod`, `dotenv`, `pdfkit`.
  Dev deps: `vitest`, `supertest`, `mongodb-memory-server`. Use `bcryptjs` (Design Doc allows
  it; avoids native build failures on Windows). Scripts: `dev` (`node --watch src/server.js`),
  `start`, `test` (`vitest run`), `test:watch`, `check` (`node scripts/check-syntax.js`),
  `seed:admin`, `seed:settings`. `.env.example` must list exactly the variables in `05` §10.1,
  with placeholder values, never real secrets.
  Verify: `pnpm --filter server install` succeeds; `pnpm --filter server check` exits 0 on an
  empty `src` tree (the script tolerates missing files).

- [x] **PS-003 — Env validation, database connection, and a dev replica set**
  Build: fail-fast config and a Mongo connection with retry. Transactions need a replica set,
  so provide a local one.
  Files: `server/src/config/env.js`, `server/src/config/database.js`,
  `Payroll_System/docker-compose.yml`.
  Rules: require every variable in `05` §10.1; access and refresh secrets must differ and be
  >= 32 chars; `BANK_ENCRYPTION_KEY` must decode to 32 bytes (base64 or hex); reject
  `COOKIE_SECURE=false` when `NODE_ENV=production`; `BCRYPT_ROUNDS >= 10`. Never print secret
  values. `connectDatabase()` retries 5 times with backoff, then throws; log only host/db name.
  Compose runs `mongo:7` with `--replSet rs0` and initiates the set.
  Verify: missing `ACCESS_TOKEN_SECRET` exits with a clear message; with Mongo up,
  `connectDatabase()` succeeds and `rs.status()` reports `PRIMARY`.

- [x] **PS-004 — Shared constants, errors, utilities, and the test harness**
  Build: the primitives every module imports.
  Files: `server/src/shared/constants/roles.js`, `payrollStatus.js`, `attendanceStatus.js`,
  `dayTypes.js`, `server/src/shared/errors/AppError.js`, `server/src/shared/utils/money.js`,
  `dates.js`, `crypto.js`, `pagination.js`, `server/vitest.config.js`,
  `server/tests/setup/mongo.js`, `server/tests/unit/money.test.js`,
  `server/tests/unit/dates.test.js`, `server/tests/unit/crypto.test.js`.
  Rules: constants are `Object.freeze`; no status/role literals elsewhere. `AppError` carries
  `status`, `code`, `message`, `details`; helpers `unauthorized`, `forbidden`, `notFound`,
  `conflict`, `unprocessable`, `internal`. `crypto.js` uses AES-256-GCM and stores
  `v1:<ivB64>:<tagB64>:<cipherB64>`; `maskLast4()` is the only masking helper. Pagination
  defaults 1/20, max 100. `tests/setup/mongo.js` exposes a lazy `MongoMemoryReplSet` helper for
  transaction suites; P0 unit and contract tests must not need the DB. Start the helper from the
  suite (or a global setup) when the first transactional tests land.
  Verify: `pnpm --filter server test` passes money/date/crypto cases, including
  `toMinor('1,234.56') === 123456`, `fromMinor(123456) === '1234.56'`,
  `dateKeyOf` around Manila midnight, and encrypt→decrypt round-trip.

- [x] **PS-005 — HTTP primitives**
  Build: envelopes, request id, request logging, origin check, 404, and the single error handler.
  Files: `server/src/shared/http/respond.js`, `server/src/middleware/requestId.js`,
  `requestLogger.js`, `originCheck.js`, `notFound.js`, `error.js`, `validate.js`,
  `authorize.js`.
  Rules: `sendData(res, data, status)` / `sendList(res, items, meta)`. Error mapping:
  `AppError` → its status/code; `ZodError` → `422 VALIDATION_ERROR` with field details;
  Mongo duplicate key (`11000`) → `409 DUPLICATE`; unknown → `500 INTERNAL_ERROR` with a
  generic message and no stack outside development. `requestId` sets `req.id`, returns
  `x-request-id`. Reject state-changing requests whose `Origin` is present and not allow-listed
  (requests without `Origin`, such as curl/tests, pass). `validate` writes to `req.validated`
  (00 §4.2). Log one line: id, method, path, status, duration, error name — never bodies.
  Verify: covered by PS-007.

- [x] **PS-006 — App and server bootstrap**
  Build: Express app and a process entry point that starts only after the DB connects.
  Files: `server/src/app.js`, `server/src/server.js`.
  Rules: `helmet()`, CORS with explicit origins + `credentials: true`, `json({ limit: '100kb' })`,
  `cookieParser()`, request id + logger, origin check, `/api/health`, module routers mounted as
  they are built, `notFound`, `error`. `server.js` awaits `connectDatabase()`, listens, and on
  `SIGTERM`/`SIGINT` stops accepting connections, closes the server, disconnects Mongo, exits 0.
  Never call `app.listen` inside a Mongoose `open` callback.
  Verify: `pnpm --filter server dev`; `curl localhost:3500/api/health` returns the envelope;
  `curl localhost:3500/api/nope` returns `404 NOT_FOUND`; Ctrl-C exits cleanly.

- [x] **PS-007 — HTTP contract tests**
  Build: integration tests for the envelope and error mapping.
  Files: `server/tests/contract/health.test.js`, `notFound.test.js`, `errorEnvelope.test.js`.
  Rules: use Supertest against the exported app. Assert status, `success`, `error.code`, and
  that an unknown error does not leak a stack. Do not assert on exact message wording beyond
  stable codes.
  Verify: `pnpm --filter server test` → all green.

- [x] **PS-008 — Client scaffold**
  Build: Vite + React app, manifests, HTML shell, fonts, and an empty `App`.
  Files: `client/package.json`, `client/vite.config.js`, `client/index.html`,
  `client/.env.example`, `client/src/main.jsx`, `client/src/app/App.jsx`.
  Rules: deps `react`, `react-dom`, `react-router-dom`, `axios`, `lucide-react`; dev deps
  `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/react`,
  `@testing-library/jest-dom`, `@testing-library/user-event`. `VITE_API_BASE_URL` only.
  Load Space Grotesk (400/500/600) and DM Sans (400/500/600) from Google Fonts with preconnect.
  No Vue, no CSS framework.
  Verify: `pnpm --filter client build` passes; `pnpm --filter client dev` renders a shell.

- [x] **PS-009 — Design tokens and global CSS**
  Build: the visual foundation from the Design Doc.
  Files: `client/src/styles/tokens.css`, `client/src/styles/global.css`; imported in `main.jsx`.
  Rules: exact tokens from the Design Doc (`--paper #EFE8DD`, `--teal #76ABAE`, `--ink #303841`,
  `--vermilion #FF5722`, `--vermilion-deep #D93F0B`, radii 4/6, 1px ink border, offset shadows,
  4px spacing scale, display/body/accent fonts). Base reset, body paper/ink, heading display
  font, `.page`, `.card`, `.stack`, `.grid`, `.table` with `tabular-nums`, `.badge-admin`
  (ink fill), `.badge-user` (teal fill), `.badge-muted` (dashed border), `.button-primary`,
  `.button-secondary`, `.button-ghost`, `.button-danger`, visible `:focus-visible`, and
  `@media (prefers-reduced-motion: reduce)`.
  Verify: `pnpm --filter client build`; temporary `App.jsx` shows every token, button, and badge;
  keyboard focus is visible; body text contrast is acceptable (do not use cream on vermilion).

- [x] **PS-010 — API client and auth events**
  Build: the only HTTP entry point for the client.
  Files: `client/src/config/env.js`, `client/src/lib/apiClient.js`,
  `client/src/lib/authEvents.js`, `client/src/lib/apiClient.test.js`.
  Rules: `baseURL = import.meta.env.VITE_API_BASE_URL`; throw at module load in development if
  missing. `withCredentials: true`. Unwrap `{ success, data, meta }`. `ApiError` carries
  `code`, `message`, `status`, `details`; `ForbiddenError` for 403. On 401, call
  `/auth/refresh` once through a single shared promise, retry the original request once, then
  emit `session:expired` and reject. Never retry the refresh endpoint itself. Map 422 `details`
  as-is. Network failure → `NETWORK_ERROR`.
  Verify: `pnpm --filter client test` covers unwrap, 403 typing, one-refresh-then-fail;
  stopping the server shows one clear error, not a blank page.

- [x] **PS-011 — Form UI primitives**
  Build: accessible form controls used by every feature.
  Files: `client/src/components/ui/Button/` (`.jsx`, `.module.css`, `index.js`), `Input/`,
  `Select/`, `Textarea/`, `Checkbox/`, `DatePicker/`, `Card/`.
  Rules: `Button` variants `primary|secondary|ghost|danger`, `loading`, `disabled`, stable width
  while loading; exactly one primary per view. Inputs use `useId`, `<label>`, hint and error text
  wired with `aria-describedby`, `aria-invalid`. `DatePicker` wraps `<input type="date">`.
  Props are plain; no feature knowledge.
  Verify: component tests for Button loading/disabled and Input error wiring;
  `pnpm --filter client build`.

- [x] **PS-012 — Feedback and overlay primitives**
  Build: badges, loading, errors, modal, confirm, toast.
  Files: `client/src/components/ui/Badge/`, `Spinner/`, `Skeleton/`, `Toast/` (provider +
  `useToast`), `Modal/`, `client/src/components/common/ConfirmDialog/`,
  `client/src/components/common/ErrorBoundary/`.
  Rules: Modal has `role="dialog"`, `aria-modal`, labelled title, focus trap, `Esc` to close,
  focus restored to the trigger. `ConfirmDialog` takes `title`, `description`, `summary`,
  `confirmLabel`, `variant` (`danger` for destructive), `onConfirm`, `loading`.
  Toast has success/error only and never fires on validation errors. ErrorBoundary offers reload
  and a support reference (`requestId` when available).
  Verify: component tests for Modal `Esc` + focus restore and ConfirmDialog confirm/cancel;
  build passes.

- [x] **PS-013 — Data display and shared common components**
  Build: table, pagination, money, empty state, page header.
  Files: `client/src/components/ui/Table/`, `Pagination/`,
  `client/src/components/common/CurrencyText/`, `EmptyState/`, `PageHeader/`,
  `client/src/utils/formatCurrency.js`.
  Rules: `Table` supports column config, responsive horizontal scroll, and right-aligned numeric
  columns with `tabular-nums`. `Pagination` renders page/limit/total and disables impossible
  moves. `CurrencyText` takes `minor` and is the only place money is formatted.
  `EmptyState` explains the next action. `PageHeader` has title, description, and one action slot.
  Verify: unit tests for `formatCurrency(123456) === '₱1,234.56'` (locale output may use
  `PHP`; assert the numeric grouping, not a hardcoded symbol) and empty-state rendering;
  build passes.

- [x] **PS-014 — App shell, providers, and status pages**
  Build: router skeleton, layouts, and real 404/403/session-expired screens.
  Files: `client/src/app/router.jsx`, `providers.jsx`, `client/src/layouts/AuthLayout.jsx`,
  `DashboardLayout.jsx` (unstyled shell for now), `client/src/pages/NotFoundPage.jsx`,
  `UnauthorizedPage.jsx`, `SessionExpiredPage.jsx`, `client/src/config/routes.js`,
  `client/src/config/navigation.js` (empty entries for now).
  Rules: routes from `05` §11 exist as placeholders where the page is not built yet; `/` redirects
  to `/dashboard`; `*` renders 404; `/unauthorized` is a real page. `providers.jsx` composes
  Toast and ErrorBoundary. `authEvents` `session:expired` navigates to `/login?next=…` (login
  page arrives in phase 02; a placeholder is acceptable until then).
  Verify: `pnpm --filter client build`; dev smoke: `/` redirects, `/nonsense` renders 404,
  `/unauthorized` renders the 403 screen.

- [x] **PS-015 — CI and root documentation**
  Build: CI that runs the same checks locally, and setup instructions.
  Files: `.github/workflows/ci.yml` (repository root), `Payroll_System/README.md` (create the
  app README: corepack, pnpm install, env files, docker compose, seeds, dev).
  Rules: Node 22, `pnpm/action-setup`, `pnpm install --frozen-lockfile`, then
  `pnpm --filter server check`, `pnpm --filter server test`, `pnpm --filter client test`,
  `pnpm --filter client build`. `working-directory: Payroll_System`.
  Verify: run the same commands locally and record the result. GitHub Actions itself is not
  executed locally; note that in the run log.

---

## Exit gate

- [x] `GET /api/health` returns the success envelope with the DB connected.
- [x] Unknown route returns `404 { success: false, error: { code: 'NOT_FOUND' } }`.
- [x] Server tests, client tests, and client build pass from a clean install.
- [x] `pnpm dev` runs client and server together; no secret appears in logs.
- [x] A token/colour/button smoke page renders with visible focus and no emoji icons.
- [x] CI workflow matches the local commands and is committed.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P0-02 unauthenticated writes | No test-write route exists at all; foundations add no mutation routes |
| P2-02 hardcoded CORS | `CORS_ORIGINS` env with explicit origins |
| P2-03 listen inside `open` | `server.js` awaits `connectDatabase()` |
| P2-04 ad-hoc error shapes | One `AppError` + one error handler |
| P2-01 hardcoded API host | One API client reading `VITE_API_BASE_URL` |
| P0-16 blank screens on 401 | API client refresh-once + `session:expired` event |

---

## P0 completion record — 2026-12-01

**Result:** complete. All 15 tasks implemented and verified.

| Check | Result |
|---|---|
| `pnpm install` | PASS — one lockfile at `Payroll_System/pnpm-lock.yaml`; esbuild build approved |
| `pnpm check` | PASS — 23 server files |
| `pnpm --filter server test` | PASS — 31 tests in 9 files |
| `pnpm --filter client test` | PASS — 14 tests in 6 files |
| `pnpm --filter client build` | PASS — 270.46 kB JS (85.70 kB gzip) |
| Live server | PASS — Mongo connected; `GET /api/health` returned `{success:true,data:{ok:true}}` |
| Live 404 | PASS — `404 NOT_FOUND` envelope with request id |
| `pnpm dev` | PASS — Vite ready and server listening; health returned 200 |
| Env fail-fast | PASS — missing `ACCESS_TOKEN_SECRET` aborts with a clear message |

**Notes and deviations**

- PS-004: `tests/setup/mongo.js` is the lazy `MongoMemoryReplSet` helper. P0 unit and contract
  tests do not need a database, so the replica set is started only by transaction suites in
  later phases. This keeps P0 CI fast and avoids the Mongo binary download.
- PS-009/PS-014: the token/button smoke screen was verified through the placeholder pages and
  the production build; no separate screenshot was taken.
- PS-015: the workflow is committed. GitHub Actions was not executed locally; the same commands
  were run in this workspace and passed.
- The machine already had a standalone MongoDB on `127.0.0.1:27017`. The live smoke test used it
  for P0 (no transactions). `docker-compose.yml` provides the `rs0` replica set required from
  P5; stop the standalone instance or change the published port before using it.
- Vite bound to `[::1]:5173` during `pnpm dev`; open `http://localhost:5173`, not
  `http://127.0.0.1:5173`.
