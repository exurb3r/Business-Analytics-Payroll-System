import mongoose from 'mongoose';

const { Schema } = mongoose;

const payPeriodSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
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
payPeriodSchema.index({ label: 1 }, { unique: true });

export const PayPeriod =
  mongoose.models.PayPeriod || mongoose.model('PayPeriod', payPeriodSchema);
