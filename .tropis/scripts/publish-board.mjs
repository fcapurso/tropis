// Shared machinery: no part of this file is project-owned.
/**
 * Publishes the backlog board to a branch on origin that anyone who can read the
 * repository can open (framework/DECISIONS.md, FW-081). It builds the board from the
 * commit checked out with build-backlog-board.mjs, then pushes one commit to the branch
 * holding exactly four files: the page as `index.html`, a short Markdown landing page as
 * `README.md`, which the host shows on opening the branch, `coverage.md`, every
 * acceptance criterion of building and shipped items with the test levels that cover it,
 * and `history.jsonl`, the branch's earlier history with one line of totals appended. The
 * commit's parent is the branch's previous tip, so every publish adds a line, also for a
 * commit already published.
 *
 *   node .tropis/scripts/publish-board.mjs [--branch <name>] [--coverage <folder>]
 *
 * Run from a checkout of the commit to publish; CI runs it on every push to the default
 * branch (templates/github/tropis-board.yml). `--branch` defaults to tropis/board and may
 * not be the default branch. TROPIS_NOW, an ISO timestamp, replaces the clock (tests).
 *
 * Test coverage (FW-082, scripts/coverage.js): `--coverage` names a folder holding
 * `<level>/lcov.info` for each code level that has a report, which on GitHub
 * coverage-reports.mjs fills from the pipeline's artifacts; a level without one is not
 * measured. Criteria are read from the covers tags in the tree and from the passed
 * entries of docs/verification-log.md. The landing page shows each figure beside the one
 * the branch's history last recorded, when they differ.
 *
 * Git alone: ls-remote, fetch, hash-object, mktree, commit-tree and a push with a lease
 * on the tip it read, as merge-token.mjs does; never gh. The working tree is left as the
 * build leaves it. A push that loses a race to another publish is rebuilt on the new tip,
 * up to five attempts. Where git has no user.name, as on a CI runner, the commit is made
 * as `Tropis board <noreply@tropis.invalid>`.
 *
 * Exits 0 published, printing one line; 1 the board did not build, git failed, or
 * another publish kept moving the branch; 2 the arguments or TROPIS_NOW are wrong.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { bandLetters, bandScores } from './board-bands.js';
import { inFlight, isClosed, nextStep } from './next-work.js';
import {
  CODE_LEVELS, LEVELS, coverageFacts, levelName, manualCovers, readLcov, scanTags,
} from './coverage.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const ATTEMPTS = 5;
const NAME = 'publish-board';
const BOARD_IDENTITY = {
  GIT_AUTHOR_NAME: 'Tropis board',
  GIT_AUTHOR_EMAIL: 'noreply@tropis.invalid',
  GIT_COMMITTER_NAME: 'Tropis board',
  GIT_COMMITTER_EMAIL: 'noreply@tropis.invalid',
};

const firstLine = (text) => String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean);
/**
 * The line of a script's stderr that says what went wrong: Node prints an uncaught
 * error's source location first and its message later, so the first line naming an error
 * wins over the first line.
 */
const errorLine = (text) => String(text ?? '').split('\n').map((l) => l.trim())
  .find((l) => /^([A-Za-z]*Error|Error \[[A-Z_]+\]):/.test(l)) ?? firstLine(text);

class Failure extends Error {
  constructor(message, exit = 1) {
    super(message);
    this.exit = exit;
  }
}

/** Runs git in the project root; throws a Failure naming `what` when it exits non-zero. */
function git(args, { what, input, env = process.env, allow = [] } = {}) {
  const r = spawnSync('git', args, { cwd: root, env, encoding: 'utf8', input });
  if (r.error) throw new Failure(`${NAME}: ${what ?? `git ${args[0]}`} — ${r.error.message}`);
  if (r.status !== 0 && !allow.includes(r.status)) {
    throw new Failure(`${NAME}: ${what ?? `git ${args[0]} failed`} — ${firstLine(r.stderr) ?? `git exited ${r.status}`}`);
  }
  return r;
}

function parseArgs(argv) {
  let branch = 'tropis/board';
  let coverage = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--branch' && i + 1 < argv.length) {
      branch = argv[i += 1];
    } else if (argv[i] === '--coverage' && i + 1 < argv.length) {
      coverage = resolve(argv[i += 1]);
    } else {
      throw new Failure(`${NAME}: unknown argument ${argv[i]}. Usage: publish-board.mjs [--branch <name>] [--coverage <folder>]`, 2);
    }
  }
  if (!/^[A-Za-z0-9._/-]+$/.test(branch) || git(['check-ref-format', `refs/heads/${branch}`], { allow: [1] }).status !== 0) {
    throw new Failure(`${NAME}: --branch must name a branch, not ${JSON.stringify(branch)}`, 2);
  }
  const head = git(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], { allow: [1, 128] });
  const defaultBranch = head.status === 0 ? head.stdout.trim().replace(/^refs\/remotes\/origin\//, '') : null;
  if (['main', 'master', defaultBranch].includes(branch)) {
    throw new Failure(`${NAME}: --branch must not be the default branch`, 2);
  }
  return { branch, coverage };
}

