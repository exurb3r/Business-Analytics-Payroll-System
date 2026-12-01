import { pathToFileURL } from 'node:url';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { User } from '../modules/users/user.model.js';
import { hashPassword } from '../modules/auth/auth.password.js';
import { normalizeEmail } from '../modules/auth/auth.service.js';
import { ROLES } from '../shared/constants/roles.js';

export async function seedAdmin({
  email,
  password,
  force = false,
  UserModel = User,
  hash = hashPassword,
} = {}) {
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required');
  }
  if (String(password).length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  }

  const adminCount = await UserModel.countDocuments({ role: ROLES.ADMIN });
  if (adminCount > 0 && !force) {
    return { created: false, reason: 'ADMIN_EXISTS' };
  }

  try {
    const user = await UserModel.create({
      email: normalizeEmail(email),
      passwordHash: await hash(password),
      role: ROLES.ADMIN,
      mustChangePassword: true,
    });
    return { created: true, user };
  } catch (error) {
    if (error.code === 11000) {
      return { created: false, reason: 'DUPLICATE_EMAIL' };
    }
    throw error;
  }
}

async function main() {
  const force = process.argv.includes('--force');

  if (!env.adminEmail || !env.adminPassword) {
    console.error('[seed-admin] ADMIN_EMAIL and ADMIN_PASSWORD are required');
    process.exitCode = 1;
    return;
  }

  await connectDatabase();
  try {
    const result = await seedAdmin({
      email: env.adminEmail,
      password: env.adminPassword,
      force,
    });

    if (result.created) {
      console.log(`[seed-admin] admin created: ${result.user.email}`);
      return;
    }

    if (result.reason === 'ADMIN_EXISTS') {
      console.error('[seed-admin] refused: an admin already exists; pass --force to add another');
    } else {
      console.error('[seed-admin] refused: that email is already in use');
    }
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

const isDirectRun =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  main().catch((error) => {
    console.error(`[seed-admin] failed: ${error.message}`);
    process.exitCode = 1;
  });
}
