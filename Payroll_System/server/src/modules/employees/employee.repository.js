import { Employee } from './employee.model.js';

export function findById(id) {
  return Employee.findById(id).populate('userId', 'email').lean();
}

export function findByUserId(userId) {
  return Employee.findOne({ userId }).populate('userId', 'email').lean();
}

export function findRawById(id, session = null) {
  const query = Employee.findById(id).select('+bank');
  return session ? query.session(session) : query;
}

export function listEmployees(filter, { skip, limit }) {
  return Employee.find(filter)
    .populate('userId', 'email')
    .sort({ lastName: 1, firstName: 1 })
    .skip(skip)
    .limit(limit)
    .lean();
}

export function countEmployees(filter) {
  return Employee.countDocuments(filter);
}

export function existsByEmployeeNo(employeeNo, session = null) {
  const query = Employee.exists({ employeeNo });
  return session ? query.session(session) : query;
}

export function existsByUserId(userId, session = null) {
  const query = Employee.exists({ userId });
  return session ? query.session(session) : query;
}

export function createEmployee(document, session) {
  return Employee.create([document], { session }).then(([created]) => created);
}
