# 05 — Settings and Payroll Calculator (Phase P4)

**Goal:** contribution and tax rules live in effective-dated data, and one pure function turns
approved minutes into money. This phase is the single source of payroll math.

**Prerequisites:** phase 04 gate passed.

**Exit demo:** the calculator fixture suite passes, including the canonical ₱1,362.50 day-net
case; changing a table creates a new version without altering an earlier period; no calculator
file imports Mongoose or any model.

**Contract anchors:** `05` §2.8, §4, §7, §9.8 · `03` B7, B9 · `06` P4 · `README` CR-1 ·
`docs/PAYROLL-RULES.md`.

---

## Settings shape (freeze this before coding)

`resolveSettings(asOfDateKey)` returns `{ values, versions }`:

```js
values = {
  payFrequency:      { type: 'monthly', periodsPerMonth: 1 },
  dayMultipliers:    { regular: 1, rest_day: 1.3, special_working: 1,
                       special_non_working: 1.3, regular_holiday: 2 },
  overtimeMultiplier: 1.25,
  nightDiffMultiplier: 0.1,
  sss:               { type: 'table',
                       brackets: [{ minMinor: 0, maxMinor: 4249900, employeeMinor: 25000 }] },
  philhealth:        { rate: 0.05, employeeShare: 0.5,
                       floorMinor: 1000000, ceilingMinor: 10000000 },
  hdmf:              { rate: 0.02, baseCapMinor: 1000000, amountCapMinor: 20000 },
  withholdingTax:    { type: 'progressive',
                       brackets: [{ minMinor: 0, maxMinor: 2083300, baseMinor: 0, rate: 0 }] },
  holidays:          [{ date: '2026-12-25', name: 'Christmas Day',
                        dayType: 'regular_holiday' }]
}
versions = { sss: 3, philhealth: 1, withholdingTax: 2, payFrequency: 1, holidays: 1, … }
```

Rules: bracket `maxMinor` is inclusive; the last bracket uses `maxMinor: null`. Tax is
`baseMinor + round((taxable − minMinor) × rate)`. SSS uses a fixed employee amount per bracket.
Missing required keys throw `500 SETTINGS_MISSING` — never silently default.

---

## Tasks

- [ ] **PS-401 — `settings` model and overlap rules**
  Build: versioned, effective-dated settings documents.
  Files: `server/src/modules/settings/settings.model.js`,
  `server/tests/unit/settings.model.test.js`.
  Rules: fields `key`, `value` (Mixed), `effectiveFrom`, `effectiveTo` (nullable), `version`,
  `updatedBy`. Index `(key, effectiveFrom desc)`. One open window per key at a time; windows for
  the same key must not overlap. `effectiveFrom` is UTC midnight of a `dateKey`.
  Verify: unit tests: a second open window for the same key fails a pre-save guard; overlapping
  dates are rejected; a closed window followed by a new one is accepted.

- [ ] **PS-402 — Settings resolution service**
  Build: the only way to read settings.
  Files: `server/src/modules/settings/settings.service.js`,
  `server/tests/unit/settings.resolve.test.js`.
  Rules: `resolveSettings(dateKey)` validates the key, loads every row where
  `effectiveFrom <= utcMidnight(dateKey)` and (`effectiveTo` is null or `>=` that date), picks
  the latest `effectiveFrom` per key, and returns `{ values, versions }`. Required keys:
  `payFrequency`, `dayMultipliers`, `overtimeMultiplier`, `nightDiffMultiplier`, `sss`,
  `philhealth`, `hdmf`, `withholdingTax`, `holidays`. Missing → `500 SETTINGS_MISSING`.
  Resolution uses the **period end**, never “now”. No writes.
  Verify: unit tests: picks the version effective on the date; ignores future rows; missing key
  throws; two versions resolve correctly on either side of the boundary.

- [ ] **PS-403 — Settings admin API and audit**
  Build: read and change settings without a deploy.
  Files: `server/src/modules/settings/settings.controller.js`, `settings.routes.js`,
  `settings.validation.js`; mount in `app.js`; `shared/constants/auditActions.js`.
  Rules: `GET /api/settings?asOf=YYYY-MM-DD` (admin) returns resolved values + versions;
  `GET /api/settings/:key?asOf=` returns one key + version history; `PATCH /api/settings/:key`
  `{ value, effectiveFrom }` creates a new version. If `effectiveFrom` equals the open window's
  start, replace its value and increment `version`; otherwise close the current window at
  `effectiveFrom − 1 day` and insert the new row. Backdating before the current window start →
  `409 INVALID_STATE`. Writing settings for a **locked** period → `409 PAYROLL_LOCKED`.
  Audit `settings.update` with key, old/new version, and effective date (no secrets).
  All responses use the envelope; `value` may be large but is admin-only.
  Verify: integration tests: change effective tomorrow → today still resolves the old value;
  version increments; audit row; employee gets 403.

