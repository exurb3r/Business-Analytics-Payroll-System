# Payroll rules

The calculator in `server/src/modules/payroll/payroll.calculator.js` is the only place pay is
computed. It is pure: no Mongoose, Express, or database imports. Inputs and outputs use integer
minor units (centavos).

> The seeded SSS, PhilHealth, HDMF, and withholding-tax tables are **samples**. Replace them with
> the employer's current effective-dated tables and obtain sign-off before production.

## 1. Units and dates

- Money is an integer number of centavos: `₱1,234.56` is `123456`.
- Business dates are `YYYY-MM-DD` in `Asia/Manila`; payroll resolves settings by the period
  dates, never by the current clock.
- Round each line with `Math.round` (half-up), then sum the rounded lines. Do not round a
  per-minute rate before multiplying.

## 2. Rates

```text
workDaysPerWeek = employee.schedule.workDays.length
monthlyWorkDays = workDaysPerWeek × 52 / 12

monthly: dailyRateMinor = round(baseRateMinor / monthlyWorkDays)
daily:   dailyRateMinor = baseRateMinor
hourly:  dailyRateMinor = round(baseRateMinor × hoursPerDay)

hourlyRateMinor = round(dailyRateMinor / hoursPerDay)
perMinute       = dailyRateMinor / (hoursPerDay × 60)
```

The canonical monthly employee earns `baseRateMinor = 2_600_000` over 5 days per week:
`monthlyWorkDays = 21.6667`, `dailyRateMinor = 120_000`, `hourlyRateMinor = 15_000`, and
`perMinute = 250`.

Covered by `payroll.rates.test.js` (`resolves monthly, daily, and hourly rates`).

## 3. Day multipliers

| Day type | Multiplier |
|---|---:|
| `regular` | 1.00 |
| `rest_day` | 1.30 |
| `special_working` | 1.00 |
| `special_non_working` | 1.30 |
| `regular_holiday` | 2.00 |

The attendance row carries `dayType` and `dayMultiplier`. Approval resolves them from the single
holiday/rest-day source when the row is still `regular`/`1`; an admin override keeps explicit
values. Salary and holiday tables are data, not code.

## 4. Day pay

Only `status === 'approved'` and `isAbsent === false` rows contribute.

```text
baseWithMultiplier = round(dailyRateMinor × dayMultiplier)
premiumMinor       = round(dailyRateMinor × (dayMultiplier − 1))
BASE_PAY           = baseWithMultiplier − premiumMinor   // equals dailyRateMinor
HOLIDAY_PREMIUM    = premiumMinor                        // omitted when 0
OVERTIME           = round(overtimeMinutes × perMinute × overtimeMultiplier)
NIGHT_DIFF         = round(nightDiffMinutes × perMinute × nightDiffMultiplier)
LATE               = round(lateMinutes × perMinute)
UNDERTIME          = round(undertimeMinutes × perMinute)
```

The day penalty cap is `BASE_PAY + OVERTIME + NIGHT_DIFF`. Late is applied first, then
undertime, and their sum cannot exceed the cap. Absence earns zero and never creates a
deduction line, so it cannot be double-counted.

`BASE_PAY` is one regular day; `HOLIDAY_PREMIUM` is the extra multiplier amount. Their sum is
the day's gross. Overtime is never embedded in `BASE_PAY`.

Covered by `payroll.rates.test.js` and `payroll.calculator.test.js`.

## 5. Period gross and CR-1 grouping

```text
earnings[]   = BASE_PAY, HOLIDAY_PREMIUM, OVERTIME, NIGHT_DIFF, ALLOWANCE, BONUS
deductions[] = LATE, UNDERTIME, SSS, PHILHEALTH, HDMF, WITHHOLDING_TAX, LOAN, OTHER_DEDUCTION

grossMinor               = Σ earnings.amountMinor
attendanceDeductionsMinor = Σ LATE + UNDERTIME
deductionsMinor          = Σ deductions.amountMinor
netMinor                 = max(0, grossMinor − deductionsMinor)
```

Late and undertime are deductions from gross, not negative earnings. Absence is not a deduction
line. Adjustment types `allowance`/`bonus` add earnings; `deduction`/`loan` add deductions.

## 6. Monthlyization, contributions, and tax

