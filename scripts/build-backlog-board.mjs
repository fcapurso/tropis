// Shared machinery: no part of this file is project-owned.
/**
 * Build the backlog board — one local HTML page of every active catalog entry, grouped
 * by the bands in docs/backlog-board/bands.yaml and ranked inside a band by value over
 * effort. An entry that has shipped, been replaced or been dropped is closed: it leaves
 * the bands and is listed in a collapsed section at the bottom of the page. A shelved
 * entry is open and sits in band D, marked shelved, whatever the bands file says.
 *
 * Two inputs, deliberately separate: the catalog (facts) and `arcs()` / `nextStep()`
 * from next-work.js, so the page's top box is the same suggestion `/next` prints; and
 * the bands file (judgment), which a project keeps and an update never replaces.
 *
 * Writes one file, docs/backlog-board/index.html: the board as an interactive page,
 * never committed (framework/DECISIONS.md, FW-129). It carries today's date, the README
 * line, and for every entry, closed ones included, its acceptance criteria with the test
 * levels covering each — a covers tag in the tree, or a passed entry in
 * docs/verification/ for by hand, unless it has gone stale (stale-checks.mjs) — and the coverage figures of building and shipped
 * items, as coverageFacts counts them, new work apart from legacy items (coverageSplit,
 * legacyItems), and links to the testing page. It prints the page's path, then the README line
 * when one is due. `--page-only` and `--file-only`, which once chose between the page
 * and a Markdown board, are accepted and ignored, so a line a project added to a hook of
 * its own keeps working.
 *
 * `--from main` reads feature-catalog.yaml and bands.yaml as origin's main branch holds
 * them, after fetching it; `--from queue` as the paperwork queue, origin's
 * tropis/paperwork, holds them when it has steps waiting (paperworkStatus), and as the
 * main branch otherwise. The page and the printout then name the source and its commit.
 * The covers tags, docs/verification/ and the README line still come from the checkout,
 * and the page is still written into it. Exit 1 for a --from value other than main or
 * queue, or --from with --stamp; exit 2 when origin cannot be fetched or the commit has
 * no backlog. None of those writes anything.
 *
 * Exits 0 even when bands are missing, stale or moved — it prints them, in every mode.
 * A new idea should not turn anything red until somebody has formed an opinion about it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { bandBundles, bandLetters, bandScores, movedBands, stampBands } from './board-bands.js';
import { arcs, bandOf, hasBandRows, nextStep } from './next-work.js';
import { readmeFreshnessAt } from './readme-freshness.js';
import { LEVELS, coverageFacts, coverageSplit, levelName, manualCovers, scanTags, untestedReason } from './coverage.js';
import { legacyItems } from './criteria-history.mjs';
import { verificationText } from './verification.js';
import { staleChecks } from './stale-checks.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const dir = resolve(root, 'docs/backlog-board');
const templatePath = resolve(here, '../templates/backlog-board.html');
const bandsPath = resolve(dir, 'bands.yaml');

// --reevaluate lists every open band; --stamp rewrites each row's `seen` to the
// catalog as it stands, before the page is read, so the same run shows a clear report.
const args = process.argv.slice(2);
const flags = new Set(args);
const reevaluate = flags.has('--reevaluate');

// --from is refused before anything is read or written.
const fromAt = args.indexOf('--from');
const from = fromAt === -1 ? null : (args[fromAt + 1] ?? '');
if (from !== null && !['main', 'queue'].includes(from)) {
  console.error('--from takes main or queue');
  process.exit(1);
}
if (from !== null && flags.has('--stamp')) {
  console.error("--stamp edits this checkout's bands file; run it without --from");
  process.exit(1);
}

// spawnSync keeps 1 MiB of output by default and a backlog grows past it.
const git = (gitArgs) => spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const firstLine = (text) => (text ?? '').split('\n').map((l) => l.trim()).find(Boolean);
const cannotFetch = (why) => {
  console.error(`Could not fetch origin: ${why.replace(/\.$/, '')}. Built nothing.`);
  process.exit(2);
};

/**
 * The commit to read the backlog from, its short hash and the line naming it; null
 * without --from. Fetches origin's main branch; for `queue`, paperworkStatus also
 * fetches the queue and counts the steps the main branch does not yet hold.
 */