- [ ] **PS-404 — Seed settings and holidays**
  Build: idempotent seed with clearly labelled sample tables.
  Files: `server/src/scripts/seed-settings.js`, `server/src/modules/settings/settings.seed.js`.
  Rules: insert only if the key has no rows (unless `--force`, which adds a new version effective
  today). Include the nine keys above. Tax and contribution values are **samples**: mark them
  in the seed file comment and print a warning at the end of the script. Holidays for 2026 use
  `dateKey` + `dayType`, one source only. Script exits non-zero on invalid data.
  Verify: run twice → no duplicates; `resolveSettings(todayKey())` returns all keys; the script
  prints the sample-data warning; `pnpm --filter server seed:settings` is wired at the root.

- [ ] **PS-405 — Holiday resolution and calendar route**
  Build: one source for day type and multiplier, used at attendance approval.
  Files: `server/src/modules/settings/holiday.service.js`,
  `server/src/modules/settings/settings.controller.js` (calendar handler),
  `settings.routes.js`, extend `attendance.service.js`.
  Rules: `resolveDayType({ dateKey, schedule })` → `{ dayType, dayMultiplier }`:
  a holiday entry wins; otherwise a weekday not in `schedule.workDays` is `rest_day` (1.3);
  otherwise `regular` (1.0). `GET /api/calendar/holidays?year=` is authenticated and returns the
  year's entries. When an attendance row is approved and `dayType === 'regular'` with
  `dayMultiplier === 1`, the service sets the resolved values before saving. Admin overrides
  keep an explicit `dayType`/`dayMultiplier`. Never duplicate a holiday map in the client.
  Verify: tests: Christmas resolves `regular_holiday`/2.0; a Sunday outside a Mon–Fri schedule
  resolves `rest_day`/1.3; a normal Tuesday stays `regular`/1.0; approval persists the resolved
  values.

- [ ] **PS-406 — Calculator: rates and day pay**
  Build: pure rate derivation and per-day earnings/penalties.
  Files: `server/src/modules/payroll/payroll.calculator.js`,
  `server/tests/unit/payroll.rates.test.js`,
  `server/tests/fixtures/payroll.fixture.js`.
  Rules: signature
  `calculatePayroll({ employee, period, attendance, settings, adjustments })` →
  `{ employeeId, earnings, deductions, grossMinor, deductionsMinor, netMinor, snapshot, warnings }`.
  No imports outside `shared/utils/money.js` (and small local helpers). Rate rules:
  ```text
  workDaysPerWeek  = employee.schedule.workDays.length
  monthlyWorkDays  = workDaysPerWeek * 52 / 12
  monthly: dailyRate = round(baseRateMinor / monthlyWorkDays)
  daily:   dailyRate = baseRateMinor
  hourly:  dailyRate = round(baseRateMinor * hoursPerDay)
  hourlyRate = round(dailyRate / hoursPerDay)
  perMinute  = dailyRate / (hoursPerDay * 60)      // never rounded before use
  ```
  Day rules (for `status === 'approved'`, `isAbsent === false`; skip everything else):
  ```text
  base         = round(dailyRate * dayMultiplier)
  premium      = round(dailyRate * (dayMultiplier - 1))
  BASE_PAY     = base - premium                    // equals dailyRate for multipliers >= 1
  HOLIDAY_PREMIUM = premium                        // omit when 0
  OVERTIME     = round(overtimeMinutes * perMinute * overtimeMultiplier)
  NIGHT_DIFF   = round(nightDiffMinutes * perMinute * nightDiffMultiplier)
  LATE         = round(lateMinutes * perMinute)
  UNDERTIME    = round(undertimeMinutes * perMinute)
  penaltyCap   = BASE_PAY + OVERTIME + NIGHT_DIFF
  LATE + UNDERTIME are capped at penaltyCap (late first, then undertime)
  ```
  `dayMultiplier` comes from the attendance row; validate `>= 1`. Absence contributes nothing.
  Verify: rate tests for monthly/daily/hourly; holiday split (`2.0` → base 120000 + premium
  120000); OT/ND/late lines; penalty cap.

