import { Attendance } from './attendance.model.js';

export function findByEmployeeAndDateKey(employeeId, dateKey, session = null) {
  const query = Attendance.findOne({ employeeId, dateKey });
  return session ? query.session(session) : query;
}

export function findById(id, session = null) {
  const query = Attendance.findById(id);
  return session ? query.session(session) : query;
}

export function createAttendance(document, session = null) {
  const options = session ? { session } : undefined;
  return Attendance.create([document], options).then(([created]) => created);
}

export function listAttendance(filter, { skip, limit }) {
  return Attendance.find(filter)
    .sort({ dateKey: -1, createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
}

export function countAttendance(filter) {
  return Attendance.countDocuments(filter);
}