async function sourceCommit() {
  if (from === null) return null;
  const fetched = git(['fetch', '--quiet', '--no-write-fetch-head', 'origin', '+refs/heads/main:refs/remotes/origin/main']);
  if (fetched.status !== 0) cannotFetch(firstLine(fetched.stderr) ?? `git fetch exited ${fetched.status}`);
  const at = (ref) => git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).stdout.trim();
  const short = (sha) => git(['rev-parse', '--short', sha]).stdout.trim();
  const main = at('refs/remotes/origin/main');
  if (!main) cannotFetch('origin has no main branch');
  const onMain = (rest) => ({ sha: main, short: short(main), line: `Built from origin's main branch at ${short(main)}${rest}` });
  if (from === 'main') return onMain('.');
  const { paperworkStatus, QUEUE_REF } = await import('./paperwork.mjs');
  const status = paperworkStatus(root);
  if (status.state === 'unknown') cannotFetch(status.line);
  const waiting = status.steps.length;
  const queue = waiting ? at(`refs/remotes/origin/${QUEUE_REF.slice('refs/heads/'.length)}`) : '';
  if (!queue) return onMain(': the paperwork queue is empty.');
  return {
    sha: queue,
    short: short(queue),
    line: `Built from the paperwork queue at ${short(queue)}: the main branch and ${waiting} waiting step${waiting === 1 ? '' : 's'}.`,
  };
}
const source = await sourceCommit();

/** A file as the source commit holds it, or as the checkout does without one; null when absent. */
function readBacklogFile(path) {
  if (!source) return existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), 'utf8') : null;
  if (git(['cat-file', '-e', `${source.sha}:${path}`]).status !== 0) return null;
  const shown = git(['show', `${source.sha}:${path}`]);
  if (shown.status !== 0) cannotFetch(firstLine(shown.stderr) ?? `git show exited ${shown.status}`);
  return shown.stdout;
}

const catalogText = source ? readBacklogFile('feature-catalog.yaml') : readFileSync(resolve(root, 'feature-catalog.yaml'), 'utf8');
if (catalogText === null) {
  console.error(`Origin holds no feature-catalog.yaml at ${source.short}. Built nothing.`);
  process.exit(2);
}
const catalog = YAML.parse(catalogText);
if (flags.has('--stamp') && !existsSync(bandsPath)) {
  console.log('No bands file yet: copy .tropis/templates/backlog-bands.yaml to docs/backlog-board/bands.yaml first.');
  process.exit(0);
}
if (flags.has('--stamp')) {
  writeFileSync(bandsPath, stampBands(readFileSync(bandsPath, 'utf8'), catalog));
  console.log('Stamped every band in bands.yaml with its backlog item as the backlog stands.');
}

const bandsText = readBacklogFile('docs/backlog-board/bands.yaml');
const bands = bandsText === null ? {} : (YAML.parse(bandsText) ?? {});

const label = (ref) => ref.split('/').pop()
  .replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-design$/i, '').replace(/-/g, ' ');
const arcData = arcs(catalog).map((a) => ({
  key: a.ref.split('/').pop().replace(/\.md$/, ''),
  label: label(a.ref),
  spec: a.ref,
  shipped: a.shipped,
  total: a.total,
  counted: a.counted,
  state: a.state,
  order: a.entries.map((e) => ({
    id: e.id, t: e.title, s: e.status, sh: !!e.shelved, sup: !!(e.supersededBy ?? []).length,
  })),
})).sort((x, y) => (y.counted - y.shipped) - (x.counted - x.shipped));
const arcsOf = new Map();
for (const a of arcData) {
  for (const o of a.order) {
    if (!arcsOf.has(o.id)) arcsOf.set(o.id, []);
    arcsOf.get(o.id).push(a.key);
  }
}

// Closed entries are not work: shipped, dropped, or replaced by another entry.
const closedHow = (e) => {
  if (e.status === 'shipped') return { k: 'shipped' };
  if (e.status === 'dropped') return { k: 'dropped' };
  if ((e.supersededBy ?? []).length) return { k: 'replaced', by: e.supersededBy };
  return null;
};
const active = catalog.filter((e) => !closedHow(e));

