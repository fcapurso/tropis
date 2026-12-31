// This repository's own try of a release candidate, which /release starts before its notes
// commit: `tag` tags a commit of origin/main vX.Y.Z-rc.N, and `try` runs that tag's
// check-version against this repository and writes the result. Both are run by
// .github/workflows/try-candidate.yml, because a Claude Code cloud session's git connection
// refuses a tag push. They are two commands so that the try, which runs the candidate's
// code, runs in a job whose token cannot push; `tag` runs nothing of the commit it tags.
// `record` then puts the run's entry, downloaded from the run, into the releasing checkout.
// Where docs/verification/ exists the entry is a file of its own there,
// `<date>-release-candidate-<tag>.md`; otherwise it goes first under the old log's
// `## Entries`. It does not import scripts/verification.js: its test copies it alone.
// Tested by guards/release.test.js. Not shipped to projects.
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOG = 'docs/verification-log.md';
const FOLDER = 'docs/verification';
const ENTRIES = '## Entries';
const USAGE = [
  'usage: node .github/scripts/try-candidate.mjs tag <X.Y.Z> [--commit <hash>]',
  '       node .github/scripts/try-candidate.mjs try <vX.Y.Z-rc.N> [--entry <file>] [--run <url>]',
  '       node .github/scripts/try-candidate.mjs record <entry file>',
].join('\n');

/**
 * The next candidate tag for `version`: one past the highest `v<version>-rc.<N>` in `tags`.
 * @param {string[]} tags tag names
 * @param {string} version X.Y.Z, without the v
 * @returns {string}
 */
export function nextCandidate(tags, version) {
  const pattern = new RegExp(`^v${version.replaceAll('.', '\\.')}-rc\\.(\\d+)$`);
  let highest = 0;
  for (const tag of tags) {
    const m = pattern.exec(tag);
    if (m) highest = Math.max(highest, Number(m[1]));
  }
  return `v${version}-rc.${highest + 1}`;
}

/** Whether check-version's run said the release is safe to take. */
export function passed(output, status) {
  const first = String(output ?? '').split('\n')[0];
  return status === 0 && (first.endsWith('is safe.') || first.endsWith('is safe with these steps.'));
}

/** The verification-log entry for one try. */
export function entry({
  date, tag, commit, output, passed: ok, run,
}) {
  const report = String(output ?? '').trim();
  const first = report.split('\n')[0];
  const result = ok ? 'pass' : `fail — ${first || 'the check printed nothing'}`;
  return [
    `### ${date} — Release candidate ${tag} taken by this repository (Setup)`,
    '',
    `- **Change:** \`${tag}\` at \`${commit.slice(0, 7)}\`, tried with \`scripts/check-version.mjs\` from the tag against this repository at the same commit, by \`.github/scripts/try-candidate.mjs\`${run ? `, in ${run}` : ''}`,
    `- **Result:** ${result}`,
    '- **Notes:** the check\'s report, as printed:',
    '',
    '```text',
    report,
    '```',
    '',
    '- **Closes:** none',
    '',
  ].join('\n');
}

/** `logText` with `entryText` first under its `## Entries` heading. */
export function insertEntry(logText, entryText) {
  const lines = logText.split('\n');
  const at = lines.indexOf(ENTRIES);
  if (at === -1) throw new Error('the log has no "## Entries" heading');
  const before = lines.slice(0, at + 1).join('\n');
  const rest = lines.slice(at + 1).join('\n').replace(/^\n+/, '');
  const added = `${before}\n\n${entryText.replace(/\n+$/, '')}\n`;
  return rest === '' ? added : `${added}\n${rest}`;
}

/**
 * `logText` with the entry in `entryText` inserted, and what the entry says.
 * @returns {{log: string, tag: string, passed: boolean}}
 * @throws {Error} when `entryText` has no candidate heading or no result line
 */
export function recordEntry(logText, entryText) {
  const heading = /^### .* Release candidate (v\d+\.\d+\.\d+-rc\.\d+) /m.exec(entryText);
  const result = /^- \*\*Result:\*\* (\S+)/m.exec(entryText);
  if (!heading || !result) throw new Error('the file is not a release candidate entry');
  return { log: insertEntry(logText, entryText), tag: heading[1], passed: result[1] === 'pass' };
}

/** The file of docs/verification/ an entry for `tag` on `date` goes to. */
export const entryPath = (date, tag) => `${FOLDER}/${date}-release-candidate-${tag.toLowerCase().replace(/[^a-z0-9]/g, '-')}.md`;

/**
 * Writes `entryText` into the checkout at `root`: as its own file when docs/verification/
 * exists, first in the log otherwise.
 * @returns {string} the path written, relative to `root`
 */
function store(root, date, tag, entryText) {
  if (existsSync(join(root, FOLDER))) {
    const rel = entryPath(date, tag);
    writeFileSync(join(root, rel), entryText);
    return rel;
  }
  const logPath = join(root, LOG);
  writeFileSync(logPath, insertEntry(readFileSync(logPath, 'utf8'), entryText));
  return LOG;
}

const sh = (command, args, options = {}) => spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...options });
const firstLine = (r) => `${r.stderr || r.stdout || ''}`.trim().split('\n')[0];

function record(file) {
  try {
    const top = sh('git', ['rev-parse', '--show-toplevel']);
    if (top.status !== 0) throw new Error(`not in a git checkout: ${firstLine(top)}`);
    const root = top.stdout.trim();
    let entryText;
    try {
      entryText = readFileSync(file, 'utf8');
    } catch {
      throw new Error(`could not read ${file}`);
    }
    const { tag, passed: ok } = recordEntry(`${ENTRIES}\n`, entryText);
    const date = /^### (\d{4}-\d{2}-\d{2}) /m.exec(entryText)?.[1] ?? 'undated';
    const written = store(root, date, tag, entryText);
    console.log(`try-candidate: recorded ${tag}, which ${ok ? 'passed' : 'failed'} on this repository; the entry is in ${written}`);
    return ok ? 0 : 1;
  } catch (error) {
    console.error(`try-candidate: ${error.message}`);
    return 2;
  }
}

