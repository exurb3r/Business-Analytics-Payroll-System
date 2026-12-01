import mongoose from 'mongoose';

const { Schema } = mongoose;

const earningSchema = new Schema(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    minutes: { type: Number, default: null },
    rateMinor: { type: Number, default: null },
    amountMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const deductionSchema = new Schema(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    amountMinor: { type: Number, required: true, min: 0 },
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
    earnings: { type: [earningSchema], default: [] },
    deductions: { type: [deductionSchema], default: [] },
    grossMinor: { type: Number, required: true, min: 0 },
    netMinor: { type: Number, required: true, min: 0 },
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

export const Payslip =
  mongoose.models.Payslip || mongoose.model('Payslip', payslipSchema);
