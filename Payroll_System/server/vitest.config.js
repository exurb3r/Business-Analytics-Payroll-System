import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    restoreMocks: true,
    // Each integration file boots its own Mongo memory server. Capping the
    // pool keeps bcrypt-heavy auth tests from timing out under full parallelism.
    maxWorkers: 4,
    env: {
      NODE_ENV: 'test',
      PORT: '3501',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/payroll_test',
      ACCESS_TOKEN_SECRET: 'test-access-secret-0123456789abcdef0123456789',
      REFRESH_TOKEN_SECRET: 'test-refresh-secret-0123456789abcdef0123456789',
      ACCESS_TOKEN_TTL: '15m',
      REFRESH_TOKEN_TTL: '7d',
      CORS_ORIGINS: 'http://localhost:5173',
      COOKIE_SECURE: 'false',
      BCRYPT_ROUNDS: '10',
      BANK_ENCRYPTION_KEY:
        '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'test-admin-password',
    },
  },
});
