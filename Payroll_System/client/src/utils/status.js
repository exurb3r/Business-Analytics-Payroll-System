export function deriveAttendanceStatus(record = {}) {
  if (record.status === 'rejected') return { key: 'rejected', label: 'Rejected' };
  if (record.status === 'pending') return { key: 'pending', label: 'Pending' };
  if (record.isAbsent) return { key: 'absent', label: 'Absent' };

  const flags = [];
  if (record.lateMinutes > 0) flags.push('Late');
  if (record.undertimeMinutes > 0) flags.push('Undertime');
  if (record.overtimeMinutes > 0) flags.push('Overtime');
  if (record.nightDiffMinutes > 0) flags.push('Night diff');
  if (flags.length === 0) flags.push('On time');

  return { key: 'approved', label: 'Approved', flags };
}
