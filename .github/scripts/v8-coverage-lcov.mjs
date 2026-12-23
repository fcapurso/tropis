// This repository's own line and branch coverage of scripts/, counting every process the
// self-check's guards start. Tested by guards/v8-coverage-lcov.test.js. Not shipped to
// projects.
//
// Node writes one raw V8 coverage file per process into the folder NODE_V8_COVERAGE names,
// the Jest workers' and every script a guard starts as a child included. This reads that
// folder and writes LCOV, `lcov.info`, with the libraries Jest's own
// coverage uses (v8-to-istanbul, istanbul-lib-coverage, istanbul-reports), taken from the
// test tools the self-check installs.
//
//   node .github/scripts/v8-coverage-lcov.mjs --raw <dir> --scripts <dir> --out <dir>
//        [--tools <node_modules>]
//
// --raw      the folder NODE_V8_COVERAGE named
// --scripts  the source folder to report on: every .js and .mjs file directly in it is
//            listed, loaded or not, as `scripts/<name>`
// --out      where `lcov.info` is written
// --tools    the folder holding the test tools; default: node_modules in the current folder
//
// A guard runs the shipped scripts from copies, in `scripts/` or `.tropis/scripts/` or
// `.tropis/hooks/` of a temporary project. A raw entry is counted for a source file when
// its path ends `scripts/<name>` or `hooks/<name>` and the module's whole-file range is as
// long as the source: a copy that differs (a planted defect) is skipped, never mapped onto
// source it does not match. Prints what it counted and skipped on stdout, and exits 1
// when it counted nothing, so a run that collected no coverage cannot read as a report.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SOURCE = /\.(?:m?js)$/;
const COPY_DIRS = new Set(['scripts', 'hooks']);

/** The source file a raw entry's URL is a copy of, or null. @param {string} url */
export function sourceOf(url, names) {
  if (!url.startsWith('file://') || url.includes('/node_modules/')) return null;
  const p = fileURLToPath(url);
  const dir = path.basename(path.dirname(p));
  const name = path.basename(p);
  return COPY_DIRS.has(dir) && names.has(name) ? name : null;
}

/**
 * How far a raw entry's offsets sit from `source`'s, or null when it describes another text:
 * its first function is the whole module. Jest strips a `#!` line before it compiles a
 * module, so an entry from a guard's own process is that line's length short.
 */
function shiftOf(entry, source) {
  const whole = entry.functions[0]?.ranges?.[0];
  if (!whole || whole.startOffset !== 0) return null;
  if (whole.endOffset === source.length) return 0;
  const line = source.startsWith('#!') ? source.indexOf('\n') : -1;
  return line > 0 && whole.endOffset === source.length - line ? line : null;
}

/** The entry with every range moved `by` characters on, to the source's own offsets. */
function shifted(entry, by) {
  if (!by) return entry;
  const move = (r) => ({ ...r, startOffset: r.startOffset + by, endOffset: r.endOffset + by });
  const functions = entry.functions.map((f) => ({ ...f, ranges: f.ranges.map(move) }));
  functions[0].ranges[0].startOffset = 0;
  return { ...entry, functions };
}

/**
 * @param {{ raw: string, scripts: string, out: string, tools?: string }} where
 * @returns {Promise<{ files: number, entries: number, skipped: string[], processes: number }>}
 */
export async function writeLcov({ raw, scripts, out, tools = path.join(process.cwd(), 'node_modules') }) {
  const need = createRequire(path.join(path.resolve(tools), 'x.js'));
  const { mergeProcessCovs } = need('@bcoe/v8-coverage');
  const v8toIstanbul = need('v8-to-istanbul');
  const libCoverage = need('istanbul-lib-coverage');
  const libReport = need('istanbul-lib-report');
  const reports = need('istanbul-reports');

  const sources = new Map();
  for (const name of readdirSync(scripts).filter((n) => SOURCE.test(n)).sort()) {
    sources.set(name, readFileSync(path.join(scripts, name), 'utf8'));
  }
  const names = new Set(sources.keys());
  const skipped = [];
  const processes = [];
  let entries = 0;
  for (const f of existsSync(raw) ? readdirSync(raw).filter((n) => n.endsWith('.json')).sort() : []) {
    let result;
    try {
      ({ result } = JSON.parse(readFileSync(path.join(raw, f), 'utf8')));
    } catch {
      skipped.push(`${f}: not readable, a process may have been stopped while writing it`);
      continue;
    }
    const kept = [];
    for (const entry of result) {
      const name = sourceOf(entry.url, names);
      if (!name) continue;
      const by = shiftOf(entry, sources.get(name));
      if (by === null) {
        skipped.push(`${f}: ${name} differs from the source`);
        continue;
      }
      entries += 1;
      kept.push({ ...shifted(entry, by), url: pathToFileURL(path.resolve(scripts, name)).href });
    }
    if (kept.length) processes.push({ result: kept });
  }
  const merged = new Map((mergeProcessCovs(processes)?.result ?? []).map((s) => [s.url, s]));

  const map = libCoverage.createCoverageMap({});
  for (const [name, source] of sources) {
    const abs = path.resolve(scripts, name);
    const converter = v8toIstanbul(abs, 0, { source });
    await converter.load();
    const seen = merged.get(pathToFileURL(abs).href);
    // A file nothing loaded still counts, with every line uncovered.
    converter.applyCoverage(seen ? seen.functions : [{
      functionName: '', isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: source.length, count: 0 }],
    }]);
    const data = converter.toIstanbul()[abs];
    data.path = `scripts/${name}`;
    map.addFileCoverage(data);
  }
  mkdirSync(out, { recursive: true });
  const context = libReport.createContext({ dir: out, coverageMap: map });
  reports.create('lcovonly', { file: 'lcov.info' }).execute(context);
  return { files: sources.size, entries, skipped, processes: processes.length };
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    if (!['raw', 'scripts', 'out', 'tools'].includes(key) || !argv[i + 1]) return null;
    opts[key] = argv[i + 1];
  }
  return opts.raw && opts.scripts && opts.out ? opts : null;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) {
    console.error('v8-coverage-lcov: usage: node .github/scripts/v8-coverage-lcov.mjs --raw <dir> --scripts <dir> --out <dir> [--tools <node_modules>]');
    process.exit(2);
  }
  const r = await writeLcov(opts);
  if (!r.entries) {
    console.error(`v8-coverage-lcov: no coverage of ${opts.scripts} found in ${opts.raw}; nothing was run with NODE_V8_COVERAGE, or no process loaded a script`);
    process.exit(1);
  }
  console.log(`v8-coverage-lcov: ${r.files} files, ${r.entries} entries from ${r.processes} processes, ${r.skipped.length} skipped`);
  for (const s of r.skipped.slice(0, 10)) console.log(`  skipped ${s}`);
}
