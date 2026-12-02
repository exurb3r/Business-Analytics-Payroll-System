import mongoose from 'mongoose';

const { Schema } = mongoose;

const minorField = () => ({
  type: Number,
  required: true,
  min: 0,
  validate: {
    validator: (value) => Number.isSafeInteger(value) && value >= 0,
    message: 'Amount must be a non-negative integer minor unit',
  },
});

const earningSchema = new Schema(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    minutes: { type: Number, default: null },
    rateMinor: { type: Number, default: null },
    amountMinor: minorField(),
  },
  { _id: false }
);

const deductionSchema = new Schema(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    amountMinor: minorField(),
  },
  { _id: false }
);

const warningSchema = new Schema(
  {
    code: { type: String, required: true },
    message: { type: String, required: true },
    shortfallMinor: { type: Number, default: null },
  },
  { _id: false }
);

const payslipSchema = new Schema(
  {
    runId: {
      type: Schema.Types.ObjectId,
      ref: 'PayrollRun',
      required: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    periodId: {
      type: Schema.Types.ObjectId,
      ref: 'PayPeriod',
      required: true,
    },
    periodStartDate: { type: Date, default: null },
    earnings: { type: [earningSchema], default: [] },
    deductions: { type: [deductionSchema], default: [] },
    grossMinor: minorField(),
    deductionsMinor: { ...minorField(), default: 0 },
    netMinor: minorField(),
    warnings: { type: [warningSchema], default: [] },
    snapshot: {
      payType: String,
      baseRateMinor: Number,
      dailyRateMinor: Number,
      hourlyRateMinor: Number,
      workDays: [String],
      hoursPerDay: Number,
      periodsPerMonth: Number,
      settingsVersions: { type: Schema.Types.Mixed, default: {} },
      employeeNo: String,
      employeeName: String,
    },
  },
  { timestamps: true }
);

payslipSchema.index({ runId: 1, employeeId: 1 }, { unique: true });
payslipSchema.index({ employeeId: 1, periodId: 1 });
payslipSchema.index({ employeeId: 1, periodStartDate: -1 });
payslipSchema.index({ runId: 1, createdAt: -1 });

export const Payslip =
  mongoose.models.Payslip || mongoose.model('Payslip', payslipSchema);
