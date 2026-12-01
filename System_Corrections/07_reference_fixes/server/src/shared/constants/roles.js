// Shared role constants. Never use raw role strings in modules.
export const ROLES = Object.freeze({
  ADMIN: 'admin',
  USER: 'user',
});

export const ALL_ROLES = Object.values(ROLES);
