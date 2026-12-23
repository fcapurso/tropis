// This repository's own try of a release candidate, which /release starts before its notes
// commit: tag a commit of origin/main vX.Y.Z-rc.N, run that tag's check-version against this
// repository, and record the result. It is run by .github/workflows/try-candidate.yml,
// because it pushes a tag and a Claude Code cloud session's git connection refuses one;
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
  'usage: node .github/scripts/try-candidate.mjs <X.Y.Z> [--commit <hash>] [--entry <file>] [--run <url>]',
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

/** Reads `<X.Y.Z> [--commit h] [--entry f] [--run u]`; null when it is not that. */
function parse(argv) {
  const [version, ...rest] = argv;
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) return null;
  const options = { version };
  const names = { '--commit': 'commit', '--entry': 'entry', '--run': 'run' };
  for (let i = 0; i < rest.length; i += 2) {
    const name = names[rest[i]];
    if (!name || rest[i + 1] === undefined || name in options) return null;
    options[name] = rest[i + 1];
  }
  if (options.commit !== undefined && !/^[0-9a-f]{40}$/.test(options.commit)) return null;
  return options;
}

/** @returns {number} the exit status */
export function main(argv) {
  if (argv[0] === 'record') {
    if (argv.length !== 2) {
      console.error(USAGE);
      return 2;
    }
    return record(argv[1]);
  }
  const options = parse(argv);
  if (!options) {
    console.error(USAGE);
    return 2;
  }
  const { version } = options;
  const top = sh('git', ['rev-parse', '--show-toplevel']);
  if (top.status !== 0) {
    console.error(`try-candidate: not in a git checkout: ${firstLine(top)}`);
    return 1;
  }
  const root = top.stdout.trim();
  const git = (...args) => sh('git', ['-C', root, ...args]);
  if (git('status', '--porcelain').stdout.trim() !== '') {
    console.error('try-candidate: the checkout has uncommitted changes; commit or remove them first.');
    return 1;
  }
  const fetched = git('fetch', '-q', 'origin', '--tags');
  if (fetched.status !== 0) {
    console.error(`try-candidate: could not fetch origin: ${firstLine(fetched)}`);
    return 1;
  }
  const head = git('rev-parse', 'origin/main');
  if (head.status !== 0) {
    console.error(`try-candidate: could not read origin/main: ${firstLine(head)}`);
    return 1;
  }
  let commit = head.stdout.trim();
  if (options.commit) {
    if (git('merge-base', '--is-ancestor', options.commit, 'origin/main').status !== 0) {
      console.error(`try-candidate: ${options.commit} is not on origin/main.`);
      return 1;
    }
    commit = options.commit;
  }
  const tag = nextCandidate(git('tag', '--list').stdout.split('\n').filter(Boolean), version);

  // The tag goes up before the try, so it names what was tried even if the try dies.
  const tagged = git('tag', '-a', tag, commit, '-m', `Release candidate ${tag}, tried on this repository`);
  if (tagged.status !== 0) {
    console.error(`try-candidate: could not tag ${tag}: ${firstLine(tagged)}`);
    return 1;
  }
  const pushed = git('push', '-q', 'origin', `refs/tags/${tag}`);
  if (pushed.status !== 0) {
    git('tag', '-d', tag);
    console.error(`try-candidate: could not push ${tag}: ${firstLine(pushed)}`);
    return 1;
  }

  const tmp = mkdtempSync(join(tmpdir(), 'try-candidate-'));
  try {
    const tropis = join(tmp, 'tropis');
    const project = join(tmp, 'project');
    for (const dir of [tropis, project]) {
      const cloned = sh('git', ['clone', '-q', '--no-hardlinks', root, dir]);
      if (cloned.status !== 0) {
        console.error(`try-candidate: could not clone ${root}: ${firstLine(cloned)}`);
        return 1;
      }
    }
    // The clones carry the tag made above, so check-version finds it on the tropis
    // clone's HEAD and takes it as the target.
    for (const args of [
      [tropis, 'checkout', '-q', '--detach', tag],
      [project, 'checkout', '-q', '-B', 'main', commit],
    ]) {
      const done = sh('git', ['-C', ...args]);
      if (done.status !== 0) {
        console.error(`try-candidate: could not prepare the scratch copies: ${firstLine(done)}`);
        return 1;
      }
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
