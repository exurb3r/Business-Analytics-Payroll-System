import mongoose from 'mongoose';

const { Schema } = mongoose;

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, trim: true },
    value: { type: Schema.Types.Mixed, required: true },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date, default: null },
    version: { type: Number, default: 1, min: 1 },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

settingsSchema.index({ key: 1, effectiveFrom: -1 });
settingsSchema.index({ key: 1, effectiveFrom: 1, effectiveTo: 1 }, { unique: false });

export const Settings =
  mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
