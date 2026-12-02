import { Settings } from './settings.model.js';
import { todayKey, utcMidnight } from '../../shared/utils/dates.js';

// SAMPLE POLICY INPUTS. Replace these SSS, PhilHealth, HDMF, and withholding-tax
// values with the employer's current effective-dated tables before production.
export const SAMPLE_DATA_WARNING =
  'Settings seeded with SAMPLE contribution/tax tables. Replace them with the employer\'s current tables.';

export const DEFAULT_SETTINGS = Object.freeze({
  payFrequency: { type: 'monthly', periodsPerMonth: 1 },
  dayMultipliers: {
    regular: 1,
    rest_day: 1.3,
    special_working: 1,
    special_non_working: 1.3,
    regular_holiday: 2,
  },
  overtimeMultiplier: 1.25,
  nightDiffMultiplier: 0.1,
  sss: {
    type: 'table',
    brackets: [
      { minMinor: 0, maxMinor: 4_249_900, employeeMinor: 25_000 },
      { minMinor: 4_249_901, maxMinor: null, employeeMinor: 45_000 },
    ],
  },
  philhealth: {
    rate: 0.05,
    employeeShare: 0.5,
    floorMinor: 1_000_000,
    ceilingMinor: 10_000_000,
  },
  hdmf: {
    rate: 0.02,
    baseCapMinor: 1_000_000,
    amountCapMinor: 20_000,
  },
  withholdingTax: {
    type: 'progressive',
    brackets: [
      { minMinor: 0, maxMinor: 2_083_300, baseMinor: 0, rate: 0 },
      { minMinor: 2_083_301, maxMinor: 3_333_200, baseMinor: 0, rate: 0.15 },
      { minMinor: 3_333_201, maxMinor: 6_666_600, baseMinor: 187_500, rate: 0.2 },
      { minMinor: 6_666_601, maxMinor: 16_666_600, baseMinor: 854_180, rate: 0.25 },
      { minMinor: 16_666_601, maxMinor: 66_666_600, baseMinor: 3_354_180, rate: 0.3 },
      { minMinor: 66_666_601, maxMinor: null, baseMinor: 18_354_180, rate: 0.35 },
    ],
  },
  holidays: [
    { date: '2026-01-01', name: "New Year's Day", dayType: 'regular_holiday' },
    { date: '2026-04-09', name: 'Araw ng Kagitingan', dayType: 'regular_holiday' },
    { date: '2026-05-01', name: 'Labor Day', dayType: 'regular_holiday' },
    { date: '2026-06-12', name: 'Independence Day', dayType: 'regular_holiday' },
    { date: '2026-11-30', name: 'Bonifacio Day', dayType: 'regular_holiday' },
    { date: '2026-12-25', name: 'Christmas Day', dayType: 'regular_holiday' },
    { date: '2026-12-30', name: 'Rizal Day', dayType: 'regular_holiday' },
  ],
});

export const DEFAULT_SETTING_KEYS = Object.freeze(Object.keys(DEFAULT_SETTINGS));

function dayBefore(date) {
  return new Date(date.getTime() - 86400000);
}

export async function seedSettings({
  effectiveFrom,
  force = false,
  updatedBy = null,
} = {}) {
  const from = utcMidnight(effectiveFrom ?? (force ? todayKey() : '2026-01-01'));
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const open = await Settings.findOne({ key, effectiveTo: null }).sort({
      effectiveFrom: -1,
    });

    if (!open) {
      await Settings.create({
        key,
        value,
        effectiveFrom: from,
        effectiveTo: null,
        version: 1,
        updatedBy,
      });
      created += 1;
      continue;
    }

    if (!force) {
      skipped += 1;
      continue;
    }

    if (from < open.effectiveFrom) {
      throw new Error(`Cannot backdate ${key} before its open window`);
    }

    if (from.getTime() === open.effectiveFrom.getTime()) {
      open.value = value;
      open.version += 1;
      open.updatedBy = updatedBy;
      await open.save();
    } else {
      open.effectiveTo = dayBefore(from);
      await open.save();
      await Settings.create({
        key,
        value,
        effectiveFrom: from,
        effectiveTo: null,
        version: open.version + 1,
        updatedBy,
      });
    }
    updated += 1;
  }

  return { created, updated, skipped };
}
