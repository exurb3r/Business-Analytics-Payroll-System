import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  SAMPLE_DATA_WARNING,
  seedSettings,
} from '../modules/settings/settings.seed.js';

async function main() {
  const force = process.argv.includes('--force');

  await connectDatabase();
  try {
    const result = await seedSettings({ force });
    console.log(
      `[seed-settings] created ${result.created}, updated ${result.updated}, skipped ${result.skipped}`
    );
    console.warn(`[seed-settings] WARNING: ${SAMPLE_DATA_WARNING}`);
  } finally {
    await disconnectDatabase();
  }
}

const isDirectRun =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  main().catch((error) => {
    console.error(`[seed-settings] failed: ${error.message}`);
    process.exitCode = 1;
  });
}
