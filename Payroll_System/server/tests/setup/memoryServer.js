import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let server = null;

export async function connectTestDb() {
  server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri());
  return server.getUri();
}

export async function disconnectTestDb() {
  await mongoose.disconnect();
  if (server) await server.stop();
  server = null;
}

export async function clearTestDb() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}
