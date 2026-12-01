import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { User } from '../modules/users/user.model.js';
import { ROLES } from '../shared/constants/roles.js';

async function main() {
  if (!env.adminEmail || !env.adminPassword) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required to seed an admin');
  }

  await connectDatabase();

  const email = env.adminEmail.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    console.log('Admin already exists; refusing to overwrite.');
    return;
  }

  const passwordHash = await bcrypt.hash(env.adminPassword, env.bcryptRounds);
  await User.create({
    email,
    passwordHash,
    role: ROLES.ADMIN,
    isActive: true,
    mustChangePassword: true,
  });

  console.log('Admin created. Change the password on first login.');
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });
