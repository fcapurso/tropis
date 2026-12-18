// Shared machinery: no part of this file is project-owned.
/**
 * Writes `.tropis/installed.json` for the project this script belongs to.
 *
 * The project root is two levels above this file, which is `.tropis/scripts/`
 * once the script is installed. The version is required. A second argument, when
 * given, is where the framework came from and is stored between `version` and
 * `files`. The file is the record object as JSON: two-space indent, a final
 * newline, paths sorted. Success prints nothing. A valid `replayFrom` (YYYY-MM-DD) in the
 * file it overwrites is written back between them and `files`; an unreadable or absent
 * file is no day.
 *
 * Run: `node .tropis/scripts/record-installed.mjs <version> [source]`
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordOf } from './installed-files.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const version = process.argv[2];
const source = process.argv[3];

if (version === undefined) {
  console.error('usage: record-installed.mjs <version>');
  process.exit(1);
}

const recordPath = resolve(root, '.tropis/installed.json');
let replayFrom = null;
try {
  const day = JSON.parse(readFileSync(recordPath, 'utf8'))?.replayFrom;
  if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) replayFrom = day;
} catch {
  // no earlier record, or not JSON: no day to keep
}

const record = recordOf(root, version, source);
const { files, ...head } = record;
const kept = replayFrom === null ? record : { ...head, replayFrom, files };

writeFileSync(recordPath, `${JSON.stringify(kept, null, 2)}\n`);
