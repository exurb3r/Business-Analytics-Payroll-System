# Release checklist — PS-1007

**Release:** `v1.0.0` (proposed, not tagged)
**Runtime commit:** `28533dc` — 2026-12-05
**Prepared:** 2026-12-05
**Scope:** the handoff from build to a first production deployment of the Payroll System
(MERN). It records what was verified, how to deploy, how to back up and restore, which build to
fall back to, and what the product does not do yet.

This document adds documentation only; it changes no runtime code. The acceptance script and its
dry run live in `ACCEPTANCE.md`; the security evidence lives in `SECURITY-REVIEW.md`.

---

## 1. Release identity

| Field | Value |
|---|---|
| Version | `v1.0.0` (proposed; create the tag only after the sign-off in §10) |
| Runtime commit | `28533dc0f1899923f3ee59cf6168fc1d35a659a0` (`PS-1007 done`, 2026-12-05) |
| Release point | The commit that adds this document on top of `28533dc` |
| Node / pnpm | Node 22 (`>=20` in `package.json`), pnpm 12.6.0 |
| MongoDB | 7.x single-node replica set (the documented compose setup); transactions require a replica set |
| Server port | `3500` by default; API under `/api` |
| Client | Static Vite build in `client/dist`, served separately from the API |

The workspace packages still declare `version: 0.1.0`. They are private and unpublished, so the
declared version does not affect deployment; align them with the chosen tag if the team prefers
identical numbers.

---

## 2. Gate status

| Gate | State | Evidence |
|---|---|---|
| P0–P9 phase gates | Passed | Dates and results in `Step-by-step-development/STATUS.md` §1 and §6 |
| Release tasks PS-1001–PS-1007 | 7/7 written | `Step-by-step-development/11_TESTING_AND_RELEASE.md` |
| Permission matrix | Passed | 69 route-principal rows over 48 protected method/path pairs; `docs/TEST-MATRIX.md` |
| Calculator coverage | Passed | 92.32% statements/lines; all mandatory fixtures; 100 seeded property cases |
| Lifecycle + audit | Passed | `e2e.payroll.test.js`, `audit.test.js`; 226/226 server tests in 45 files |
| Security review | Passed | 11/11 controls; no open P0/P1/P2; four accepted risks in §9 |
| CI | Hardened | Node 22, frozen lockfile, drift guard, 30-minute timeout; clean-clone sequence green |
| Acceptance script | Passed 10/10 on a clean database (2026-12-05) | `docs/ACCEPTANCE.md` §5.1 |
| Product-owner acceptance sign-off | **Pending** | `docs/ACCEPTANCE.md` §5.1 sign-off row is blank |
| Release checklist | Complete | This document |

The only open release gate is the human acceptance sign-off. Nothing in the code or automated
suite is blocking; the phase and this release stay unsigned until the product owner accepts the
record in `ACCEPTANCE.md` §5.1.

### 2.1 Readiness checks (PS-1007 scope)

- [x] Every P0–P9 phase gate is checked in its phase file.
- [x] PS-1001–PS-1007 have evidence; the server, client, and build results are recorded.
- [x] No open P0/P1 security finding; accepted risks have an owner and date.
- [x] CI fails on tests, build, or lockfile drift, and passes the same commands from a clean clone.
- [x] The manual acceptance script exists and its dry run passed 10/10 on a clean database.
- [x] Every environment variable, its default, and its fail-fast rule are documented in §4.
- [x] The seed scripts, their order, and their production prohibitions are documented in §5.
- [x] Backup and restore were exercised and records compared in §7.
- [x] A rollback build and the rollback steps are identified in §8.
- [x] Known limitations and accepted risks are listed in §9.
- [x] Version number `v1.0.0` is proposed; the tag is deliberately not created.

### 2.2 Go-live actions (not release-readiness evidence)

These are performed at cutover and are intentionally unchecked here:

- [ ] Product owner signs `docs/ACCEPTANCE.md` §5.1.
- [ ] Production secrets and the bank key are generated fresh (never copied from `.env.example`).
- [ ] The sample SSS/PhilHealth/HDMF/tax tables and holiday calendar are replaced or approved.
- [ ] A production backup is taken and one restore is verified against it.
- [ ] The release artifact is deployed and the smoke checks in §6.4 pass.
- [ ] The tag is created on the signed release commit.

---

## 3. Pre-flight verification

Run from `Payroll_System/`. Record the date, commit, and output of each command in the release
record.

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm --filter server test
pnpm --filter client test
pnpm build
```

Results recorded on 2026-12-05 for the `28533dc` runtime code:

| Check | Result |
|---|---|
| Frozen install | exit 0; no `pnpm-lock.yaml` diff |
| Syntax check | 96 server files |
| Server tests | 226/226 passed in 45 files (includes the e2e lifecycle test) |
| Client tests | 83/83 passed in 18 files |
| Client build | exit 0; main chunk 359.54 kB |
| Lockfile drift guard | changed dependency specifier exits 1 |
| Failing test guard | empty filter and an invalid client source exit 1 |
| GitHub Actions | not executed in this environment; the identical commands and environment variables ran locally from a clean clone |

Do not deploy if any of these fail on the release commit. Re-run the command that failed; do not
skip tests or weaken assertions to make the gate pass.

---

## 4. Environment variables

Only `server/.env.example` and `client/.env.example` are committed; real `.env` files are ignored.
The values in the examples are **development placeholders** and must never be reused
(accepted risk O-3).

### 4.1 Server (`server/.env`)

| Variable | Required | Production value / rule | Fail-fast behavior |
|---|---|---|---|
| `NODE_ENV` | No, defaults to `development` | `production` | Any value other than `development`, `test`, `production` aborts startup |
| `PORT` | No, defaults to `3500` | The port the process manager exposes | Non-integer or outside 1–65535 aborts startup |
| `MONGODB_URI` | No default in code, but **set it explicitly** | `mongodb://<user>:<pass>@<host>:27017/payroll?replicaSet=rs0&authSource=payroll` | No production topology check; a standalone server starts but approve/pay transactions fail at runtime |
| `ACCESS_TOKEN_SECRET` | Yes | Fresh random value, at least 32 characters; 64 characters recommended | Missing, shorter than 32, or equal to the refresh secret aborts startup |
| `REFRESH_TOKEN_SECRET` | Yes | A different fresh random value | Same checks as above |
| `ACCESS_TOKEN_TTL` | No, defaults to `15m` | `15m` unless a reviewed change is agreed | Not validated |
| `REFRESH_TOKEN_TTL` | No, defaults to `7d` | `7d` unless a reviewed change is agreed | Not validated |
| `CORS_ORIGINS` | Yes | Exact client origin(s), comma-separated, e.g. `https://payroll.example.com` | Empty list aborts startup |
| `COOKIE_SECURE` | No, defaults to `false` | `true` | `NODE_ENV=production` with any other value aborts startup |
| `BCRYPT_ROUNDS` | No, defaults to `12` | `12` | Integer below 10 aborts startup |
| `BANK_ENCRYPTION_KEY` | Yes | Fresh 32-byte key, base64 or 64-character hex | Missing or not exactly 32 decoded bytes aborts startup |
| `ADMIN_EMAIL` | Seeds only | The real first-admin address | `seed:admin` exits 1 when missing |
| `ADMIN_PASSWORD` | Seeds only | 12+ characters; changed on first login | `seed:admin` exits 1 when missing or shorter than 12 |
| `EMPLOYEE_SEED_PASSWORD` | Demo seeds only | **Unset in production** | `seed:employees` exits 1 when missing |

Generate the secrets on the production host, not on a developer machine:

```bash
openssl rand -base64 48   # ACCESS_TOKEN_SECRET, then again for REFRESH_TOKEN_SECRET
openssl rand -base64 32   # BANK_ENCRYPTION_KEY (exactly 32 bytes)
```

- The two token secrets must differ; the startup check enforces it.
- `BANK_ENCRYPTION_KEY` encrypts bank account numbers with AES-256-GCM. Changing or losing it
  makes existing stored values unreadable; there is no re-encryption command in this release.
- Keep the secrets and the bank key in the deployment secret store, never in git, logs, or the
  database backup archive.
