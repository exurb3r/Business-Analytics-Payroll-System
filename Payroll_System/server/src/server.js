import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';

const server = http.createServer(app);
let shuttingDown = false;

server.on('error', (error) => {
  console.error(`[server] listen failed: ${error.message}`);
  process.exit(1);
});

async function start() {
  await connectDatabase();
  server.listen(env.port, () => {
    console.log(`[server] listening on http://localhost:${env.port}`);
  });
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] ${signal} received, shutting down`);

  const forceExit = setTimeout(() => {
    console.error('[server] forced shutdown');
    process.exit(1);
  }, 10000);
  forceExit.unref();

  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  clearTimeout(forceExit);
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((error) => {
  console.error(`[server] failed to start: ${error.message}`);
  process.exit(1);
});
