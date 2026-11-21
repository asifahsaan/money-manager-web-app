// Throws away the demo database so `npm start` builds it again from scratch (new dates, fresh data).
// Only touches demo-local/data. Stop the demo (Ctrl+C) first.
import { rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = join(dirname(fileURLToPath(import.meta.url)), 'data');
if (!existsSync(data)) {
  console.log('Nothing to reset: there is no demo data yet.');
} else {
  try {
    rmSync(data, { recursive: true, force: true });
    console.log('Demo data removed. Run `npm start` to build it again.');
  } catch (err) {
    console.error(`Could not remove it (${err.code}). Is the demo still running? Press Ctrl+C in its window first.`);
    process.exit(1);
  }
}
