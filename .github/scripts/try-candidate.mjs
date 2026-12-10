// This repository's own try of a release candidate, which /release starts before its notes
// commit: tag a commit of origin/main vX.Y.Z-rc.N, run that tag's check-version against this
// repository, and log the result. It is run by .github/workflows/try-candidate.yml, because
// it pushes a tag and a Claude Code cloud session's git connection refuses one; `record`
// then puts the run's entry, downloaded from the run, into the releasing checkout's log.
// Tested by guards/release.test.js. Not shipped to projects.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const LOG = 'docs/verification-log.md';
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

const sh = (command, args, options = {}) => spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...options });
const firstLine = (r) => `${r.stderr || r.stdout || ''}`.trim().split('\n')[0];

function record(file) {
  try {
    const top = sh('git', ['rev-parse', '--show-toplevel']);
    if (top.status !== 0) throw new Error(`not in a git checkout: ${firstLine(top)}`);
    const logPath = join(top.stdout.trim(), LOG);
    let entryText;
    try {
      entryText = readFileSync(file, 'utf8');
    } catch {
      throw new Error(`could not read ${file}`);
    }
    const { log, tag, passed: ok } = recordEntry(readFileSync(logPath, 'utf8'), entryText);
    writeFileSync(logPath, log);
    console.log(`try-candidate: recorded ${tag}, which ${ok ? 'passed' : 'failed'} on this repository; the entry is in ${LOG}`);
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
    const logPath = join(root, LOG);
    const text = entry({
      date, tag, commit, output, passed: ok, run: options.run,
    });
    // The entry file first: it is what the workflow publishes, so it must not depend on
    // the log being readable.
    if (options.entry) writeFileSync(options.entry, text);
    writeFileSync(logPath, insertEntry(readFileSync(logPath, 'utf8'), text));
    console.log(`try-candidate: ${tag} ${ok ? 'passed' : 'failed'} on this repository; the entry is in ${LOG}`);
    return ok ? 0 : 1;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
