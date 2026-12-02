import mongoose from 'mongoose';
import {
  ALL_PAYROLL_STATUSES,
  PAYROLL_STATUS,
} from '../../shared/constants/payrollStatus.js';

const { Schema } = mongoose;

const minorField = () => ({
  type: Number,
  default: 0,
  min: 0,
  validate: {
    validator: (value) => Number.isSafeInteger(value) && value >= 0,
    message: 'Amount must be a non-negative integer minor unit',
  },
});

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
      enum: ALL_PAYROLL_STATUSES,
      default: PAYROLL_STATUS.DRAFT,
    },
    totals: {
      grossMinor: minorField(),
      deductionsMinor: minorField(),
      netMinor: minorField(),
      employeeCount: {
        type: Number,
        default: 0,
        min: 0,
        validate: {
          validator: (value) => Number.isInteger(value) && value >= 0,
          message: 'employeeCount must be a non-negative integer',
        },
      },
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
