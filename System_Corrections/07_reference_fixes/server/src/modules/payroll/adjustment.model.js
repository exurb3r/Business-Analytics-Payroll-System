import mongoose from 'mongoose';

const { Schema } = mongoose;

const adjustmentSchema = new Schema(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    periodId: {
      type: Schema.Types.ObjectId,
      ref: 'PayPeriod',
      required: true,
      index: true,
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
    reason: { type: String, required: true, trim: true },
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

export const Adjustment =
  mongoose.models.Adjustment || mongoose.model('Adjustment', adjustmentSchema);
