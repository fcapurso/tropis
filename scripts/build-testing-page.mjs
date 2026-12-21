// Shared machinery: no part of this file is project-owned.
/**
 * Build the testing page — one local HTML page of everything about testing, apart from
 * the backlog board (framework/DECISIONS.md, FW-135):
 *
 *   npm --prefix .tropis run testing [-- --offline]
 *
 * It shows each acceptance criterion of building and shipped items with the levels
 * covering it, new work apart from legacy items (criteria-history.mjs), covered criteria
 * over time from git history, each code stage's coverage per file from the newest report
 * for the code on the main branch (coverage-reports.mjs; `--offline` asks GitHub
 * nothing), the project's coverage file, its test strategy's levels and the latest checks
 * by hand, each stale one marked with the files that changed (stale-checks.mjs).
 *
 * Writes docs/testing/index.html, which .gitignore keeps out of commits with the
 * downloaded reports beside it, prints its path and "Open it in a browser.", as the
 * backlog board's build does, and exits 0 whatever it could not read: the page says so.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { LEVELS, coverageFacts, coverageSplit, levelName, manualCovers, scanTags } from './coverage.js';
import { coverageTrend, legacyItems } from './criteria-history.mjs';
import { newestReports } from './coverage-reports.mjs';
import { COVERAGE_FILE, projectCoverage } from './test-coverage.mjs';
import { LEGACY_LOG, VERIFICATION_DIR, splitLog, verificationText } from './verification.js';
import { staleChecks } from './stale-checks.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const templatePath = resolve(here, '../templates/testing-page.html');
const STRATEGY = 'docs/playbooks/test-strategy.md';
const CHECKS_SHOWN = 15;

const offline = process.argv.slice(2).includes('--offline');
const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
const read = (path) => (existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), 'utf8') : null);

// The project's display name, from its own settings; the folder's name otherwise.
function projectName() {
  try {
    const { name } = JSON.parse(readFileSync(resolve(root, '.tropis/project.json'), 'utf8'));
    if (typeof name === 'string' && name.trim() !== '') return name.trim();
  } catch {
    // fall through
  }
  return basename(root);
}

const catalog = (() => {
  try {
    const parsed = YAML.parse(read('feature-catalog.yaml') ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
})();

const tags = scanTags(root);
// A passed check whose screen has changed since is stale and does not count; where that
// cannot be told, none is left out (stale-checks.mjs).
const stale = staleChecks(root);
const staleOnes = stale.state === 'known' ? stale.checks : [];
const manual = manualCovers(verificationText(root), catalog, new Set(staleOnes.map((c) => c.heading)));
const facts = coverageFacts({ catalog, tags, manual });
const legacy = legacyItems(root);
const split = legacy.state === 'known' ? coverageSplit(facts, legacy.ids) : null;

const where = new Map();
for (const t of tags) {
  const key = `${t.id}#${t.n}`;
  if (!where.has(key)) where.set(key, []);
  where.get(key).push(`${t.file}:${t.line} (${t.level})`);
}
const items = facts.items.map((item) => ({
  id: item.id,
  t: item.title,
  s: item.status,
  lg: legacy.state === 'known' && legacy.ids.has(item.id),
  c: item.criteria.map((c, i) => ({
    text: c.text,
    lv: c.levels.map(levelName),
    ...(c.untested === undefined ? {} : { ut: c.untested }),
    at: [
      ...(where.get(`${item.id}#${i + 1}`) ?? []),
      ...(c.levels.includes('by-hand') ? ['a passed check in docs/verification/'] : []),
    ],
  })),
}));

/** The project's coverage file, by kind, each entry with its mark; null when absent. */
function coverageFile() {
  const text = read(COVERAGE_FILE);
  if (text === null) return null;
  let parsed;
  try {
    parsed = YAML.parse(text) ?? {};
  } catch (e) {
    return { error: `${COVERAGE_FILE} does not parse: ${String(e.message).split('\n')[0]}` };
  }
  const MARKS = ['automated', 'manual', 'planned', 'none'];
  const marked = (entry) => {
    const mark = MARKS.find((m) => entry && entry[m] !== undefined) ?? '';
    return { mark, says: mark ? String(entry[mark]) : '' };
  };
  const list = (v) => (Array.isArray(v) ? v.filter((e) => e && typeof e === 'object') : []);
  const kinds = {
    endpoints: list(parsed.endpoints).map((e) => ({ id: String(e.id ?? ''), ...marked(e) })),
    screens: list(parsed.screens).flatMap((s) => list(s.journeys)
      .map((j) => ({ id: `${s.id ?? ''} — ${j.journey ?? ''}`, ...marked(j) }))),
    paths: list(parsed.paths).map((e) => ({ id: String(e.path ?? ''), ...marked(e) })),
  };
  const { findings, skipped } = projectCoverage(root);
  return { kinds, findings, skipped };
}

