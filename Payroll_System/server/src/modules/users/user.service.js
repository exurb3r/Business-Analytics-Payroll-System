import { User } from './user.model.js';
import { authUserDto, normalizeEmail } from '../auth/auth.service.js';
import { hashPassword } from '../auth/auth.password.js';
import { Employee } from '../employees/employee.model.js';
import { writeAudit } from '../audit/audit.service.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import { ROLES } from '../../shared/constants/roles.js';
import { conflict, notFound } from '../../shared/errors/AppError.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';
import { adminUserDto } from './user.dto.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function activeAdminCount() {
  return User.countDocuments({ role: ROLES.ADMIN, isActive: true });
}

function auditFields(actor) {
  return {
    actorId: actor.actorId,
    ip: actor.ip,
    requestId: actor.requestId,
  };
}

export async function listUsers(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.q) filter.email = new RegExp(escapeRegex(query.q), 'i');
  if (query.role) filter.role = query.role;
  if (typeof query.isActive === 'boolean') filter.isActive = query.isActive;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return { items: users.map(adminUserDto), meta: buildMeta(total, page, limit) };
}

export async function createUser(input) {
  try {
    const user = await User.create({
      email: normalizeEmail(input.email),
      passwordHash: await hashPassword(input.password),
      role: input.role,
      mustChangePassword: true,
    });
    return adminUserDto(user);
  } catch (error) {
    if (error.code === 11000) {
      throw conflict('DUPLICATE', 'An account with this email already exists', [
        { field: 'email', message: 'already exists' },
      ]);
    }
    throw error;
  }
}

export async function updateRole(userId, role, actor) {
  const user = await User.findById(userId);
  if (!user) throw notFound('NOT_FOUND', 'User not found');

  const previousRole = user.role;
  if (previousRole === role) return adminUserDto(user);

  if (previousRole === ROLES.ADMIN && role !== ROLES.ADMIN && user.isActive) {
    if ((await activeAdminCount()) <= 1) {
      throw conflict('LAST_ADMIN', 'The last active admin cannot be demoted');
    }
  }

  user.role = role;
  await user.save();

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.USER_ROLE_UPDATE,
    entity: 'users',
    entityId: user._id,
    before: { role: previousRole },
    after: { role: user.role },
  });

  return adminUserDto(user);
}

export async function updateStatus(userId, isActive, actor) {
  const user = await User.findById(userId);
  if (!user) throw notFound('NOT_FOUND', 'User not found');

  const previousStatus = Boolean(user.isActive);
  if (previousStatus === isActive) return adminUserDto(user);

  if (user.role === ROLES.ADMIN && previousStatus && !isActive) {
    if ((await activeAdminCount()) <= 1) {
      throw conflict('LAST_ADMIN', 'The last active admin cannot be deactivated');
    }
  }

  user.isActive = isActive;
  await user.save();

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.USER_STATUS_UPDATE,
    entity: 'users',
    entityId: user._id,
    before: { isActive: previousStatus },
    after: { isActive: Boolean(user.isActive) },
  });

  return adminUserDto(user);
}

export async function getMe(userId) {
  const user = await User.findById(userId).select(
    '_id email role isActive mustChangePassword'
  );
  if (!user || !user.isActive) throw notFound('NOT_FOUND', 'User not found');

  const employee = await Employee.findOne({ userId: user._id }).select('_id').lean();
  return authUserDto(user, employee?._id ?? null);
}

export async function updateMe(userId) {
  return getMe(userId);
}
