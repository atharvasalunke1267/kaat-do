// npm run snapshot: saves the factory's drills, runs and traces to
// seed/factory.db. Commit that file and a fresh install starts with them, which
// matters on hosts that wipe the disk on every restart.

import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

try {
  process.loadEnvFile();
} catch {
  // No .env file: use the default path.
}
const from = process.env.DB_PATH || 'data/kaat-do.db';
const to = 'seed/factory.db';

if (!existsSync(from)) {
  console.error(`There is no database at ${from} yet. Run the factory first.`);
  process.exit(1);
}
const source = new DatabaseSync(from);
if (source.prepare("SELECT 1 FROM events WHERE data LIKE '%\"model\":\"stand-in\"%' LIMIT 1").get()) {
  console.error(`${from} contains runs made with the stand-in AI. A snapshot must hold real runs only.`);
  process.exit(1);
}
mkdirSync('seed', { recursive: true });
rmSync(to, { force: true });
source.exec(`VACUUM INTO '${to}'`);
source.close();

// Group codes let anyone who knows one see that group's totals. Keep them out of a public file.
const copy = new DatabaseSync(to);
copy.exec('PRAGMA journal_mode = DELETE; UPDATE results SET team = NULL; VACUUM;');
const count = (table) => copy.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
console.log(`Saved ${count('drills')} drills, ${count('runs')} runs and ${count('events')} trace entries to ${to}.`);
copy.close();
