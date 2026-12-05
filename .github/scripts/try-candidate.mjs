// This repository's own try of a release candidate, which /release runs before its notes
// commit: tag origin/main's commit vX.Y.Z-rc.N, run that tag's check-version against this
// repository, and log the result. Tested by guards/release.test.js. Not shipped to projects.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const LOG = 'docs/verification-log.md';
const ENTRIES = '## Entries';
const USAGE = 'usage: node .github/scripts/try-candidate.mjs <X.Y.Z>';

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
  date, tag, commit, output, passed: ok,
}) {
  const report = String(output ?? '').trim();
  const first = report.split('\n')[0];
  const result = ok ? 'pass' : `fail — ${first || 'the check printed nothing'}`;
  return [
    `### ${date} — Release candidate ${tag} taken by this repository (Setup)`,
    '',
    `- **Change:** \`${tag}\` at \`${commit.slice(0, 7)}\`, tried with \`scripts/check-version.mjs\` from the tag against this repository at the same commit, by \`.github/scripts/try-candidate.mjs\``,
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

const sh = (command, args, options = {}) => spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...options });
const firstLine = (r) => `${r.stderr || r.stdout || ''}`.trim().split('\n')[0];

/** @returns {number} the exit status */
export function main(argv) {
  const [version] = argv;
  if (argv.length !== 1 || !/^\d+\.\d+\.\d+$/.test(version)) {
    console.error(USAGE);
    return 2;
  }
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
  const commit = head.stdout.trim();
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
    // A local lightweight tag on HEAD: check-version takes the tag it sits on as the target.
    for (const args of [
      [tropis, 'checkout', '-q', '--detach', commit],
      [tropis, 'tag', tag, commit],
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
    writeFileSync(logPath, insertEntry(readFileSync(logPath, 'utf8'), entry({
      date, tag, commit, output, passed: ok,
    })));
    console.log(`try-candidate: ${tag} ${ok ? 'passed' : 'failed'} on this repository; the entry is in ${LOG}`);
    return ok ? 0 : 1;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
