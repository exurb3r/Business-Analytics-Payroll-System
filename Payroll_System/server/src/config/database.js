import mongoose from 'mongoose';
import { env } from './env.js';

let connected = false;

export async function connectDatabase({ uri = env.mongodbUri, retries = 5 } = {}) {
  if (connected) return mongoose.connection;

  mongoose.set('strictQuery', true);

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      connected = true;
      const { host, name } = mongoose.connection;
      console.log(`[db] connected to ${host}/${name}`);
      return mongoose.connection;
    } catch (error) {
      if (attempt === retries) {
        throw new Error(`Database connection failed after ${retries} attempts: ${error.message}`);
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (!connected) return;
  await mongoose.disconnect();
  connected = false;
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}
