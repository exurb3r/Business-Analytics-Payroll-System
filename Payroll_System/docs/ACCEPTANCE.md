# Manual acceptance — PS-1006

**Scope:** a person runs the whole payroll lifecycle through the browser on a clean database and
records the result. This is the last human check before release; it complements the automated
tests in `TEST-MATRIX.md`, the calculator fixtures, the e2e lifecycle test, and
`SECURITY-REVIEW.md`.

**Result required:** all ten steps pass. A failure stops the run; record the step, the visible
message, and the `x-request-id` response header (or the matching `requestId` in the API log)
before retrying. Do not “work around” a failure by editing the database.

**Time:** about 45 minutes.

---

## 1. Fixtures

Use these exact values. They make the expected totals deterministic and let anyone reproduce the
run. All accounts and passwords are disposable test data.

| Item | Value |
|---|---|
| Admin | `acceptance.admin@example.com` · temp `AcceptanceAdmin123!` → new `AdminPass12345!` |
| Employee A | `ana.acceptance@example.com` · temp `TempEmployee123!` → new `EmployeePass123!` |
| A record | `EMP-ACC-001` · Ana Reyes · Information Technology · Software Engineer · hired 2026-01-05 |
| A pay | Monthly · base rate **₱26,000.00** · Mon–Fri 08:00–17:00 · 60-minute break · 8 h/day |
| Employee B | `ben.acceptance@example.com` · temp `TempEmployee456!` (never changed) |
| B record | `EMP-ACC-002` · Ben Cruz · Finance · Accountant · hired 2026-02-16 |
| B pay | Monthly · base rate **₱20,000.00** · same schedule as A |
| Attendance day 1 | **2026-12-03** (Thursday) · 08:00–17:00 · break 60 · note `Acceptance day 1` |
| Attendance day 2 | **2026-12-04** (Friday) · 08:00–17:00 · break 60 · note `Acceptance day 2` |
| Period 1 | Label `2026-12 Acceptance` · 2026-12-01 to 2026-12-31 · pay date 2027-01-05 |
| Period 2 | Label `2027-01 Acceptance` · 2027-01-01 to 2027-01-31 · pay date 2027-02-05 |
| New rate | A changed to **₱30,000.00** monthly after Period 1 is paid |
| New-rate day | **2027-01-04** (Monday) · admin-entered approved row · 08:00–17:00 · break 60 |

The sample settings tables are seeded as-is. They are not production tax tables; see
`PAYROLL-RULES.md`.

---

## 2. Preconditions

1. Node 22, pnpm 12, and MongoDB 7 are installed. The API needs a **replica set** for payroll
   transactions; a standalone `mongod` cannot approve or pay a run.
2. The repository is at the commit recorded in §5, with no local code changes beyond this
   document.
3. Use a database that contains no payroll data. The name below is a suggestion; use it
   everywhere, including the seeds.

```bash
cd Payroll_System

# Start the single-node replica set if it is not already running.
docker compose up -d

# Drop any previous acceptance data (safe only for this disposable database).
mongosh "mongodb://127.0.0.1:27017/payroll_acceptance?replicaSet=rs0" \
  --eval 'db.dropDatabase()'

# Seed the first admin and the effective-dated settings.
export MONGODB_URI='mongodb://127.0.0.1:27017/payroll_acceptance?replicaSet=rs0'
export ADMIN_EMAIL='acceptance.admin@example.com'
export ADMIN_PASSWORD='AcceptanceAdmin123!'
pnpm seed:admin          # expect: admin created
pnpm seed:settings       # expect: created 9, updated 0, skipped 0

unset ADMIN_PASSWORD
pnpm dev
```

If port 27017 is already used by a standalone MongoDB, start a disposable replica set on another
port instead of `docker compose`; that is what the 2026-12-05 run did:

```bash
mkdir -p .acceptance-tmp/db
mongod --replSet ps1006 --port 27018 --bind_ip 127.0.0.1 \
  --dbpath .acceptance-tmp/db --logpath .acceptance-tmp/mongod.log
# In a second shell:
mongosh "mongodb://127.0.0.1:27018/?directConnection=true" \
  --eval 'rs.initiate({_id:"ps1006",members:[{_id:0,host:"127.0.0.1:27018"}]})'
```