// Which levels cover each criterion: a covers tag in the tree, or a passed entry in
// docs/verification/ for `by-hand`, the two sources coverageFacts counts. A passed entry
// whose screen has changed since is stale and does not count (stale-checks.mjs); where
// that cannot be told, none is left out.
const staleByHand = staleChecks(root);
const manual = manualCovers(
  verificationText(root),
  catalog,
  new Set(staleByHand.state === 'known' ? staleByHand.checks.map((c) => c.heading) : []),
);
const tags = scanTags(root);
const facts = coverageFacts({ catalog, tags, manual });
const tagged = new Set(tags.map((t) => `${t.level} ${t.id}#${t.n}`));
// New work apart from legacy items, by the rule criteria-history.mjs writes down; read
// from the checkout's history, also with --from.
const legacy = legacyItems(root);
const split = legacy.state === 'known'
  ? coverageSplit(facts, legacy.ids)
  : { unknown: `Legacy cannot be told: ${legacy.why}.` };
const isLegacy = (id) => legacy.state === 'known' && legacy.ids.has(id);
const levelsOf = (id, n) => LEVELS
  .filter((level) => (level === 'by-hand' ? manual.has(`${id}#${n}`) : tagged.has(`${level} ${id}#${n}`)))
  .map(levelName);
// ut, only where the item says why a criterion is not tested: the reason, or null, per
// criterion (FW-136).
const criteria = (e) => {
  const ac = Array.isArray(e.acceptanceCriteria) ? e.acceptanceCriteria : [];
  const ut = ac.map((_, i) => untestedReason(e, i + 1));
  return { ac, cv: ac.map((_, i) => levelsOf(e.id, i + 1)), ...(ut.some((r) => r !== null) ? { ut } : {}) };
};
const bandable = active.filter((e) => !e.shelved);
const entries = catalog.map((e) => {
  const cl = closedHow(e);
  if (cl) return { id: e.id, t: e.title, cl, ...(isLegacy(e.id) ? { lg: true } : {}), ...criteria(e) };
  return {
    id: e.id,
    t: e.title,
    s: e.status,
    ty: e.type,
    l: e.layer,
    cl: null,
    sh: !!e.shelved,
    // Only blockers and predecessors that have not shipped are waited on.
    bb: (e.blockedBy ?? []).filter((id) => catalog.find((x) => x.id === id)?.status !== 'shipped'),
    af: (e.after ?? []).filter((id) => catalog.find((x) => x.id === id)?.status !== 'shipped'),
    ...criteria(e),
    v: e.value,
    refs: e.refs || [],
    arc: arcsOf.get(e.id) || [],
  };
});

const scores = bandScores(bands);
const bundles = bandBundles(bands);
const anno = {};
for (const [id, b] of Object.entries(bands)) {
  anno[id] = {
    b: b.band,
    v: b.verdict ?? '',
    e: b.evidence ?? '',
    sc: scores[id] ?? null,
    vw: b.valueWhy ?? '',
    ew: b.effortWhy ?? '',
    bn: bundles[id] ?? '',
  };
}

const letters = bandLetters(bands);
const step = nextStep(catalog, letters, scores);
const nextUp = step
  ? { id: step.id, t: step.title, b: hasBandRows(letters) ? bandOf(step.id, letters) : null }
  : null;

const activeIds = new Set(bandable.map((e) => e.id));
const unbanded = bandable.filter((e) => !(e.id in bands)).map((e) => e.id);
const stale = Object.keys(bands).filter((id) => !activeIds.has(id));
const notAToD = Object.entries(bands)
  .filter(([id, b]) => activeIds.has(id) && !['A', 'B', 'C', 'D'].includes(b?.band))
  .map(([id, b]) => ({ id, letter: b?.band ?? '(none)' }));
