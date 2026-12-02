import mongoose from 'mongoose';
import { assertDateKey, utcMidnight } from '../../shared/utils/dates.js';

const { Schema } = mongoose;

const payPeriodSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, unique: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    payDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

payPeriodSchema.index({ startDate: 1, endDate: 1 }, { unique: true });
payPeriodSchema.index({ startDate: -1 });
payPeriodSchema.index({ status: 1, startDate: -1 });

payPeriodSchema.pre('validate', function normalizePeriod(next) {
  for (const field of ['startDate', 'endDate', 'payDate']) {
    if (typeof this[field] === 'string') {
      try {
        this[field] = utcMidnight(this[field]);
      } catch {
        // Field validation reports the invalid date.
      }
    }
  }
  next();
});

payPeriodSchema.pre('validate', function validateOrder(next) {
  if (this.startDate && this.endDate && this.startDate > this.endDate) {
    return next(new Error('startDate must be on or before endDate'));
  }
  if (this.endDate && this.payDate && this.payDate < this.endDate) {
    return next(new Error('payDate must be on or after endDate'));
  }
  next();
});

export function periodDateKey(value) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

export { assertDateKey };
export const PayPeriod =
  mongoose.models.PayPeriod || mongoose.model('PayPeriod', payPeriodSchema);
