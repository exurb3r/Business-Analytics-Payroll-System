export function adminUserDto(user) {
  return {
    id: String(user._id ?? user.id),
    email: user.email,
    role: user.role,
    isActive: Boolean(user.isActive),
    mustChangePassword: Boolean(user.mustChangePassword),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}

export function currentUserDto(user, employeeId = null) {
  return {
    id: String(user._id ?? user.id),
    email: user.email,
    role: user.role,
    employeeId: employeeId ? String(employeeId) : null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}