Use `MONGODB_URI='mongodb://127.0.0.1:27018/payroll_ps1006?replicaSet=ps1006'` for the seeds and
`pnpm dev` in that case.

4. Open **http://localhost:5173**. The API health check at
   **http://localhost:3500/api/health** returns `{"success":true,"data":{"ok":true}}`.
5. Have the API log visible. Every response carries `x-request-id`; the log line for the same
   request carries the same `requestId`. Record it for any failure.

---

## 3. How to record

For each step, record **PASS** or **FAIL** and one line of evidence: the amount shown, the route,
or the HTTP status. Screenshots are optional. At the end, copy the result table into §5.

A step fails if any expected result is missing, an amount differs, a forbidden screen is
reachable, or the browser console shows an unhandled error.

---

## 4. The script

### Step 1 — Fresh database, seed, first login, forced password change

**Do**

1. Confirm the database is empty: `mongosh "$MONGODB_URI" --eval 'db.users.countDocuments()'`
   prints `0` before seeding.
2. Seed the admin and settings with the commands in §2. `seed-admin` prints
   `[seed-admin] admin created: acceptance.admin@example.com`.
3. Open `http://localhost:5173/`. Expect a redirect to `/login`; there is no signup link.
4. Sign in with `acceptance.admin@example.com` / `AcceptanceAdmin123!`.
5. You are taken to `/change-password`. The heading is **Change password** and the text says the
   temporary password must be changed.
6. Enter current `AcceptanceAdmin123!`, new `AdminPass12345!`, confirm `AdminPass12345!`, and
   press **Change password**.
7. Wait for the admin dashboard.

**Expected**

- No screen other than `/change-password` is reachable before the change.
- After the change the session is re-established automatically and the **Admin dashboard**
  loads. The top-right shows the admin email and a **Sign out** button.
- The sidebar contains Dashboard, Users, Employees, Attendance, Pay periods, Payroll runs,
  Payslips, Settings, and Audit log.
- Bad old password (optional): signing out and trying `AcceptanceAdmin123!` returns
  `Invalid email or password` and stays on `/login`.

**Record:** result, final route, request id of the password-change request.

---

### Step 2 — Create two employees

**Do**

1. Go to **Employees → New employee** (`/admin/employees/new`).
2. Create Employee A with the fixture values. Leave **Employment type** at Full-time and
   **Pay type** at Monthly. Enter the base rate as `26000` (the field shows `26000.00`).
   Leave the schedule at Mon–Fri 08:00–17:00, 8 hours/day, 60-minute break.
3. Press **Create employee**. Expect the employee list with the toast `Employee created.`
4. Create Employee B the same way with the B fixture values and base rate `20000`.

**Expected**

- The list shows `EMP-ACC-001 · Ana D. Reyes` and `EMP-ACC-002 · Ben Cruz`, both **Active**.
- Opening A shows the email, department, position, monthly pay type, **Base rate ₱26,000.00**,
  and the Mon–Fri schedule.
- The temporary passwords are never shown again after creation.
- A duplicate employee number or email returns a visible `409` message and creates nothing.

**Record:** result, both employee ids from the detail URLs.

---

### Step 3 — Employee attendance: one approved day, one pending day

**Do**

1. **Sign out.** Sign in as Employee A with `TempEmployee123!`.
2. Change the password to `EmployeePass123!` when prompted. You land on the employee dashboard.
3. Open **My attendance**. Press **Submit attendance**.
4. Enter date **2026-12-03**, time in `08:00`, time out `17:00`, break `60`, note
   `Acceptance day 1`. Press **Submit attendance**.
5. Submit the second day: **2026-12-04**, same times and break, note `Acceptance day 2`.
6. **Sign out.** Sign in as the admin with `AdminPass12345!`.
7. Go to **Attendance**. Set **Date** to `2026-12-03`, set **Employee** to
   `EMP-ACC-001 · Ana D. Reyes`, and press **Approve** on the row. Confirm **Approve**.
8. Set **Date** to `2026-12-04`. The row is still **Pending**. Do not approve it.

**Expected**

- A sees two rows, both **Pending**, worked `8h 0m`, with an **Edit** action on each.
- After the admin approval, the 2026-12-03 row is **Approved**, has no **Approve** action, and
  offers **Reject** / **Correct**.
- The 2026-12-04 row remains **Pending** and can still be edited by A.
- Employee B has no attendance rows.

**Record:** result, the two attendance ids, statuses before and after approval.

---

### Step 4 — Period, run, calculate; the pending day is excluded

**Do**

1. Still as admin, go to **Pay periods → New pay period**.
2. Create Period 1: label `2026-12 Acceptance`, start `2026-12-01`, end `2026-12-31`, pay date
   `2027-01-05`. Press **Create period**.
3. Go to **Payroll runs → Create run**. Select `2026-12 Acceptance` and press **Create run**.
   You land on the run detail page; the status is **Draft**.
4. Press **Calculate payroll**. Wait for the status **Calculated**.

**Expected**

- The run totals are **Employees 2 · Gross ₱1,200.00 · Deductions ₱524.00 · Net ₱676.00**.
- Two payslips exist. Open Employee A's payslip:
  - Basic pay **₱1,200.00**
  - Deductions: SSS **₱250.00**, PhilHealth **₱250.00**, Pag-IBIG/HDMF **₱24.00**,
    withholding tax **₱0.00** (no line)
  - Gross **₱1,200.00** · Deductions **₱524.00** · Net **₱676.00**
- The amount is one day, not two: the pending 2026-12-04 row did not contribute. A second day
  would make Basic pay ₱2,400.00.
- Employee B's payslip has **₱0.00** gross and the warnings **No approved attendance in this
  period** and **Gross pay is zero**.
- No payslip exists for 2026-12-04 as a separate row; payroll aggregates approved days.

**Record:** result, run id, A's payslip id, B's payslip id, the four totals.

---

### Step 5 — Approve, verify the lock, mark paid

**Do**

1. On the run detail page press **Approve run**, confirm **Approve run**. Status becomes
   **Approved** and the page shows the lock callout.
2. Go to **Attendance**, date `2026-12-03`, Employee A. The row is read-only and shows the lock
   reason; there is no **Correct** or **Reject** action.
3. Check date `2026-12-04`; the pending row is now also read-only.
4. Return to the run and press **Mark paid**, confirm **Mark paid**.

**Expected**

- Approval freezes the payslips; **Approve run** disappears.
- Attendance for both dates is locked with the banner `1 record in this result are read-only…`
  and the row action `Read-only — Locked by payroll run <runId> (<status>)`. The duplicated
  full stop after the reason and the singular/plural wording are cosmetic; see §5.1.
- After payment the status is **Paid**, the actions are replaced by
  `This run is paid and immutable`, and no Calculate/Approve/Mark paid button remains.
- A direct `PATCH /api/attendance/<id>` from DevTools returns `409 PAYROLL_LOCKED`.

**Record:** result, run status after each action, lock message, the 409 code.

---

### Step 6 — Employee payslip, PDF, print

**Do**

1. **Sign out.** Sign in as Employee A with `EmployeePass123!`.
2. Open **My payslips**. The `2026-12 Acceptance` row shows Gross ₱1,200.00, Deductions ₱524.00,
   Net ₱676.00, status **Paid**. Press **View**.
3. Press **Download PDF**. Open the downloaded file.
4. Press **Print**. In the print preview choose a printer or **Save as PDF**.

**Expected**

- The payslip page matches the admin view: A's name, `EMP-ACC-001`, the period dates, run status
  **Paid**, one earnings line, the three deductions, and Net **₱676.00**.
- The PDF is `application/pdf`, named `payslip-2026-12-Acceptance-EMP-ACC-001.pdf` (the server
  replaces spaces with hyphens), one page, and contains the same net amount.
- The print preview hides the sidebar, top bar, and buttons; the page is white with black text;
  the net value is the visually strongest amount. There is no second page for a one-page
  payslip.
- The employee cannot see Employee B's payslip or any admin screen.

**Record:** result, PDF filename and size, print preview page count, request id of the PDF.

---

### Step 7 — Salary change does not rewrite the paid payslip

**Do**

1. **Sign out.** Sign in as the admin.
2. **Employees → Ana Reyes → Edit employee**. Change **Base rate** from `26000` to `30000`.
   Press **Save changes**.
3. Open **Payslips**, find A's `2026-12 Acceptance` payslip, and open it.
4. Optional: open **Audit log** and filter action `employee.salary.update`.

**Expected**

