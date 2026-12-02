import mongoose from 'mongoose';
import { ALL_DAY_TYPES, DAY_TYPES } from '../../shared/constants/dayTypes.js';
import {
  ALL_ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS,
} from '../../shared/constants/attendanceStatus.js';
import { assertDateKey, utcMidnight } from '../../shared/utils/dates.js';

const { Schema } = mongoose;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const minuteField = () => ({
  type: Number,
  default: 0,
  min: 0,
  validate: {
    validator: (value) => Number.isInteger(value) && value >= 0,
    message: 'Minutes must be a non-negative integer',
  },
});

const attendanceSchema = new Schema(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: (value) => {
          try {
            assertDateKey(value);
            return true;
          } catch {
            return false;
          }
        },
        message: 'dateKey must be a real YYYY-MM-DD date',
      },
    },
    date: { type: Date, required: true },
    timeIn: {
      type: String,
      default: null,
      validate: [
        {
          validator: (value) => value === null || TIME_PATTERN.test(value),
          message: 'timeIn must be HH:mm or null',
        },
        {
          validator(value) {
            return this.isAbsent || value !== null;
          },
          message: 'timeIn is required unless isAbsent is true',
        },
      ],
    },
    timeOut: {
      type: String,
      default: null,
      validate: [
        {
          validator: (value) => value === null || TIME_PATTERN.test(value),
          message: 'timeOut must be HH:mm or null',
        },
        {
          validator(value) {
            return this.isAbsent || value !== null;
          },
          message: 'timeOut is required unless isAbsent is true',
        },
      ],
    },
    breakMinutes: {
      type: Number,
      default: 0,
      min: 0,
      max: 24 * 60,
      validate: {
        validator: (value) => Number.isInteger(value),
        message: 'breakMinutes must be an integer',
      },
    },
    isAbsent: { type: Boolean, default: false },
    minutesWorked: minuteField(),
    lateMinutes: minuteField(),
    undertimeMinutes: minuteField(),
    overtimeMinutes: minuteField(),
    nightDiffMinutes: minuteField(),
    dayType: {
      type: String,
      enum: ALL_DAY_TYPES,
      default: DAY_TYPES.REGULAR,
    },
    dayMultiplier: {
      type: Number,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: ALL_ATTENDANCE_STATUSES,
      default: ATTENDANCE_STATUS.PENDING,
    },
    source: {
      type: String,
      enum: ['self', 'admin', 'import'],
      default: 'self',
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: { type: Date, default: null },
    note: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

attendanceSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ dateKey: 1, status: 1 });

attendanceSchema.pre('validate', function normalizeAttendance(next) {
  if (this.dateKey) {
    try {
      this.date = utcMidnight(this.dateKey);
    } catch {
      // The field validator reports the invalid dateKey.
    }
  }

  if (this.isAbsent) {
    this.timeIn = null;
    this.timeOut = null;
    this.minutesWorked = 0;
    this.lateMinutes = 0;
    this.undertimeMinutes = 0;
    this.overtimeMinutes = 0;
    this.nightDiffMinutes = 0;
  }

  next();
});

export const Attendance =
  mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);
