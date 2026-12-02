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
settingsSchema.index(
  { key: 1 },
  { unique: true, partialFilterExpression: { effectiveTo: null } }
);

settingsSchema.pre('save', async function checkWindowOverlap(next) {
  if (this.effectiveTo && this.effectiveTo < this.effectiveFrom) {
    return next(new Error('effectiveTo cannot be before effectiveFrom'));
  }

  if (
    !this.isNew &&
    !this.isModified('effectiveFrom') &&
    !this.isModified('effectiveTo')
  ) {
    return next();
  }

  const conditions = [
    {
      $or: [
        { effectiveTo: null },
        { effectiveTo: { $gte: this.effectiveFrom } },
      ],
    },
  ];

  if (this.effectiveTo) {
    conditions.push({ effectiveFrom: { $lte: this.effectiveTo } });
  }

  const overlap = await this.constructor.findOne({
    _id: { $ne: this._id },
    key: this.key,
    $and: conditions,
  });

  if (overlap) {
    return next(new Error('Settings windows overlap for this key'));
  }

  return next();
});

export const Settings =
  mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
