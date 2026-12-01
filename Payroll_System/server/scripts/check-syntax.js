import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(process.cwd(), 'src');

function collect(dir) {
  let files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files = files.concat(collect(full));
    } else if (entry.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

let files;
try {
  files = collect(root);
} catch {
  console.log('[check] no src directory yet');
  process.exit(0);
}

let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    failed += 1;
    console.error(`[check] ${relative(process.cwd(), file)}`);
    console.error(error.stderr?.toString() || error.message);
  }
}

if (failed > 0) {
  console.error(`[check] ${failed} file(s) failed`);
  process.exit(1);
}

console.log(`[check] ${files.length} file(s) passed`);
