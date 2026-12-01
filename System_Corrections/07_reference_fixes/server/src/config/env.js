import 'dotenv/config';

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

const accessTokenSecret = required('ACCESS_TOKEN_SECRET');
const refreshTokenSecret = required('REFRESH_TOKEN_SECRET');

if (accessTokenSecret.length < 32 || refreshTokenSecret.length < 32) {
  throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be at least 32 characters');
}
if (accessTokenSecret === refreshTokenSecret) {
  throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different');
}

const nodeEnv = optional('NODE_ENV', 'development');
const corsOrigins = optional('CORS_ORIGINS', 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(optional('PORT', '3500')),
  mongodbUri: optional('MONGODB_URI', 'mongodb://127.0.0.1:27017/payroll'),
  accessTokenSecret,
  refreshTokenSecret,
  accessTokenTtl: optional('ACCESS_TOKEN_TTL', '15m'),
  refreshTokenTtl: optional('REFRESH_TOKEN_TTL', '7d'),
  corsOrigins,
  cookieSecure: optional('COOKIE_SECURE', 'false') === 'true',
  bcryptRounds: Number(optional('BCRYPT_ROUNDS', '12')),
  bankEncryptionKey: optional('BANK_ENCRYPTION_KEY', ''),
  adminEmail: optional('ADMIN_EMAIL', ''),
  adminPassword: optional('ADMIN_PASSWORD', ''),
});

if (!Number.isInteger(env.port) || env.port <= 0) {
  throw new Error('PORT must be a positive integer');
}
if (!Number.isInteger(env.bcryptRounds) || env.bcryptRounds < 10) {
  throw new Error('BCRYPT_ROUNDS must be an integer >= 10');
}