- [ ] **PS-407 — Calculator: adjustments, contributions, tax, and net**
  Build: the period total and the statutory order.
  Files: extend `payroll.calculator.js`, `server/tests/unit/payroll.totals.test.js`.
  Rules:
  - Aggregate day lines by code across the period (sum rounded day lines, sum minutes).
  - `allowance`/`bonus` adjustments add earnings lines; `deduction`/`loan` add deduction lines.
    Only adjustments passed in are applied; the service passes `pending` ones.
  - `grossMinor = Σ earnings.amountMinor` (CR-1).
  - `monthlyEquivalent = round(grossMinor * periodsPerMonth)`.
  - SSS: fixed bracket lookup on `monthlyEquivalent`; `monthlyPeriodShare = round(employeeMinor /
    periodsPerMonth)`.
  - PhilHealth: `base = clamp(monthlyEquivalent, floorMinor, ceilingMinor)`;
    `monthly = round(base * rate * employeeShare)`; period share divided by `periodsPerMonth`.
  - HDMF: `base = clamp(monthlyEquivalent, 0, baseCapMinor)`;
    `monthly = min(round(base * rate), amountCapMinor)`; period share divided.
  - `taxableMonthly = max(0, monthlyEquivalent − monthly SSS − monthly PhilHealth − monthly HDMF)`.
  - Tax from the progressive table; period share divided by `periodsPerMonth`.
  - `deductionsMinor = Σ deductions`; `netMinor = max(0, grossMinor − deductionsMinor)`.
  - Warnings: `NO_ATTENDANCE` (zero approved rows), `NET_CLAMPED` (raw net < 0, include
    `shortfallMinor`), `ZERO_PAY` (gross 0). Warnings never throw.
  - Snapshot: `payType`, `baseRateMinor`, `dailyRateMinor`, `hourlyRateMinor`, `workDays`,
    `hoursPerDay`, `periodsPerMonth`, `settingsVersions`, `employeeNo`, `employeeName`.
  Verify: totals tests: tax is computed after contributions (compare against hand-computed
  fixture); monthlyization for semi-monthly; allowance/bonus add, loan/deduction subtract; net
  clamp with a large loan; no attendance → zero + warning.

- [ ] **PS-408 — Calculator fixture suite**
  Build: the mandatory table from `06` §4.3 plus CR-1 cases.
  Files: `server/tests/unit/payroll.calculator.test.js`,
  `server/tests/fixtures/payroll.fixture.js`.
  Rules: fixture settings use explicit zero tables where a test is about day pay, so results are
  deterministic and independent of seed data. Required cases:
  ```text
  monthly regular 08:00–17:00, actual 08:10–18:00
    dailyRate 120000; BASE_PAY 120000; OVERTIME 18750; gross 138750;
    LATE 2500; deductions 2500; net 136250
  daily payType 120000/day        → same day result
  hourly 15000/h × 8h             → dailyRate 120000
  partial period 10 days          → gross 1200000, not a full month
  no attendance                   → gross 0, net 0, NO_ATTENDANCE
  absence                         → 0 for that day
  break overrun 30 min, stayed late → OT 30 min, 7500
  night diff 480 min              → 12000
  regular holiday 2.0             → base 120000 + premium 120000
  adjustments                     → gross +70000, deductions +40000
  net clamp                       → net 0 + NET_CLAMPED warning
  rejected/pending rows passed in → ignored
  rounding                        → line rounded, sum of rounded lines exact
  ```
  Verify: `pnpm --filter server test -- payroll` → all green; the canonical case asserts
  `grossMinor === 138750`, `deductionsMinor === 2500`, `netMinor === 136250`.

- [ ] **PS-409 — `docs/PAYROLL-RULES.md`**
  Build: the human-readable contract generated from this phase.
  Files: `Payroll_System/docs/PAYROLL-RULES.md`.
  Rules: document units, rate formulas, day multipliers, day-pay lines, CR-1 grouping, penalty
  cap, period gross, monthlyization, SSS/PhilHealth/HDMF/tax order, rounding, warning codes,
  the canonical worked example, and the settings shape. State clearly that seeded tables are
  samples to be replaced by the employer's current tables.
  Verify: every formula in the doc maps to a named test; a new developer can reproduce
  `136250` from the doc alone.

---

## Exit gate

- [ ] Settings resolve by period date; a table change never alters an earlier period.
- [ ] All nine required keys are seeded; the seed is idempotent.
- [ ] Holidays and rest days resolve from one source and persist on approval.
- [ ] The calculator imports no model, database, or Express code.
- [ ] Every case in `06` §4.3 has a test; the canonical day net is exactly `136250`.
- [ ] Tax is computed after SSS, PhilHealth, and HDMF.
- [ ] `docs/PAYROLL-RULES.md` matches the code and tests.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| P0-10 three daily rates | One formula in one pure module; no controller math |
| P0-11 OT/holiday double pay | OT separate; holiday is a multiplier + premium shown once |
| P0-13 full month for partial period | Period gross sums earned days only |
| P0-14 tax before contributions | Taxable base subtracts SSS/PH/HDMF first |
| P1-07 dead night-diff flag | ND from actual minute overlap |
| P1-04/P1-05 dashboard math drift | Dashboard will read stored minutes/totals, not recompute |
| Hard-coded tax tables | Effective-dated settings with versions |
