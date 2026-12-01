import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Settings } from '../modules/settings/settings.model.js';
import { DEFAULT_SETTINGS } from '../modules/settings/settings.seed.js';

async function main() {
  await connectDatabase();
  const effectiveFrom = new Date('2026-01-01T00:00:00.000Z');
  let upserts = 0;

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (key === 'versions') continue;
    await Settings.updateOne(
      { key, effectiveFrom },
      {
        $set: { value, effectiveTo: null },
        $setOnInsert: { version: 1 },
      },
      { upsert: true }
    );
    upserts += 1;
  }

  console.log(`Settings seeded: ${upserts}`);
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });
