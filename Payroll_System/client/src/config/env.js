const rawBaseUrl = import.meta.env.VITE_API_BASE_URL;
const isTest = import.meta.env.MODE === 'test';

if (!rawBaseUrl && import.meta.env.DEV && !isTest) {
  throw new Error('VITE_API_BASE_URL is missing. Copy client/.env.example to client/.env.');
}

export const env = Object.freeze({
  apiBaseUrl: rawBaseUrl || 'http://localhost:3500/api',
});