- The employee detail shows **Base rate ₱30,000.00** and the toast `Employee updated.`
- The paid payslip still shows Gross **₱1,200.00**, Deductions **₱524.00**, Net **₱676.00**.
  The PDF is unchanged.
- The audit log has exactly one `employee.salary.update` row for A with the old and new values.
- The salary change applies only to future calculations; the run remains **Paid**.

**Record:** result, old and new base rates, payslip net before and after, audit row id.

---

### Step 8 — Next period uses the new rate

**Do**

1. **Pay periods → New pay period**: label `2027-01 Acceptance`, start `2027-01-01`, end
   `2027-01-31`, pay date `2027-02-05`. Press **Create period**. Set the **Year** filter to
   `2027` to see it; the list defaults to the current year.
2. **Attendance → Add attendance**: Employee A, date `2027-01-04`, time in `08:00`, time out
   `17:00`, break `60`, note `New-rate check`. Save. Admin-created rows are approved.
   (The employee cannot submit a future date; the admin may.)
3. **Payroll runs → Create run** for `2027-01 Acceptance`, then **Calculate payroll**.

**Expected**

- The new run totals are **Employees 2 · Gross ₱1,384.62 · Deductions ₱527.69 · Net ₱856.93**.
- Employee A's Basic pay is **₱1,384.62** — one day at the new ₱30,000 monthly rate, not
  ₱1,200.00.
- A's deductions are SSS ₱250.00, PhilHealth ₱250.00, Pag-IBIG/HDMF ₱27.69, tax ₱0.00.
- Employee B still has a zero payslip with the no-attendance warnings.
- The December payslip still shows Net **₱676.00**; recalculating the December run is not
  possible because it is paid.

**Record:** result, new run id, A's new gross/deductions/net, December net recheck.

---

### Step 9 — Role and ownership denial

**Do**

1. **Sign out.** Sign in as Employee A.
2. In the address bar enter `/admin/employees`.
3. Open DevTools → Console and run:

```js
const api = 'http://localhost:3500/api';
const me = await fetch(`${api}/users/me`, { credentials: 'include' });
console.log('me', me.status);

const adminAttempt = await fetch(`${api}/employees`, { credentials: 'include' });
console.log('admin route', adminAttempt.status, await adminAttempt.json());
```

4. Copy Employee B's payslip id from the admin run detail URL or from
   `GET /api/payroll/runs/<runId>/payslips` while signed in as admin. Then, as Employee A, run:

```js
const foreign = await fetch(`${api}/payslips/<B_PAYSLIP_ID>`, { credentials: 'include' });
console.log('foreign payslip', foreign.status, await foreign.json());

const foreignPdf = await fetch(`${api}/payslips/<B_PAYSLIP_ID>/pdf`, { credentials: 'include' });
console.log('foreign pdf', foreignPdf.status);
```

5. Navigate to `/payslips/<B_PAYSLIP_ID>`.

**Expected**

- `/admin/employees` renders **You don't have access** (or redirects to `/unauthorized`); no admin
  data is rendered and the sidebar has only employee items.
- `me` returns `200`.
- The admin route returns **403** with `error.code: "FORBIDDEN"`.
- The foreign payslip and PDF both return **404** with `error.code: "NOT_FOUND"`; existence is not
  revealed.
- The UI shows **Payslip not found** with the explanation that it belongs to another employee.

**Record:** result, all four statuses and codes, B's payslip id.

---

### Step 10 — Restart the API and restore the session

**Do**

1. Stay signed in as Employee A on the payslip page.
2. Stop the API process (Ctrl+C in the `pnpm dev` terminal, or stop the server process).
3. Start it again with the same environment and wait for `/api/health` to return 200.
4. Reload the payslip page. Then navigate to **My attendance** and **My payslips**.

**Expected**

- The page reloads without a crash. Either the session is still valid and the payslip renders, or
  the client silently refreshes the session and continues. A redirect to `/login` is acceptable
  only if it is clean (no error loop, no blank screen) and signing in again works.
- No unhandled error appears in the console; no request is stuck in a refresh loop. A missing
  `favicon.ico` 404 is not an application error.
- The server log shows the reload requests with 200s (or a clean 401 followed by one refresh and
  a 200).

**Record:** result, whether the session restored or required sign-in, console errors, request
ids for the reload and refresh.

---

## 5. Run records

### 5.1 Dry run — 2026-12-05

Executed end to end in headless Chrome by the build agent against a disposable database. This
proves the script and the product behavior; the product-owner sign-off is still blank.

**Environment**

| Field | Value |
|---|---|
| Date | 2026-12-05 |
| Commit | `e4645d6` plus this document and the `EmployeeDetailsPage` fix (uncommitted) |
| Operator | Buffy · headless Chrome 158.0.8127.108 |
| OS / browser | Windows 11 (win32) · Chrome 158 headless |
| Node / pnpm | v22.19.0 / 12.6.0 |
| MongoDB version / topology | 7.0.24 · single-node replica set `ps1006` on 127.0.0.1:27018 |
| Database name | `payroll_ps1006` (disposable) |
| API / client URLs | http://localhost:3500 / http://localhost:5173 |
| Run duration | about 40 minutes including setup and the defect retest |

**Results**

| Step | Result | Evidence (amount, route, status) | Request id / notes |
|---|---|---|---|
| 1 — Seed, login, forced change | PASS | Seeded 1 user, 0 employees, 9 settings. Forced change rendered, then the admin dashboard loaded. `users.mustChangePassword` is `false`. | Admin `acceptance.admin@example.com`; no signup link. |
| 2 — Two employees | PASS | `EMP-ACC-001` Ana D. Reyes, monthly ₱26,000.00; `EMP-ACC-002` Ben Cruz, monthly ₱20,000.00; both active, Mon–Fri 08:00–17:00, 8 h/day, 60-minute break. | IDs `6b1419254b159375376d70e5` and `6b1419294b159375376d7101`. |
| 3 — Attendance approved + pending | PASS | A submitted 2026-12-03 and 2026-12-04, both pending, 480 minutes, 0 late, 0 overtime. Admin approved 2026-12-03; 2026-12-04 stayed pending. | Attendance IDs `…714d` (approved) and `…7158` (pending). |
| 4 — Calculate, pending excluded | PASS | Employees 2 · Gross ₱1,200.00 · Deductions ₱524.00 · Net ₱676.00. A: Basic pay ₱1,200.00, SSS ₱250.00, PhilHealth ₱250.00, HDMF ₱24.00, Net ₱676.00. B: ₱0.00 with `NO_ATTENDANCE` + `ZERO_PAY`. The pending day did not contribute. | Run `6b1419f04b159375376d71f4`; A's payslip `…722a`, B's `…722b`. |
| 5 — Approve, lock, paid | PASS | Approval locked both dates (`Read-only — Locked by payroll run … (approved)`); `PATCH /api/attendance/<id>` returned 409 `PAYROLL_LOCKED`; **Mark paid** produced Paid and `This run is paid and immutable`. | Lock request `bcb59e8e-8b73-4cf3-985e-95db59c247a3`. |
| 6 — Payslip, PDF, print | PASS | Employee view and PDF both show Gross ₱1,200.00, Deductions ₱524.00, Net ₱676.00. PDF 200 `application/pdf`, 4,239 bytes, one page, `attachment; filename="payslip-2026-12-Acceptance-EMP-ACC-001.pdf"`. Print CSS: white body, chrome/buttons/page header hidden, net border 2 px and 24 px text; `printToPDF` 145,419 bytes. | PDF text verified with `pdftotext`; `PHP 676.00`. |
| 7 — Salary change, snapshot intact | PASS after D-1 fix | Base rate 26,000 → 30,000; audit recorded both values. December payslip stayed Gross ₱1,200.00 / Net ₱676.00 and `paid`. After the fix, the detail showed the new rate in 346 ms without a reload. | Audit request `5c489a1f-1e82-449a-898e-0f398d6c86fc`. Retests added two more salary rows; a clean run has one. |
| 8 — Next period, new rate | PASS | January totals: Employees 2 · Gross ₱1,384.62 · Deductions ₱527.69 · Net ₱856.93. A: Basic pay ₱1,384.62, HDMF ₱27.69, Net ₱856.93. B: zero with warnings. December still ₱676.00 / paid. | January run `6b141ed74b159375376d74d1`. |
| 9 — 403 / 404 denials | PASS | Employee at `/admin/employees` got **You don't have access**; `/api/employees` 403 `FORBIDDEN`; foreign payslip 404 `NOT_FOUND`; foreign PDF 404 JSON; UI showed **Payslip not found**. | Requests `63583ae1…`, `4c66a0f5…`, `44f02d24…`. |
| 10 — Restart, session | PASS | API stopped and restarted; `/payslips` reloaded with the session restored, URL stable for 3 s, attendance and payslips still load. Only console error was `/favicon.ico` 404. | No refresh loop in the server log. |