- Production requires HTTPS. `COOKIE_SECURE=true` cookies are only sent over TLS; terminate TLS
  at the reverse proxy and forward the correct client IP if rate limiting is kept at the app.

### 4.2 Client (`client/.env`)

| Variable | Required | Rule |
|---|---|---|
| `VITE_API_BASE_URL` | Yes at build time | Full API base URL, e.g. `https://payroll.example.com/api` |

Vite inlines this value into the bundle. Changing it requires rebuilding and redeploying the
client; there is no runtime configuration file. The client needs an SPA fallback that serves
`index.html` for unknown paths (`/payslips/...`, `/admin/...`).

Because authentication uses `SameSite=Lax` cookies, deploy the client and API on the same site
(for example `payroll.example.com` and `payroll.example.com/api`). A cross-site API deployment
would silently lose the session.

---

## 5. Seeds and first run

Run seeds only against an empty database. All commands run from `Payroll_System/` with
`MONGODB_URI` exported for that database.

| Order | Command | What it creates | Expected output | Notes |
|---|---|---|---|---|
| 1 | `pnpm seed:admin` | The first admin account | `[seed-admin] admin created: <email>` | Refuses with exit 1 when an admin already exists; `--force` adds another admin and should not be used routinely. Duplicate email also exits 1. The account must change its password at first login. There is no public signup route. |
| 2 | `pnpm seed:settings` | Nine effective-dated settings versions | `[seed-settings] created 9, updated 0, skipped 0` | Idempotent; `--force` creates a new version. Prints `SAMPLE_DATA_WARNING`: the SSS, PhilHealth, HDMF, withholding-tax, and holiday values are samples. |
| 3 | `pnpm seed:employees` | Three demo employees with linked logins | `[seed-employees] created 3, skipped 0` | **Development/demo only.** Uses `@example.com` addresses and one temporary password. Skips existing accounts/employees. Never run this against production, or remove the demo records before cutover. |

Before go-live, verify the seed state:

```bash
mongosh "$MONGODB_URI" --eval '
  printjson({
    admins: db.users.countDocuments({ role: "admin" }),
    settings: db.settings.countDocuments(),
    demoUsers: db.users.countDocuments({ email: /@example\.com$/ })
  })'
```

Expected production values: `admins: 1`, `settings: 9`, `demoUsers: 0`.

Notes:

- Settings resolve at the **period end date** and the resolved versions are stored on each
  payslip. Replacing tables later does not change paid snapshots; it applies to future periods.
- The first admin receives `mustChangePassword: true`. The browser forces the change and then
  re-authenticates with the new password.
- No seed creates a payroll run, attendance, or payslip. Those start empty in production.

---

## 6. Deployment

### 6.1 Prerequisites

1. MongoDB 7 with a single-node replica set (`rs.initiate()`); `docker-compose.yml` shows the
   expected `rs0` configuration. A standalone server can read data but cannot approve or pay a
   run.
2. A least-privilege database user that can read and write the payroll database. Do not use the
   `admin` user; audit immutability is application-level, so database permissions and backups are
   the remaining protection (O-4).
3. Node 22, pnpm 12.6.0, and HTTPS termination at a reverse proxy.
4. Secret values from §4.1 stored outside the repository.

### 6.2 Build and configure

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm --filter server test
pnpm --filter client test
pnpm build                 # writes client/dist
```

Create `server/.env` with the production values from §4.1 and `client/.env` with the production
`VITE_API_BASE_URL`, then build the client last so the API URL is baked in.

### 6.3 Start

```bash
# API (run one instance; see the rate-limit limitation in §9)
pnpm --filter server start

