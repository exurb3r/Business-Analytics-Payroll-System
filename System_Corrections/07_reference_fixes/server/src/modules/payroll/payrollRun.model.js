import mongoose from 'mongoose';
import { PAYROLL_STATUS } from '../../shared/constants/payrollStatus.js';

const { Schema } = mongoose;

const payrollRunSchema = new Schema(
  {
    periodId: {
      type: Schema.Types.ObjectId,
      ref: 'PayPeriod',
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: Object.values(PAYROLL_STATUS),
      default: PAYROLL_STATUS.DRAFT,
    },
    totals: {
      grossMinor: { type: Number, default: 0, min: 0 },
      deductionsMinor: { type: Number, default: 0, min: 0 },
      netMinor: { type: Number, default: 0, min: 0 },
      employeeCount: { type: Number, default: 0, min: 0 },
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    calculatedAt: { type: Date, default: null },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

payrollRunSchema.index({ status: 1, createdAt: -1 });

export const PayrollRun =
  mongoose.models.PayrollRun || mongoose.model('PayrollRun', payrollRunSchema);