const unscored = Object.keys(bands).filter((id) => activeIds.has(id) && !(id in scores));
const bundleMembers = {};
for (const id of Object.keys(bundles)) if (activeIds.has(id)) (bundleMembers[bundles[id]] ??= []).push(id);
const lonely = Object.entries(bundleMembers).filter(([, ids]) => ids.length === 1);
const moved = reevaluate
  ? Object.entries(bands).filter(([id]) => activeIds.has(id))
    .map(([id, b]) => ({ id, reason: `band ${b.band}, ${bandable.find((e) => e.id === id).status}` }))
  : movedBands(catalog, bands);

const count = (fn) => active.filter(fn).length;
const escapeHtml = (s) => s
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');
// The project's display name, from its own settings; the folder's name when the file
// is absent, unreadable, or names nothing.
function projectName() {
  try {
    const { name } = JSON.parse(readFileSync(resolve(root, '.tropis/project.json'), 'utf8'));
    if (typeof name === 'string' && name.trim() !== '') return name.trim();
  } catch {
    // fall through
  }
  return basename(root);
}

mkdirSync(dir, { recursive: true });
{
  const today = new Date();
  const freshness = readmeFreshnessAt(
    root,
    catalog,
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
  );
  const html = readFileSync(templatePath, 'utf8')
    .replaceAll('__TITLE__', escapeHtml(`${projectName()} backlog`))
    // A function, so a `$` in backlog text is not read as a replacement pattern.
    .replace('__ENTRIES__', () => JSON.stringify(entries))
    .replace('__ANNO__', JSON.stringify(anno))
    .replace('__ARCS__', JSON.stringify(arcData))
    .replace('__NEXT__', JSON.stringify(nextUp))
    .replace('__COVERAGE__', JSON.stringify({ covered: facts.covered, criteria: facts.criteria, gaps: facts.gaps }))
    .replace('__SPLIT__', JSON.stringify(split))
    .replace('__OPEN__', String(active.length))
    .replace('__SHIPPED__', String(catalog.filter((e) => e.status === 'shipped').length))
    .replace('__PRODUCT__', String(count((e) => e.layer === 'product')))
    .replace('__FRAMEWORK__', String(count((e) => e.layer === 'framework')))
    .replace('__ASOF__', new Date().toISOString().slice(0, 10))
    .replace('__SOURCE__', () => (source ? escapeHtml(source.line) : ''))
    // A function, so a `$` in the line is not read as a replacement pattern.
    .replace('__README__', () => (freshness ? escapeHtml(freshness) : ''));
  const out = resolve(dir, 'index.html');
  writeFileSync(out, html);
  console.log(out);
  if (freshness) console.log(freshness);
  if (source) console.log(source.line);
  console.log('Open it in a browser.');
}
if (unbanded.length) {
  console.log(`\n${unbanded.length} active backlog item${unbanded.length === 1 ? ' has' : 's have'} no band — the board shows them as D until bands.yaml says otherwise:`);
  for (const id of unbanded) console.log(`  - ${id}`);
}
if (stale.length) {
  console.log(`\n${stale.length} band${stale.length === 1 ? '' : 's'} in bands.yaml for backlog items that have shipped, been dropped, been replaced, been shelved or gone — delete them:`);
  for (const id of stale) console.log(`  - ${id}`);
}
if (moved.length) {
  console.log(reevaluate
    ? `\n${moved.length} band${moved.length === 1 ? '' : 's'} to re-evaluate (--reevaluate lists every band whose backlog item is open). Rewrite or confirm each verdict, then run with --stamp:`
    : `\n${moved.length} band${moved.length === 1 ? '' : 's'} whose backlog item has moved since it was judged — re-evaluate, then run with --stamp:`);
  for (const m of moved) console.log(`  - ${m.id} — ${m.reason}`);
}
if (notAToD.length) {
  console.log(`\n${notAToD.length} band${notAToD.length === 1 ? '' : 's'} not A to D — re-band them:`);
  for (const r of notAToD) console.log(`  - ${r.id} — ${r.letter}`);
}
if (unscored.length) {
  console.log(`\n${unscored.length} band${unscored.length === 1 ? '' : 's'} with no value or effort points (1 to 5) — score them:`);
  for (const id of unscored) console.log(`  - ${id}`);
}
for (const [name, ids] of lonely) {
  console.log(`\nbundle ${name} has one backlog item — remove the field:`);
  console.log(`  - ${ids[0]}`);
}