# Serve client/dist from the static host with an SPA fallback to index.html.
```

Do not run the API with `node --watch` in production. Use the platform's process supervisor and
restart policy. Keep one API instance unless the rate-limit store and proxy trust are reviewed
(O-2).

### 6.4 Smoke checks

| Check | Expected |
|---|---|
| `GET /api/health` | `200` `{"success":true,"data":{"ok":true}}` |
| Login with the seeded admin | `200`, cookies `ba_access`/`ba_refresh`, `HttpOnly`, `Secure`, `SameSite=Lax` |
| Login response body | Contains the user DTO only; no token, hash, or bank value |
| `GET /api/employees` without a token | `401 UNAUTHENTICATED` |
| Employee account opening `/api/employees` | `403 FORBIDDEN` |
| A foreign payslip id | `404 NOT_FOUND` |
| Payroll PDF for an owned payslip | `200 application/pdf` with the expected filename and net amount |
| State-changing request from an unlisted `Origin` | `403 ORIGIN_NOT_ALLOWED` |
| `GET /api/audit` as an employee / admin | `403` / `200` |
| `db.users.getIndexes()`, `db.payslips.getIndexes()` | Expected indexes exist after deploy/restore |
| API log | Startup state only; no secret, token, password, or salary amount |

Record the date, commit, operator, URLs, and any request ids in the run log
(`STATUS.md` §5). A failed smoke check stops the deployment.

---

## 7. Backup and restore

### 7.1 What to back up

| Asset | Why | Handling |
|---|---|---|
| MongoDB database | Users, employees, attendance, settings, periods, runs, payslips, adjustments, audit | Encrypted archive, off-host copy, restricted access |
| `server/.env` | Token secrets and `BANK_ENCRYPTION_KEY` | Secret store/offline copy, never in the database archive |
| Release artifact | Exact client build and server commit for rollback | Retain `client/dist` plus the commit hash and lockfile |

The database contains password hashes, salary data, and encrypted bank account numbers. Treat
every archive as sensitive.

### 7.2 Dump

```bash
STAMP=$(date +%Y%m%dT%H%M%SZ)
mongodump --uri="$MONGODB_URI" --archive="payroll-$STAMP.archive" --gzip
```

### 7.3 Verify a restore

Never call a backup verified until a restore has been read back. Restore into a scratch database
and compare counts/content; the application namespace never changes during the check.

```bash
mongorestore --uri="mongodb://127.0.0.1:27017" \
  --archive="payroll-$STAMP.archive" --gzip \
  --nsFrom='payroll.*' --nsTo='payroll_verify.*' --drop

mongosh "mongodb://127.0.0.1:27017/payroll" --eval '
  const src = db.getSiblingDB("payroll");
  const dst = db.getSiblingDB("payroll_verify");
  src.getCollectionNames().sort().forEach((name) => {
    print(name, src.getCollection(name).countDocuments(), dst.getCollection(name).countDocuments());
  });'

