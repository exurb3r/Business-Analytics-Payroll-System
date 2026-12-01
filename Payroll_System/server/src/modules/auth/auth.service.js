import { User } from '../users/user.model.js';
import { Employee } from '../employees/employee.model.js';
import { hashPassword, verifyPassword } from './auth.password.js';
import { signAuthTokens, verifyRefresh } from './auth.tokens.js';
import {
  unauthorized,
  unprocessable,
} from '../../shared/errors/AppError.js';

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function authUserDto(user, employeeId = null) {
  return {
    id: String(user._id ?? user.id),
    email: user.email,
    role: user.role,
    employeeId: employeeId ? String(employeeId) : null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

async function employeeIdFor(userId) {
  const employee = await Employee.findOne({ userId }).select('_id').lean();
  return employee?._id ?? null;
}

function invalidCredentials() {
  return unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
}

export async function login({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) throw invalidCredentials();

  const passwordMatches = await verifyPassword(password, user.passwordHash);
  if (!passwordMatches) throw invalidCredentials();

  if (!user.isActive) {
    throw unauthorized('UNAUTHENTICATED', 'Account is inactive');
  }

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

  const employeeId = await employeeIdFor(user._id);
  return {
    user: authUserDto(user, employeeId),
    tokens: signAuthTokens(user),
  };
}

export async function refresh(refreshToken) {
  const payload = verifyRefresh(refreshToken);

  const user = await User.findById(payload.sub).select(
    '_id email role isActive tokenVersion mustChangePassword'
  );

  if (!user || !user.isActive) {
    throw unauthorized('UNAUTHENTICATED', 'Account is inactive or missing');
  }

  if (Number(payload.tokenVersion ?? 0) !== Number(user.tokenVersion ?? 0)) {
    throw unauthorized('TOKEN_REVOKED', 'Session has been revoked');
  }

  // Rotating the version makes the presented refresh token unusable.
  const rotatedUser = await User.findOneAndUpdate(
    { _id: user._id, tokenVersion: user.tokenVersion },
    { $inc: { tokenVersion: 1 } },
    { new: true }
  ).select('_id email role isActive tokenVersion mustChangePassword');

  if (!rotatedUser) {
    throw unauthorized('TOKEN_REVOKED', 'Session has been revoked');
  }

  const employeeId = await employeeIdFor(rotatedUser._id);
  return {
    user: authUserDto(rotatedUser, employeeId),
    tokens: signAuthTokens(rotatedUser),
  };
}

export async function logout(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw unauthorized('UNAUTHENTICATED', 'Account is missing');

  const currentMatches = await verifyPassword(currentPassword, user.passwordHash);
  if (!currentMatches) {
    throw unauthorized('INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const reusesCurrent = await verifyPassword(newPassword, user.passwordHash);
  if (reusesCurrent) {
    throw unprocessable([
      { field: 'newPassword', message: 'Choose a password you have not used before' },
    ]);
  }

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  user.tokenVersion += 1;
  await user.save();

  return authUserDto(user, await employeeIdFor(user._id));
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId).select(
    '_id email role isActive mustChangePassword'
  );
  if (!user || !user.isActive) {
    throw unauthorized('UNAUTHENTICATED', 'Account is inactive or missing');
  }

  return authUserDto(user, await employeeIdFor(user._id));
}
