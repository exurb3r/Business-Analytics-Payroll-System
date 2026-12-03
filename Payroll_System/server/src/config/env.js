import 'dotenv/config';

const VALID_ENVIRONMENTS = new Set(['development', 'test', 'production']);

function required(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return String(value).trim();
}

function optional(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : String(value).trim();
}

function encryptionKey(value) {
  const isHex = /^[0-9a-fA-F]{64}$/.test(value);
  const key = isHex ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
  if (key.length !== 32) {
    throw new Error('BANK_ENCRYPTION_KEY must decode to exactly 32 bytes (base64 or hex)');
  }
  return key;
}

const nodeEnv = optional('NODE_ENV', 'development');
if (!VALID_ENVIRONMENTS.has(nodeEnv)) {
  throw new Error('NODE_ENV must be development, test, or production');
}

const accessTokenSecret = required('ACCESS_TOKEN_SECRET');
const refreshTokenSecret = required('REFRESH_TOKEN_SECRET');

if (accessTokenSecret.length < 32 || refreshTokenSecret.length < 32) {
  throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be at least 32 characters');
}
if (accessTokenSecret === refreshTokenSecret) {
  throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different');
}

const port = Number(optional('PORT', '3500'));
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

const bcryptRounds = Number(optional('BCRYPT_ROUNDS', '12'));
if (!Number.isInteger(bcryptRounds) || bcryptRounds < 10) {
  throw new Error('BCRYPT_ROUNDS must be an integer >= 10');
}

const corsOrigins = optional('CORS_ORIGINS', '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (corsOrigins.length === 0) {
  throw new Error('CORS_ORIGINS must list at least one allowed origin');
}

const cookieSecure = optional('COOKIE_SECURE', 'false') === 'true';
if (nodeEnv === 'production' && !cookieSecure) {
  throw new Error('COOKIE_SECURE must be true in production');
}

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port,
  mongodbUri: optional('MONGODB_URI', 'mongodb://127.0.0.1:27017/payroll'),
  accessTokenSecret,
  refreshTokenSecret,
  accessTokenTtl: optional('ACCESS_TOKEN_TTL', '15m'),
  refreshTokenTtl: optional('REFRESH_TOKEN_TTL', '7d'),
  corsOrigins: Object.freeze(corsOrigins),
  cookieSecure,
  bcryptRounds,
  bankEncryptionKey: encryptionKey(required('BANK_ENCRYPTION_KEY')),
  adminEmail: optional('ADMIN_EMAIL', ''),
  adminPassword: optional('ADMIN_PASSWORD', ''),
  employeeSeedPassword: optional('EMPLOYEE_SEED_PASSWORD', ''),
});
