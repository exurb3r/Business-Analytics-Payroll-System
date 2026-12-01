# Build Status

**Project:** Payroll System (MERN rebuild)
**Plan version:** 2026-12-01
**Current phase:** P0 — Foundation
**Next task:** `PS-001` — Workspace root and repository hygiene

This file is the only place for phase status, current focus, blockers, decisions, and the run
log. Task-level checkboxes live in the phase files.

---

## 1. Phase status

| Phase | File | State | Gate passed | Notes |
|---|---|---|---|---|
| **P0** | `01_FOUNDATION.md` | Not started | — | |
| **P1** | `02_AUTH_AND_USERS.md` | Not started | — | |
| **P2** | `03_EMPLOYEES.md` | Not started | — | |
| **P3** | `04_ATTENDANCE.md` | Not started | — | |
| **P4** | `05_SETTINGS_AND_CALCULATOR.md` | Not started | — | |
| **P5** | `06_PAY_PERIODS_RUNS_PAYSLIPS.md` | Not started | — | |
| **P6** | `07_ADMIN_UI.md` | Not started | — | |
| **P7** | `08_EMPLOYEE_UI.md` | Not started | — | |
| **P8** | `09_DASHBOARD_AND_SUPPORTING_PAGES.md` | Not started | — | |
| **P9** | `10_DESIGN_A11Y_PERFORMANCE.md` | Not started | — | |
| **Release** | `11_TESTING_AND_RELEASE.md` | Not started | — | |
| **P10** | `12_MIGRATION_AND_CUTOVER.md` | Not started | — | |

Allowed states: `Not started`, `In progress`, `Blocked`, `Done`. A phase becomes `Done` only
when every task is checked and its gate checklist passes.

---

## 2. Current focus

- Working task: `PS-001`.
- Branch: `rebuild/payroll-system`.
- Environment: local MongoDB replica set (`docker compose up -d`) or an equivalent.
- Last green command: none yet.

Update this section at the start and end of every work session.

---

## 3. Blockers

| Date | Phase | Task | Blocker | Owner / next action |
|---|---|---|---|---|
| — | — | — | None | — |

A blocker is something outside the task that cannot be resolved by reading the plan (missing
credentials, unavailable Mongo replica set, unresolved product decision). Do not use this table
for ordinary bugs; fix those.

---

## 4. Decision log

These are already decided; do not re-litigate without a written reason.

| ID | Decision | Source |
|---|---|---|
| D-1 | pnpm workspace rooted at `Payroll_System/` | `README.md` §2 |
| D-2 | One user↔employee link: `employees.userId`; no `users.employeeId` | `README.md` §2 |
| D-3 | Admin-created accounts require a temporary password (12+) and forced change | `README.md` §2 |
| D-4 | MVP omits Reports and Notifications entirely | `README.md` §2 |
| D-5 | All admin screens are built in phase 07; employee screens in phase 08 | `README.md` §2 |
| D-6 | Business dates are `dateKey` (`YYYY-MM-DD`, `Asia/Manila`) | `README.md` §2 |
| CR-1 | Gross = sum of earnings; late/undertime are deductions; net = gross − deductions | `README.md` CR-1 |
| CR-2 | Added `employees.contact` and self-profile endpoints `/employees/me` | `README.md` CR-2 |
| D-7 | bcryptjs instead of native bcrypt | `01_FOUNDATION.md` PS-002 |
| D-8 | Salary edits apply immediately; future-dated rates are rejected until a rate-history table exists | `03_EMPLOYEES.md` PS-201 |
| D-9 | Payroll lock is wired into attendance in `PS-508`, after the run model exists | `04_ATTENDANCE.md` header |

New decisions go here with an ID, date, reason, and the file updated. If a decision changes a
contract, update `../../System_Corrections/05_canonical_contracts.md` too.

---

## 5. Run log

One row per verified task or gate. Never check a task without a row here.

| Date | Task / gate | Command or check | Result | Notes |
|---|---|---|---|---|
| — | — | — | — | — |

Example entry:

```text
| 2026-12-02 | PS-004 | pnpm --filter server test | PASS (18 tests) | money/date/crypto |
```

---

## 6. Gate evidence

| Gate | Evidence (command, report, or review) | Date | By |
|---|---|---|---|
| P0 | — | — | — |
| P1 | — | — | — |
| P2 | — | — | — |
| P3 | — | — | — |
| P4 | — | — | — |
| P5 | — | — | — |
| P6 | — | — | — |
| P7 | — | — | — |
| P8 | — | — | — |
| P9 | — | — | — |
| Release | — | — | — |
| P10 | — | — | — |

---

## 7. Open questions for the product owner

Answers change payroll behavior, so resolve them before P4/P5. Defaults are already in the plan.

| Question | Default in plan | Needed by |
|---|---|---|
| Confirm pay frequency (monthly default) | Monthly, `periodsPerMonth: 1` | P4 |
| Replace sample SSS/PhilHealth/HDMF/tax tables with current employer tables | Sample data, clearly labelled | P4 |
| Holiday calendar source for 2027 | Settings `holidays` key | P4/P5 |
| Overtime multiplier and night-diff window | 1.25×; 22:00–06:00 | P4 |
| Salary effective dating | Immediate; future dates rejected for now (D-8) | P5 |
| Bank reveal policy (who may reveal, is it logged) | Admin only, audited | P2 |

Record answers in the decision log, then update the affected phase file and `05`.
