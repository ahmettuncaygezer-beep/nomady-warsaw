import fs from 'node:fs';
import path from 'node:path';
import { db, DB_PATH } from '../server/db.mjs';

const BACKUP_DIR = path.resolve(path.dirname(DB_PATH), 'backups');
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outFile = path.join(BACKUP_DIR, `nomady-${stamp}.db`);
const escaped = outFile.replace(/'/g, "''");

db.exec(`VACUUM INTO '${escaped}';`);

const files = fs
  .readdirSync(BACKUP_DIR)
  .filter((f) => /^nomady-.*\.db$/i.test(f))
  .sort()
  .reverse();

for (const old of files.slice(7)) {
  try {
    fs.unlinkSync(path.join(BACKUP_DIR, old));
  } catch {
    // ignore cleanup failures
  }
}

console.log(`Database backup created: ${outFile} (retained ${Math.min(files.length, 7)} snapshots)`);
