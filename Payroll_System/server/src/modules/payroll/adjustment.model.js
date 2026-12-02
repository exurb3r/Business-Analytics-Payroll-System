import mongoose from 'mongoose';

const { Schema } = mongoose;

const adjustmentSchema = new Schema(
  {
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
    type: {
      type: String,
      enum: ['allowance', 'bonus', 'deduction', 'loan'],
      required: true,
    },
    amountMinor: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => Number.isSafeInteger(value) && value > 0,
        message: 'amountMinor must be a positive integer minor unit',
      },
    },
    reason: { type: String, required: true, trim: true, maxlength: 240 },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'applied', 'cancelled'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

adjustmentSchema.index({ periodId: 1, status: 1 });
adjustmentSchema.index({ employeeId: 1, periodId: 1 });
adjustmentSchema.index({ createdAt: -1 });

export const Adjustment =
  mongoose.models.Adjustment || mongoose.model('Adjustment', adjustmentSchema);
