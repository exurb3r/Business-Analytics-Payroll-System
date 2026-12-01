// Sample policy inputs. Replace with the employer's current, effective-dated
// tables. Amounts are integer minor units (centavos).
export const DEFAULT_SETTINGS = Object.freeze({
  payFrequency: { periodsPerMonth: 1 },
  overtimeMultiplier: 1.25,
  nightDiffMultiplier: 0.1,
  sssTable: [
    { minMinor: 0, maxMinor: 999_999, employeeMinor: 45_000 },
    { minMinor: 1_000_000, maxMinor: 1_999_999, employeeMinor: 90_000 },
    { minMinor: 2_000_000, maxMinor: 2_999_999, employeeMinor: 112_500 },
    { minMinor: 3_000_000, maxMinor: 3_999_999, employeeMinor: 135_000 },
    { minMinor: 4_000_000, maxMinor: null, employeeMinor: 180_000 },
  ],
  philHealth: {
    floorMinor: 1_000_000,
    ceilingMinor: 10_000_000,
    rate: 0.05,
    employeeShare: 0.5,
  },
  hdmf: {
    ceilingMinor: 1_000_000,
    rate: 0.02,
    maxEmployeeMinor: 20_000,
  },
  taxTable: [
    { upToMinor: 2_083_300, baseMinor: 0, overMinor: 0, rate: 0 },
    { upToMinor: 3_333_200, baseMinor: 0, overMinor: 2_083_300, rate: 0.15 },
    { upToMinor: 6_666_600, baseMinor: 187_500, overMinor: 3_333_300, rate: 0.2 },
    { upToMinor: 16_666_600, baseMinor: 854_180, overMinor: 6_666_700, rate: 0.25 },
    { upToMinor: 66_666_600, baseMinor: 3_354_180, overMinor: 16_666_700, rate: 0.3 },
    { upToMinor: null, baseMinor: 18_354_180, overMinor: 66_666_700, rate: 0.35 },
  ],
  versions: {
    sss: 1,
    philHealth: 1,
    hdmf: 1,
    tax: 1,
    holidays: 1,
    payFrequency: 1,
  },
});
