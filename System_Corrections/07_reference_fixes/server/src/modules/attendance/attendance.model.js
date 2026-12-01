import mongoose from 'mongoose';
import { ALL_ATTENDANCE_STATUSES, ATTENDANCE_STATUS } from '../../shared/constants/attendanceStatus.js';

const { Schema } = mongoose;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const attendanceSchema = new Schema(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    date: {
      type: Date,
      required: true,
    },
    timeIn: {
      type: String,
      default: null,
      validate: {
        validator: (value) => value === null || TIME.test(value),
        message: 'timeIn must be HH:mm or null',
      },
    },
    timeOut: {
      type: String,
      default: null,
      validate: {
        validator: (value) => value === null || TIME.test(value),
        message: 'timeOut must be HH:mm or null',
      },
    },
    breakMinutes: {
      type: Number,
      default: 0,
      min: 0,
      max: 24 * 60,
    },
    isAbsent: {
      type: Boolean,
      default: false,
    },
    minutesWorked: { type: Number, default: 0, min: 0 },
    lateMinutes: { type: Number, default: 0, min: 0 },
    undertimeMinutes: { type: Number, default: 0, min: 0 },
    overtimeMinutes: { type: Number, default: 0, min: 0 },
    nightDiffMinutes: { type: Number, default: 0, min: 0 },
    dayType: {
      type: String,
      enum: ['regular', 'rest_day', 'special_working', 'special_non_working', 'regular_holiday'],
      default: 'regular',
    },
    dayMultiplier: { type: Number, default: 1, min: 1 },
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
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

attendanceSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ dateKey: 1, status: 1 });

attendanceSchema.pre('validate', function normalize(next) {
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

attendanceSchema.set('toJSON', {
  versionKey: false,
});

export const Attendance =
  mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);