/** Reads `--<name> <value>` pairs, each name of `names` at most once; null when it is not that. */
function parse(argv, names) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = names.find((n) => argv[i] === `--${n}`);
    if (!name || argv[i + 1] === undefined || name in options) return null;
    options[name] = argv[i + 1];
  }
  return options;
}

/** The clean checkout this runs in, with origin's main and tags fetched. */
function openCheckout() {
  const top = sh('git', ['rev-parse', '--show-toplevel']);
  if (top.status !== 0) throw new Error(`not in a git checkout: ${firstLine(top)}`);
  const root = top.stdout.trim();
  const git = (...args) => sh('git', ['-C', root, ...args]);
  if (git('status', '--porcelain').stdout.trim() !== '') {
    throw new Error('the checkout has uncommitted changes; commit or remove them first.');
  }
  const fetched = git('fetch', '-q', 'origin', '--tags');
  if (fetched.status !== 0) throw new Error(`could not fetch origin: ${firstLine(fetched)}`);
  return { root, git };
}

/** Tags `commit`, or origin/main, as the next candidate for `version`, and pushes the tag. */
function tagCandidate(version, { commit: given }) {
  const { git } = openCheckout();
  const head = git('rev-parse', 'origin/main');
  if (head.status !== 0) throw new Error(`could not read origin/main: ${firstLine(head)}`);
  if (given && git('merge-base', '--is-ancestor', given, 'origin/main').status !== 0) {
    throw new Error(`${given} is not on origin/main.`);
  }
  const commit = given ?? head.stdout.trim();
  const tag = nextCandidate(git('tag', '--list').stdout.split('\n').filter(Boolean), version);
  const tagged = git('tag', '-a', tag, commit, '-m', `Release candidate ${tag}, tried on this repository`);
  if (tagged.status !== 0) throw new Error(`could not tag ${tag}: ${firstLine(tagged)}`);
  const pushed = git('push', '-q', 'origin', `refs/tags/${tag}`);
  if (pushed.status !== 0) {
    git('tag', '-d', tag);
    throw new Error(`could not push ${tag}: ${firstLine(pushed)}`);
  }
  // The tag alone: the workflow hands what this prints to the job that tries it.
  console.log(tag);
  return 0;
}

/** Runs the check-version of `tag` on a clone of this repository at the same commit. */
function tryCandidate(tag, options) {
  const { root, git } = openCheckout();
  const at = git('rev-parse', '-q', '--verify', `refs/tags/${tag}^{commit}`);
  if (at.status !== 0) throw new Error(`origin has no tag ${tag}.`);
  const commit = at.stdout.trim();
  const tmp = mkdtempSync(join(tmpdir(), 'try-candidate-'));
  try {
    const tropis = join(tmp, 'tropis');
    const project = join(tmp, 'project');
    for (const dir of [tropis, project]) {
      const cloned = sh('git', ['clone', '-q', '--no-hardlinks', root, dir]);
      if (cloned.status !== 0) throw new Error(`could not clone ${root}: ${firstLine(cloned)}`);
    }
    // The clones carry the tag, so check-version finds it on the tropis clone's HEAD and
    // takes it as the target.
    for (const args of [
      [tropis, 'checkout', '-q', '--detach', tag],
      [project, 'checkout', '-q', '-B', 'main', commit],
    ]) {
      const done = sh('git', ['-C', ...args]);
      if (done.status !== 0) throw new Error(`could not prepare the scratch copies: ${firstLine(done)}`);
    }

    const checked = sh('node', [join(tropis, 'scripts/check-version.mjs'), project], { cwd: tmp });
    const output = `${checked.stdout ?? ''}${checked.stderr ?? ''}`;
    process.stdout.write(output.endsWith('\n') || output === '' ? output : `${output}\n`);
    const ok = passed(output, checked.status);
    const date = new Date().toISOString().slice(0, 10);
    const text = entry({
      date, tag, commit, output, passed: ok, run: options.run,
    });
    // The entry file first: it is what the workflow publishes, so it must not depend on
    // the log being readable.
    if (options.entry) writeFileSync(options.entry, text);
    const written = store(root, date, tag, text);
    console.log(`try-candidate: ${tag} ${ok ? 'passed' : 'failed'} on this repository; the entry is in ${written}`);
    return ok ? 0 : 1;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** @returns {number} the exit status */
export function main(argv) {
  const [command, subject = '', ...rest] = argv;
  if (command === 'record' && argv.length === 2) return record(subject);
  let run = null;
  if (command === 'tag' && /^\d+\.\d+\.\d+$/.test(subject)) {
    const options = parse(rest, ['commit']);
    if (options && /^[0-9a-f]{40}$/.test(options.commit ?? '0'.repeat(40))) run = () => tagCandidate(subject, options);
  } else if (command === 'try' && /^v\d+\.\d+\.\d+-rc\.\d+$/.test(subject)) {
    const options = parse(rest, ['entry', 'run']);
    if (options) run = () => tryCandidate(subject, options);
  }
  if (!run) {
    console.error(USAGE);
    return 2;
  }
  try {
    return run();
  } catch (error) {
    console.error(`try-candidate: ${error.message}`);
    return 1;
  }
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
  process.exitCode = main(process.argv.slice(2));
}