# After checking counts and a spot-read of a known payslip:
mongosh "mongodb://127.0.0.1:27017" --eval 'db.getSiblingDB("payroll_verify").dropDatabase()'
```

For a real verification, also open one restored payslip through the API (temporary
`MONGODB_URI` pointed at the scratch database) or compare a known snapshot amount. The bank
values only decrypt with the same `BANK_ENCRYPTION_KEY`.

Restore into the live database only during an approved rollback (§8), never as a test.

### 7.4 Schedule and retention

- Before cutover and before every deployment.
- Daily while payroll is in use, and immediately before approving or paying a run.
- Keep at least the current and previous payroll period, plus the retention required for payroll
  and audit records; store one copy off-host.
- This release configures **no point-in-time recovery**. The dumps above are full logical
  backups; enable MongoDB oplog/PITR separately if the business requires it.

### 7.5 Verified run — 2026-12-05

| Field | Value |
|---|---|
| Tools | MongoDB Database Tools 100.14.0 (`mongodump`, `mongorestore`) |
| Source | Local `payroll` database, MongoDB 8.2.3, standalone on `127.0.0.1:27017` |
| Command | `mongodump --archive --gzip`, then `mongorestore --nsFrom='payroll.*' --nsTo='payroll_release_verify.*' --drop` |
| Archive | 2,501 bytes gzip; temporary archive removed after the check |
| Collections | 9/9: users 4, employees 3, attendances 1, auditlogs 1; adjustments, payperiods, payrollruns, payslips, settings 0 |
| Content | Canonical EJSON identical for every collection before and after restore; 0 failures |
| Indexes | Recreated for every collection; names match the source (e.g. `users.email_1`, `employees.employeeNo_1`, `employees.userId_1`, four payslip indexes) |
| Scratch database | `payroll_release_verify`, dropped after comparison |

This proves the documented dump/restore path and index recreation on a development-sized
dataset. It is **not** a production-volume test, and it ran against MongoDB 8.2.3 while the
deployment target is 7.x. Re-run §7.3 against the production backup before cutover.

---

## 8. Rollback

### 8.1 Rollback build identified

| Role | Build | Notes |
|---|---|---|
| Release artifact | `28533dc` (runtime) plus this document; tag `v1.0.0` proposed | Built from the committed lockfile; retain the exact `client/dist` |
| Rollback artifact | `2e0131b` (`Phase 11 done`, 2026-12-04) | Last commit before Release-phase hardening. Functionally the same MVP without the PS-1006 employee-detail fix and release documents. Rebuild with the same lockfile and retain its `dist` before cutover. |
| Database | Pre-deployment archive from §7 | Restore only if the release corrupted data; code rollback alone does not undo payroll rows |

There is no earlier production release, so the first deployment cannot fall back to a previous
tag. If `v1.0.0` is rejected after deployment, use the retained `2e0131b` build and the
pre-deployment dump. For later releases, the rollback target is the previous signed tag.

### 8.2 When to roll back

- A smoke check in §6.4 fails and cannot be fixed without a code change.
- Payroll totals, payslip snapshots, or permission checks are wrong.
- Authentication, cookies, or data exposure behaves differently from the security review.
- Error rates or response times make the system unusable.

Do not roll back for a cosmetic issue; record it in §9 instead.

### 8.3 Steps

1. Announce the rollback and freeze payroll writes (stop approving/paying).
2. Take a fresh dump of the current database and preserve it; also export any payslips and audit
   rows created since the pre-deployment backup. Do not drop or edit audit rows.
3. Stop the API.
4. Redeploy the retained rollback artifact (`2e0131b` or the previous tag). Keep the same
   environment variables and bank key.
5. If data is corrupt or the new code wrote incompatible documents, restore the pre-deployment
   archive into a new database, verify counts and one known payslip, then repoint `MONGODB_URI`.
   A restore discards every run, payment, and audit row created after the backup; this is why
   step 2 exists.
6. Rebuild the client only if the rollback build's `dist` is not already the retained artifact.
   Restore the SPA fallback and the matching `VITE_API_BASE_URL`.
7. Start the API and repeat the §6.4 smoke checks.
8. Record the incident, the failed release commit, the restored build, the backup used, and the
   request ids in `STATUS.md` and the incident log.

### 8.4 Data caveat

This release has no schema migrations. Mongoose creates collections and indexes on startup, and
the rollback build reads the same collections. Code rollback therefore does not require a
down-migration — but it also does not reverse business data. Paid payslips are immutable
snapshots; corrections are adjustments in a later period, not edits to history. If the rollback
restores a database, those later transactions are gone by definition; capture them first.

---

## 9. Known limitations

### 9.1 Functional scope

| Limitation | Effect / workaround | Reference |
|---|---|---|
| Salary edits apply immediately; there is no effective-dated rate history | A raise affects the next calculation. Future-dated rates are rejected. Already approved/paid payslips keep their stored snapshot. | Decision D-8; `03_EMPLOYEES.md` PS-201 |
| No Reports and no Notifications | There are no statutory reports, exports beyond payslip PDFs, email, or in-app notifications. Use the API/audit data or external reporting. | Decision D-4 |
| Sample statutory tables | The seeded SSS, PhilHealth, HDMF, withholding-tax, and holiday values are samples, not current employer tables. They must be replaced or approved before real payroll. | `settings.seed.js` `SAMPLE_DATA_WARNING`; `PAYROLL-RULES.md` |
| No paid-run void or reversal action | Corrections are adjustments in a later period; approved/paid payslips cannot be edited. A same-period rerun is rejected. | `API.md` payroll locks; D-4 scope |
| Attendance is manual | No time clock, biometric, leave, or scheduling integration. Admin or employee enters each day. | P3/P7 scope |
| Single employer, PHP only, `Asia/Manila` dates | No multi-currency, multi-country, or multi-entity support. Monthly is the default pay frequency. | `README.md` decisions |
| No self-service password reset or email | Accounts are admin-created with a temporary password; recovery is an admin action. | P1 scope |
| No loan ledger | A `loan` adjustment exists, but there is no balance tracking, amortization, or carry-forward. | `README.md` MVP scope |

### 9.2 Operational and concurrency

| Limitation | Effect / workaround | Reference |
|---|---|---|
| Concurrent calculate is accepted at MVP scale | The lock check and the write share one request; two simultaneous calculate/pay requests can race. Assume one admin and one API instance; do not automate payroll actions in parallel. | `PAYROLL-RULES.md` §9; `API.md` payroll locks |
| Rate limits are in-memory and per process | Behind a proxy or with multiple instances, limits are per process and may see the proxy address. Run one instance or configure trusted proxy handling and a shared store / edge limiter. | Accepted risk O-2 |
| CSRF defense has no synchronizer token | Relies on `SameSite=Lax`, the CORS allowlist, the `Origin` check, and JSON bodies. Keep the client and API on the same site. | Accepted risk O-1 |
| Audit is append-only at the application level | A database user with direct write access could alter rows. Restrict the production DB user and retain audit backups. | Accepted risk O-4 |
| `.env.example` placeholders look usable | Startup checks enforce length and difference but cannot detect a copied placeholder. Generate fresh secrets. | Accepted risk O-3 |
| Bank key rotation is manual | There is no re-encryption command. Changing `BANK_ENCRYPTION_KEY` makes existing bank values unreadable; plan a migration before rotating. | `server/src/config/env.js`; `crypto.js` |
| MongoDB must be a replica set | A standalone server cannot approve or pay a run (transactions are rejected). | `docker-compose.yml`; `ACCEPTANCE.md` failure guide |
| Backup is a full logical dump | No point-in-time recovery is configured; a restore loses transactions after the dump. Restore was verified on a development-sized dataset only. | §7 |
| No load or capacity benchmark | The build and 375 px checks cover correctness, not throughput. Size the host from a pilot, not this document. | P9 / P10 |
| Client build is environment-specific | `VITE_API_BASE_URL` is baked at build time; the static host must support SPA fallback. | §4.2, §6.3 |

### 9.3 Cosmetic findings from the acceptance dry run

| ID | Finding | Impact |
|---|---|---|
| C-1 | Attendance lock reason renders as `… (approved)..` (double full stop) | Cosmetic |
| C-2 | Lock banner says `1 record … are read-only` for one record | Cosmetic |
| C-3 | `/favicon.ico` returns 404 | Console noise only; not an unhandled error |

These are not release blockers and were left open deliberately.

### 9.4 Accepted security risks

| ID | Risk | Owner / date |
|---|---|---|
| O-1 | No anti-CSRF synchronizer token; relies on SameSite/CORS/Origin | Security review, 2026-12-05 |
| O-2 | Per-process in-memory login/refresh rate limits behind a proxy | Deployment / P10, 2026-12-05 |
| O-3 | Development placeholders in `.env.example` | Release / PS-1007, 2026-12-05 |
| O-4 | Application-level audit immutability | Deployment / P10, 2026-12-05 |

No P0/P1/P2 finding is open. Re-run the security review if a route, role, account-creation path,
cookie/CORS/proxy setting, sensitive field, or outbound integration changes.

---

## 10. Sign-off

Deployment is approved only when every row below is filled.

| Role | Name | Decision | Date |
|---|---|---|---|
| Release checklist prepared by | Buffy (build agent) | Ready for review; `v1.0.0` proposed | 2026-12-05 |
| Release manager | | | |
| Product owner — accepts `ACCEPTANCE.md` §5.1 | | | |
| Deployment operator — smoke checks passed | | | |

**Tag decision:** create `v1.0.0` on the signed release commit only after the product-owner row is
filled:

```bash
git tag -a v1.0.0 -m "Payroll System v1.0.0"
git show --stat v1.0.0      # verify the tag points at the release commit
```

Do not deploy while any go-live box in §2.2 is unchecked.
