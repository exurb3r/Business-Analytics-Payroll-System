import { MongoMemoryReplSet } from 'mongodb-memory-server';

let replSet = null;

export async function startTestMongo() {
  if (replSet) return replSet.getUri();
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  return replSet.getUri();
}

export async function stopTestMongo() {
  if (!replSet) return;
  await replSet.stop();
  replSet = null;
}