```text
periodsPerMonth     = settings.payFrequency.periodsPerMonth
taxableGrossMinor   = max(0, grossMinor − attendanceDeductionsMinor)
monthlyEquivalent   = round(taxableGrossMinor × periodsPerMonth)

SSS monthly         = the matching fixed bracket on monthlyEquivalent
PhilHealth monthly  = round(clamp(monthlyEquivalent, floor, ceiling) × rate × employeeShare)
HDMF monthly        = min(round(clamp(monthlyEquivalent, 0, baseCap) × rate), amountCap)

taxableMonthly      = max(0, monthlyEquivalent − SSS monthly − PhilHealth monthly − HDMF monthly)
tax monthly         = baseMinor + round((taxableMonthly − minMinor) × rate)

period share        = round(monthly amount / periodsPerMonth)
```

Tax is computed **after** SSS, PhilHealth, and HDMF. Late/undertime reduce the taxable base;
loans and other deductions do not. A bracket's `maxMinor` is inclusive; the last bracket uses
`null`.

Covered by `payroll.totals.test.js` (`computes tax after SSS, PhilHealth, and HDMF` and
`monthlyizes a semi-monthly period...`).

## 7. Rounding and warnings

- Round each earning/deduction line, then sum.
- Clamp net at zero.
- Warning codes:
  - `NO_ATTENDANCE` — no approved attendance rows.
  - `ZERO_PAY` — gross is zero.
  - `NET_CLAMPED` — raw net was negative; includes `shortfallMinor`.
- Warnings never throw and never change the arithmetic.

Covered by `payroll.calculator.test.js` (`clamps a negative net and reports the shortfall` and
`returns zero pay and warnings with no attendance`).

## 8. Settings shape

`resolveSettings(dateKey)` returns `{ values, versions }`. `values` contains:

```js
{
  payFrequency:       { type: 'monthly', periodsPerMonth: 1 },
  dayMultipliers:     { regular: 1, rest_day: 1.3, special_working: 1,
                        special_non_working: 1.3, regular_holiday: 2 },
  overtimeMultiplier: 1.25,
  nightDiffMultiplier: 0.1,
  sss:                { type: 'table', brackets: [
                        { minMinor: 0, maxMinor: 4249900, employeeMinor: 25000 }] },
  philhealth:         { rate: 0.05, employeeShare: 0.5,
                        floorMinor: 1000000, ceilingMinor: 10000000 },
  hdmf:               { rate: 0.02, baseCapMinor: 1000000, amountCapMinor: 20000 },
  withholdingTax:     { type: 'progressive', brackets: [
                        { minMinor: 0, maxMinor: 2083300, baseMinor: 0, rate: 0 }] },
  holidays:           [{ date: '2026-12-25', name: 'Christmas Day',
                         dayType: 'regular_holiday' }]
}
```

`versions` maps each key to its effective version. The calculator receives `values` with a
`versions` property for the payslip snapshot. Missing required keys raise
`500 SETTINGS_MISSING`; the code never silently substitutes defaults.

## 9. Period resolution and locks

A run resolves settings at the **period end date**, not the current date. The payslip stores the
resolved versions, so a later settings change cannot alter an approved snapshot.

Once a run is `calculated`, `approved`, or `paid`, the containing period is locked: attendance,
settings effective in that period, and adjustment writes return `409 PAYROLL_LOCKED`. A closed
period returns `409 INVALID_STATE` (`PERIOD_CLOSED`). Reads stay available. The lock check and
the write share one request; a concurrent calculate is accepted at MVP scale.

## 10. Canonical worked example

```text
baseRateMinor = 2_600_000, monthly, 5 work days, 8 hours/day
dailyRateMinor = 120_000
scheduled 08:00–17:00, break 60
actual 08:10–18:00, break 60
late = 10, overtime = 60
perMinute = 250

BASE_PAY  = 120_000
OVERTIME  = round(60 × 250 × 1.25) = 18_750
grossMinor = 138_750
LATE       = round(10 × 250) = 2_500
deductionsMinor = 2_500
netMinor   = 138_750 − 2_500 = 136_250   // ₱1,362.50
```

This exact result is asserted in `payroll.calculator.test.js` (`computes the canonical monthly
regular day`).