/** The `## Test levels` table of the test strategy page, or why there is none. */
function strategy() {
  const text = read(STRATEGY);
  if (text === null) return { why: `Not set up yet: ${STRATEGY} does not exist.` };
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === '## Test levels');
  const table = [];
  if (start !== -1) {
    for (const line of lines.slice(start + 1)) {
      if (line.startsWith('## ')) break;
      if (line.trim().startsWith('|')) table.push(line.trim());
      else if (table.length) break;
    }
  }
  const cells = (row) => row.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const rows = table.filter((row) => !/^\|[\s:|-]+\|$/.test(row)).map(cells);
  if (rows.length < 2) return { why: `Not set up yet: ${STRATEGY} has no Test levels table.` };
  return { header: rows[0], rows: rows.slice(1) };
}

/** Every entry with the file it is in: the old log's first, then docs/verification/'s by name descending. */
function entriesByFile() {
  const files = [];
  if (read(LEGACY_LOG) !== null) files.push(LEGACY_LOG);
  const dir = resolve(root, VERIFICATION_DIR);
  if (existsSync(dir)) {
    const names = readdirSync(dir).filter((n) => n.endsWith('.md') && n !== 'README.md').sort().reverse();
    files.push(...names.map((n) => `${VERIFICATION_DIR}/${n}`));
  }
  return files.flatMap((file) => splitLog(read(file)).map((entry) => ({ file, ...entry })));
}

/**
 * The newest checks by hand, newest first by the heading's date; a stale one carries
 * `stale: { since, changed }`, matched by file and heading.
 */
function checks() {
  return entriesByFile()
    .map((entry) => {
      const title = entry.heading.replace(/^###\s*/, '');
      const dated = /^(\d{4}-\d{2}-\d{2})\s*(?:—\s*)?(.*)$/.exec(title);
      const results = entry.text.split('\n').filter((l) => l.startsWith('- **Result:**'));
      const last = results[results.length - 1];
      const gone = staleOnes.find((c) => c.file === entry.file && c.heading === entry.heading);
      return {
        date: dated ? dated[1] : '',
        subject: dated ? dated[2] : title,
        result: last ? last.slice('- **Result:**'.length).trim() : 'no result yet',
        ...(gone ? { stale: { since: gone.since, changed: gone.changed } } : {}),
      };
    })
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))
    .slice(0, CHECKS_SHOWN);
}

const head = git(['rev-parse', '--short', 'HEAD']).stdout.trim();
const branch = git(['branch', '--show-current']).stdout.trim();
const today = new Date().toISOString().slice(0, 10);
const reports = newestReports(root, { offline }).map((r) => (r.state === 'measured'
  ? { ...r, rows: r.rows.map(({ path, LF, LH, BRF, BRH }) => ({ path, LF, LH, BRF, BRH })) }
  : r));

const data = {
  project: projectName(),
  built: head ? `Built from ${branch || 'a detached HEAD'} at ${head}, ${today}.` : `Built ${today}, outside git.`,
  legacy: legacy.state === 'known'
    ? { state: 'known', since: legacy.since }
    : { state: 'unknown', why: `Legacy cannot be told: ${legacy.why}.` },
  facts: { criteria: facts.criteria, covered: facts.covered, gaps: facts.gaps, levels: Object.fromEntries(LEVELS.map((l) => [levelName(l), facts.levels[l].criteria])) },
  split,
  items,
  trend: coverageTrend(root, legacy),
  reports,
  coverageFile: coverageFile(),
  coverageFileName: COVERAGE_FILE,
  strategy: strategy(),
  checks: checks(),
  staleUnknown: stale.state === 'unknown' ? `Cannot tell which checks are stale: ${stale.why}.` : null,
};

const escapeHtml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Inside a <script>, `</` would end it early: written as `<\/`, which JSON reads the same.
const json = JSON.stringify(data).replaceAll('</', '<\\/');
const html = readFileSync(templatePath, 'utf8')
  .replaceAll('__TITLE__', escapeHtml(`${data.project} testing`))
  // A function, so a `$` in the data is not read as a replacement pattern.
  .replace('__DATA__', () => json);
const out = resolve(root, 'docs/testing/index.html');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(out);
console.log('Open it in a browser.');
