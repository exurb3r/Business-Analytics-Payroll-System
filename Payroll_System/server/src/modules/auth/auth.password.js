import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';

export function hashPassword(plain) {
  return bcrypt.hash(plain, env.bcryptRounds);
}

export function verifyPassword(plain, passwordHash) {
  return bcrypt.compare(plain, passwordHash);
}