function now() {
  const given = process.env.TROPIS_NOW;
  if (given === undefined || given === '') return new Date();
  const at = new Date(given);
  if (Number.isNaN(at.getTime())) throw new Failure(`${NAME}: TROPIS_NOW is not a timestamp: ${given}`, 2);
  return at;
}

/** Builds the page and returns its HTML. */
function build() {
  const r = spawnSync(process.execPath, [resolve(here, 'build-backlog-board.mjs')], { cwd: root, encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    throw new Failure(`${NAME}: the board did not build — ${errorLine(r.stderr) ?? r.error?.message ?? `exit ${r.status}`}`);
  }
  return readFileSync(resolve(root, 'docs/backlog-board/index.html'), 'utf8');
}

/** The board page's <title>, unescaped. */
function titleOf(html) {
  const raw = html.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() ?? 'Backlog';
  return raw.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
}

/** Each code level's report in `folder`, or null for every level without one. */
function reports(folder) {
  const found = {};
  for (const level of CODE_LEVELS) {
    const path = folder ? resolve(folder, level, 'lcov.info') : null;
    found[level] = path && existsSync(path) ? readLcov(readFileSync(path, 'utf8')) : null;
  }
  return found;
}

/** The facts the landing page and the history line are written from. */
function facts(coverageFolder) {
  const catalog = YAML.parse(readFileSync(resolve(root, 'feature-catalog.yaml'), 'utf8')) ?? [];
  let rows = null;
  try {
    rows = YAML.parse(readFileSync(resolve(root, 'docs/backlog-board/bands.yaml'), 'utf8'));
  } catch (e) {
    if (e?.code !== 'ENOENT') throw e;
  }
  const counts = {};
  for (const e of catalog) counts[e.status] = (counts[e.status] ?? 0) + 1;
  const statuses = Object.fromEntries(Object.keys(counts).sort().map((k) => [k, counts[k]]));
  const logPath = resolve(root, 'docs/verification-log.md');
  const coverage = coverageFacts({
    catalog,
    tags: scanTags(root),
    manual: existsSync(logPath) ? manualCovers(readFileSync(logPath, 'utf8'), catalog) : new Set(),
    reports: reports(coverageFolder),
  });
  return {
    coverage,
    statuses,
    open: catalog.filter((e) => !isClosed(e)).length,
    shipped: statuses.shipped ?? 0,
    flying: inFlight(catalog),
    next: nextStep(catalog, rows ? bandLetters(rows) : null, rows ? bandScores(rows) : null),
  };
}

const timeOf = (at) => `${at.toISOString().slice(0, 10)} ${at.toISOString().slice(11, 16)} UTC`;
const percent = (lines) => `${((lines.hit / lines.found) * 100).toFixed(1)}%`;

/**
 * The figures the branch's history last recorded: per level, the latest earlier line's
 * lines that are not null, and the latest earlier line's criteria. Lines written before
 * coverage was recorded, and lines that do not parse, are passed over.
 */
function earlierCoverage(previous) {
  const lines = {};
  let criteria = null;
  for (const text of previous.split('\n')) {
    let coverage;
    try {
      coverage = JSON.parse(text)?.coverage;
    } catch {
      continue;
    }
    if (!coverage?.levels) continue;
    criteria = coverage.levels;
    for (const level of CODE_LEVELS) {
      if (coverage.levels[level]?.lines) lines[level] = coverage.levels[level].lines;
    }
  }
  return { lines, criteria };
}

function coverageSection(coverage, previous) {
  const was = earlierCoverage(previous);
  const rows = LEVELS.map((level) => {
    const now = coverage.levels[level];
    let lines = '—';
    if (level !== 'by-hand') {
      lines = now.lines ? `${percent(now.lines)} of ${now.lines.found} lines` : 'not measured';
      const before = was.lines[level];
      if (now.lines && before?.found > 0 && percent(before) !== percent(now.lines)) lines += ` (was ${percent(before)})`;
    }
    let criteria = String(now.criteria);
    const before = was.criteria?.[level]?.criteria;
    if (typeof before === 'number' && before !== now.criteria) criteria += ` (was ${before})`;
    return `| ${levelName(level)} | ${lines} | ${criteria} |`;
  });
  const gaps = coverage.gaps === 1 ? '1 is a gap' : `${coverage.gaps} are gaps`;
  return `## Test coverage

| Level | Lines run | Criteria covered |
|---|---|---|
${rows.join('\n')}

${coverage.covered} of ${coverage.criteria} acceptance criteria of shipped and building backlog items are covered at some level; ${gaps}, listed in [coverage.md](coverage.md).`;
}

function coveragePage({ title, commit, at, coverage }) {
  const body = coverage.items.length
    ? coverage.items.map((item) => {
      const criteria = item.criteria.map((c, i) => {
        const levels = c.levels.length ? c.levels.map(levelName).join(', ') : '**gap**';
        return `${i + 1}. ${squashed(c.text)} — ${levels}`;
      });
      return `## ${item.title} (\`${item.id}\`), ${item.status}\n\n${criteria.join('\n')}`;
    }).join('\n\n')
    : 'No shipped or building backlog item has acceptance criteria.';
  return `# ${title} — test coverage by criterion

Built from commit \`${commit.slice(0, 7)}\` at ${timeOf(at)}. A criterion nothing covers is a **gap**.

${body}
`;
}

/** A criterion on one Markdown line. */
const squashed = (text) => String(text).replace(/\s+/g, ' ').trim();

function landingPage({ title, commit, at, f, previous }) {
  const time = timeOf(at);
  const flying = f.flying.length
    ? f.flying.map((e) => `- ${e.title} (\`${e.id}\`)`).join('\n')
    : 'Nothing is being built.';
  const next = f.next ? `${f.next.title} (\`${f.next.id}\`)` : 'Nothing is ready.';
  return `# ${title}

Built from commit \`${commit.slice(0, 7)}\` at ${time}.

${f.open} open, ${f.shipped} shipped.

## In flight

${flying}

## Next

${next}

${coverageSection(f.coverage, previous)}

## The whole board

[index.html](index.html) is the whole board as one page. Download it and open it in
a browser. On GitHub, open it and choose *Download raw file*.
`;
}

/** The branch's tip on origin, fetched, and its history file; tip is '' when absent. */
function readBranch(ref) {
  const listed = git(['ls-remote', '--exit-code', 'origin', ref], { what: 'reading origin', allow: [2] });
  if (listed.status === 2) return { tip: '', previous: '' };
  const tip = listed.stdout.split(/\s+/)[0];
  git(['fetch', '--quiet', '--no-write-fetch-head', 'origin', ref], { what: `fetching ${ref}` });
  const listedFile = git(['ls-tree', '--name-only', tip, 'history.jsonl'], { what: 'reading the board branch' });
  if (listedFile.stdout.trim() === '') return { tip, previous: '' };
  return { tip, previous: git(['show', `${tip}:history.jsonl`], { what: 'reading history.jsonl' }).stdout };
}

const blob = (text) => git(['hash-object', '-w', '--stdin'], { what: 'writing a file', input: text }).stdout.trim();

/** One commit holding the board's files on top of `tip`. */
function boardCommit({ tip, files, commit }) {
  const listing = Object.keys(files).sort()
    .map((name) => `100644 blob ${blob(files[name])}\t${name}\n`).join('');
  const tree = git(['mktree'], { what: 'writing the tree', input: listing }).stdout.trim();
  const named = git(['config', 'user.name'], { allow: [1] }).stdout.trim() !== '';
  const env = named ? process.env : { ...process.env, ...BOARD_IDENTITY };
  const args = ['commit-tree', tree, ...(tip ? ['-p', tip] : []),
    '-m', `board: ${commit.slice(0, 7)}`, '-m', `Built from ${commit}.`];
  return git(args, { what: 'writing the commit', env }).stdout.trim();
}

function main() {
  const { branch, coverage } = parseArgs(process.argv.slice(2));
  const at = now();
  const ref = `refs/heads/${branch}`;
  const html = build();
  const title = titleOf(html);
  const commit = git(['rev-parse', 'HEAD'], { what: 'reading HEAD' }).stdout.trim();
  const f = facts(coverage);
  const { levels, criteria, covered, gaps } = f.coverage;
  const line = JSON.stringify({
    commit,
    builtAt: at.toISOString(),
    open: f.open,
    shipped: f.shipped,
    statuses: f.statuses,
    coverage: { levels, criteria, covered, gaps },
  });
  const byCriterion = coveragePage({ title, commit, at, coverage: f.coverage });

  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const { tip, previous } = readBranch(ref);
    const kept = previous === '' || previous.endsWith('\n') ? previous : `${previous}\n`;
    // Written from the history just read, so a publish rebuilt after a lost race compares
    // with the line the winner appended.
    const readme = landingPage({ title, commit, at, f, previous });
    const sha = boardCommit({
      tip,
      commit,
      files: {
        'index.html': html, 'README.md': readme, 'coverage.md': byCriterion, 'history.jsonl': `${kept}${line}\n`,
      },
    });
    const pushed = spawnSync('git', ['push', '--porcelain', `--force-with-lease=${ref}:${tip}`, 'origin', `${sha}:${ref}`], {
      cwd: root, encoding: 'utf8',
    });
    if (pushed.status === 0) {
      console.log(`Board published to ${branch} from ${commit.slice(0, 7)}.`);
      return 0;
    }
    if (!/stale info|already exists|fetch first/i.test(`${pushed.stdout}${pushed.stderr}`)) {
      throw new Failure(`${NAME}: pushing ${branch} — ${firstLine(pushed.stderr) ?? `git exited ${pushed.status}`}`);
    }
  }
  throw new Failure(`${NAME}: another publish kept moving ${branch}; nothing was published.`);
}

try {
  process.exitCode = main();
} catch (e) {
  if (!(e instanceof Failure)) throw e;
  process.stderr.write(`${e.message}\n`);
  process.exitCode = e.exit;
}