**Findings**

| ID | Finding | Disposition |
|---|---|---|
| D-1 | After saving an employee edit, the detail route reused the same component and kept the pre-edit base rate until a full reload. | **Fixed** in `client/src/features/employees/pages/EmployeeDetailsPage.jsx`: `useResource(..., [id, edit])`. Verified in the browser: the saved rate appeared in 346 ms without a reload. |
| C-1 | The lock reason renders as `… (approved)..` (double full stop). | Cosmetic; not fixed. |
| C-2 | The lock banner says `1 record … are read-only` for a single record. | Cosmetic; not fixed. |
| C-3 | The client requests `/favicon.ico`, which returns 404. | Cosmetic; not fixed. Not an unhandled application error. |

**Sign-off**

| Field | Value |
|---|---|
| Overall result | PASS |
| Open defects | None blocking; C-1–C-3 are cosmetic |
| Follow-ups | Product owner accepts or re-runs this record; replace the sample tables before cutover |
| Signed by / date | _Pending product-owner sign-off_ |

### 5.2 Blank template for the signed run

Copy this table for each run. Do not check the PS-1006 gate until the sign-off row is filled.

**Environment**

| Field | Value |
|---|---|
| Date | |
| Commit | |
| Operator | |
| OS / browser | |
| Node / pnpm | |
| MongoDB version / topology | |
| Database name | |
| API / client URLs | |
| Run duration | |

**Results**

| Step | Result | Evidence (amount, route, status) | Request id / notes |
|---|---|---|---|
| 1 — Seed, login, forced change | | | |
| 2 — Two employees | | | |
| 3 — Attendance approved + pending | | | |
| 4 — Calculate, pending excluded | | | |
| 5 — Approve, lock, paid | | | |
| 6 — Payslip, PDF, print | | | |
| 7 — Salary change, snapshot intact | | | |
| 8 — Next period, new rate | | | |
| 9 — 403 / 404 denials | | | |
| 10 — Restart, session | | | |

**Sign-off**

| Field | Value |
|---|---|
| Overall result | PASS / FAIL |
| Open defects | |
| Follow-ups | |
| Signed by / date | |

---

## 6. Failure guide

| Symptom | Likely cause | Check |
|---|---|---|
| `Transaction numbers are only allowed on a replica set` | MongoDB is standalone | `rs.status()`; restart with `--replSet` and initiate |
| `seed-admin` refuses with `ADMIN_EXISTS` | The database is not clean | Drop the acceptance database and repeat §2 |
| Login returns 429 | More than 10 failed sign-ins in 15 minutes | Wait, or restart the API to clear the in-memory limiter |
| `409 PAYROLL_LOCKED` on attendance | A run for that period is calculated or later | Use the next period; do not unlock by editing the database |
| `500 SETTINGS_MISSING` | `seed:settings` was skipped | Run `pnpm seed:settings` against the acceptance database |
| Payslip amounts differ | Wrong base rate, pay type, or an extra approved day | Compare A's employee record and the attendance rows for the period |
| PDF 401 in a new tab | The browser blocked the cookie on a new tab | Use the same origin; download from the payslip page, not a copied URL |
| Print preview includes the sidebar | `print.css` did not load | Hard-reload; confirm the build served the current client |

---

## 7. Cleanup

The acceptance data is disposable. After recording the result:

```bash
mongosh "$MONGODB_URI" --eval 'db.dropDatabase()'
# Stop pnpm dev and, if used, the disposable mongod.
rm -rf .acceptance-tmp
```

Do not drop a database that contains real payroll data. Do not commit `.acceptance-tmp`,
downloads, or screenshots.

---

## 8. What this script does not cover

- Real printer output and physical paper checks; the print preview is the evidence.
- Browser/device matrix beyond the recorded browser; P9 covers 375 px and axe.
- Load, concurrency, backup/restore, and deployment. Those belong to P10 and the release
  checklist.
- Production tax tables. The seeded SSS, PhilHealth, HDMF, and withholding-tax values are
  samples and must be replaced before cutover.
