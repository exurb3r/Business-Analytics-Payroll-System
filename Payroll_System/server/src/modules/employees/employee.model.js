import mongoose from 'mongoose';

const { Schema } = mongoose;

const WORK_DAYS = Object.freeze(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const scheduleSchema = new Schema(
  {
    workDays: {
      type: [{ type: String, enum: WORK_DAYS }],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: 'At least one working day is required',
      },
    },
    startTime: { type: String, required: true, match: TIME_PATTERN },
    endTime: { type: String, required: true, match: TIME_PATTERN },
    breakMinutes: { type: Number, default: 60, min: 0, max: 24 * 60 },
    hoursPerDay: { type: Number, default: 8, min: 1, max: 24 },
    nightShift: { type: Boolean, default: false },
  },
  { _id: false }
);

const bankSchema = new Schema(
  {
    bankName: { type: String, default: '' },
    accountName: { type: String, default: '' },
    accountNumberEncrypted: { type: String, default: '' },
  },
  { _id: false }
);

const contactSchema = new Schema(
  {
    phone: { type: String, default: '', trim: true, maxlength: 32 },
    address: { type: String, default: '', trim: true, maxlength: 240 },
  },
  { _id: false }
);

const employeeSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    employeeNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    firstName: { type: String, required: true, trim: true },
    middleName: { type: String, default: '', trim: true },
    lastName: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    position: { type: String, required: true, trim: true },
    employmentType: {
      type: String,
      enum: ['full-time', 'part-time', 'contractual'],
      default: 'full-time',
    },
    dateHired: { type: Date, required: true },
    payType: {
      type: String,
      enum: ['monthly', 'daily', 'hourly'],
      required: true,
    },
    baseRateMinor: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => Number.isSafeInteger(value) && value > 0,
        message: 'baseRateMinor must be a positive integer minor unit',
      },
    },
    schedule: { type: scheduleSchema, required: true },
    bank: {
      type: bankSchema,
      select: false,
    },
    contact: {
      type: contactSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'terminated'],
      default: 'active',
    },
    taxStatus: {
      type: String,
      enum: ['single', 'married', 'head_of_household'],
      default: 'single',
    },
  },
  { timestamps: true }
);

employeeSchema.index({ status: 1, lastName: 1, firstName: 1 });

employeeSchema.set('toJSON', {
  versionKey: false,
  transform(_doc, ret) {
    delete ret.bank;
    return ret;
  },
});

export const Employee =
  mongoose.models.Employee || mongoose.model('Employee', employeeSchema);

export { WORK_DAYS };
