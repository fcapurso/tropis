// Level: integration
/**
 * A release is the last candidate staging was checked on: the staging run tags and pushes
 * `vX.Y.Z-rc.N`, the promote check refuses a commit or a candidate nobody passed, the
 * release tag's annotation says how staging was checked, and the backlog report names a
 * version that waits. Each case runs the scripts on a real repository with a bare origin.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  candidateAt, checksOf, compareVersions, lastCandidate, newestVersion, notesFile, promoteCheck, releaseLine,
} from '../scripts/release-candidate.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pipeline = join(source, 'scripts/pipeline.mjs');
const temps = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const ident = {
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com',
};
function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...ident } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}\n${r.stderr}`);
  return r.stdout.trim();
}
function write(root, rel, text) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}
function commit(root, message) {
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', message, '--allow-empty');
  return git(root, 'rev-parse', 'HEAD');
}
const run = (root, ...args) => spawnSync(process.execPath, [pipeline, ...args], {
  cwd: root, encoding: 'utf8', env: { ...process.env, ...ident, GITHUB_ACTIONS: '' },
});

const notesFor = (version) => `# Releases\n\n## [Unreleased]\n\n_Nothing yet._\n\n## [${version}] — 2026-12-22\n\n- New.\n\nChecked on staging before release; the tag v${version} holds the result.\n`;
const command = (notes) => [
  '<!-- project-owned: begin notes-file — the notes file. -->', notes, '<!-- project-owned: end -->', '',
].join('\n');

/** A project that deploys to staging, released as v1.4.0, whose main branch now names `version`. */
function project({ version = '1.5.0', staging = true, released = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'release-candidate-'));
  temps.push(dir);
  const root = join(dir, 'project');
  const origin = join(dir, 'origin.git');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'init', '-q', '-b', 'main', root);
  git(root, 'remote', 'add', 'origin', origin);
  write(root, '.claude/commands/release.md', command('- Notes file: RELEASES.md at the root.'));
  if (staging) for (const name of ['reset.sh', 'deploy.sh']) write(root, `pipeline/staging/${name}`, 'exit 0\n');
  write(root, 'RELEASES.md', notesFor('1.4.0'));
  commit(root, 'the last release');
  if (released) git(root, 'tag', 'v1.4.0');
  write(root, 'RELEASES.md', notesFor(version));
  const head = commit(root, `chore(release): ${version}`);
  git(root, 'push', '-q', 'origin', 'main', '--tags');
  return { dir, root, origin, head };
}
const push = (root) => git(root, 'push', '-q', 'origin', 'main');

/** Records a check of `tag` by hand on the main branch, one result to a round. */
function record(root, tag, results, { file = `docs/verification/2026-12-22-${tag.replace(/\W/g, '-')}.md`, change } = {}) {
  write(root, file, [
    `### 2026-12-22 — ${tag} on staging (Screen)`, '',
    `- **Change:** ${change ?? `staging deploy of \`${tag}\` at \`abc1234\``}`,
    ...results.flatMap((result, i) => [...(i ? ['', `#### Round ${i + 1}`, ''] : []), `- **Result:** ${result}`]), '',
  ].join('\n'));
  return commit(root, `check of ${tag}`);
}

describe('staging tag', () => {
  // covers integration: staging-checks-a-tagged-release-candidate#1
  it('tags the commit as the first candidate of the version, pushes the tag, and prints it', () => {
    const { root, origin, head } = project();
    const r = run(root, 'staging', 'tag', '1.5.0', '--main', 'origin/main');
    expect({ status: r.status, stdout: r.stdout }).toEqual({ status: 0, stdout: 'tag=v1.5.0-rc.1\n' });
    expect(git(origin, 'rev-parse', 'v1.5.0-rc.1^{commit}')).toBe(head);
    expect(git(origin, 'cat-file', '-t', 'v1.5.0-rc.1')).toBe('tag');
    expect(git(origin, 'tag', '--list')).toBe('v1.4.0\nv1.5.0-rc.1');
    expect(candidateAt(root)).toBe('v1.5.0-rc.1');
  });

  // covers integration: staging-checks-a-tagged-release-candidate#2
  // covers integration: staging-checks-a-tagged-release-candidate#5
  it('gives a newer commit the next number of the same version, past nine, and a re-run the tag it has', () => {
    const { root, origin } = project();
    for (let n = 1; n <= 11; n += 1) {
      const fixed = commit(root, `fix ${n}`);
      push(root);
      expect(run(root, 'staging', 'tag', '1.5.0').stdout).toBe(`tag=v1.5.0-rc.${n}\n`);
      expect(git(origin, 'rev-parse', `v1.5.0-rc.${n}^{commit}`)).toBe(fixed);
    }
    const again = run(root, 'staging', 'tag', '1.5.0');
    expect(again.stdout).toBe('tag=v1.5.0-rc.11\n');
    expect(again.stderr).toContain('already marks this commit');
    expect(git(origin, 'tag', '--list', 'v1.5.0-rc.*').split('\n')).toHaveLength(11);
  });

  // covers integration: staging-checks-a-tagged-release-candidate#2
  it('numbers from origin, and fetches the tag of a commit another checkout tagged', () => {
    const { dir, root, origin } = project();
    const other = join(dir, 'other');
    git(dir, 'clone', '-q', origin, other);
    expect(run(other, 'staging', 'tag', '1.5.0').stdout).toBe('tag=v1.5.0-rc.1\n');
    expect(git(root, 'tag', '--list', '*rc*')).toBe('');
    expect(run(root, 'staging', 'tag', '1.5.0').stdout).toBe('tag=v1.5.0-rc.1\n');
    expect(candidateAt(root)).toBe('v1.5.0-rc.1');
    commit(root, 'a fix');
    git(root, 'tag', '-d', 'v1.5.0-rc.1');
    expect(run(root, 'staging', 'tag', '1.5.0').stdout).toBe('tag=v1.5.0-rc.2\n');
  });

  // covers integration: staging-checks-a-tagged-release-candidate#1
  it('refuses, and pushes nothing, for a version or a commit that is not a release under way', () => {
    const { root, origin, head } = project();
    const refused = (args, said) => {
      const r = run(root, 'staging', 'tag', ...args);
      expect({ status: r.status, stdout: r.stdout }).toEqual({ status: 1, stdout: '' });
      expect(r.stderr).toContain(said);
    };
    refused(['v1.5.0'], '"v1.5.0" is not a version of the form X.Y.Z');
    refused(['1.6.0'], 'the newest version in RELEASES.md is 1.5.0, not 1.6.0');
    git(root, 'checkout', '-q', '-b', 'side');
    const side = commit(root, 'side work');
    refused(['1.5.0', '--main', 'origin/main'], `${side} is not on origin/main`);
    git(root, 'checkout', '-q', 'main');
    git(root, 'push', '-q', 'origin', `${head}:refs/tags/v1.5.0`);
    refused(['1.5.0'], '1.5.0 is not newer than the last release, v1.5.0');
    expect(git(origin, 'tag', '--list', '*rc*')).toBe('');
  });

  it('keeps no tag when the push is refused, and names the permission', () => {
    const { root, origin } = project();
    write(origin, 'hooks/pre-receive', '#!/bin/sh\nexit 1\n');
    chmodSync(join(origin, 'hooks/pre-receive'), 0o755);
    const r = run(root, 'staging', 'tag', '1.5.0');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('could not push v1.5.0-rc.1');
    expect(r.stderr).toContain('contents: write');
    expect(git(root, 'tag', '--list', '*rc*')).toBe('');
  });

  it('tags nothing where pipeline/staging/ is empty, and exits 2 on arguments it does not know', () => {
    const { root, origin } = project({ staging: false });
    const r = run(root, 'staging', 'tag', '1.5.0');
    expect({ status: r.status, stdout: r.stdout }).toEqual({ status: 0, stdout: 'tag=\n' });
    expect(git(origin, 'tag', '--list')).toBe('v1.4.0');
    for (const args of [[], ['--main', 'x'], ['1.5.0', '--main'], ['1.5.0', '--on', 'x'], ['1.5.0', '--main', 'x', 'y']]) {
      expect(run(root, 'staging', 'tag', ...args).status).toBe(2);
    }
  });
});

describe('promote check', () => {
  /** A project whose first candidate failed, and whose second, `commit`, passed on its second look. */
  function checked() {
    const p = project();
    run(p.root, 'staging', 'tag', '1.5.0');
    record(p.root, 'v1.5.0-rc.1', ['fail — step 1: blank']);
    const fixed = commit(p.root, 'the fix');
    run(p.root, 'staging', 'tag', '1.5.0');
    return { ...p, first: p.head, commit: fixed };
  }

  // covers integration: staging-checks-a-tagged-release-candidate#3
  // covers integration: staging-checks-a-tagged-release-candidate#4
  it('passes the last candidate with a passed check, and writes what the release tag says', () => {
    const p = checked();
    record(p.root, 'v1.5.0-rc.2', ['fail — step 2: slow', 'pass']);
    const file = join(p.dir, 'message');
    const r = run(p.root, 'promote', 'check', p.commit, '--version', '1.5.0', '--message', file);
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr })
      .toEqual({ status: 0, stdout: `promote: ${p.commit} may be tagged v1.5.0\n`, stderr: '' });
    git(p.root, 'tag', '-a', 'v1.5.0', p.commit, '-F', file);
    expect(git(p.root, 'rev-parse', 'v1.5.0^{commit}')).toBe(git(p.root, 'rev-parse', 'v1.5.0-rc.2^{commit}'));
    expect(git(p.root, 'tag', '--list', 'v1.5.0', '--format=%(contents)')).toBe([
      '1.5.0', '', `Checked on staging: pass, as v1.5.0-rc.2 at ${p.commit}.`,
      'The check is recorded in docs/verification/2026-12-22-v1-5-0-rc-2.md.',
    ].join('\n'));
    expect(promoteCheck(p.root, { commit: p.commit, version: '1.5.0' }).line).toBe('promote: v1.5.0 is already released');
  });

  // covers integration: staging-checks-a-tagged-release-candidate#3
  it('refuses every commit but the last candidate, and writes no message', () => {
    const p = checked();
    const recorded = record(p.root, 'v1.5.0-rc.2', ['pass']);
    const file = join(p.dir, 'message');
    for (const other of [p.first, recorded]) {
      const r = run(p.root, 'promote', 'check', other, '--version', '1.5.0', '--message', file);
      expect(r.status).toBe(1);
      expect(r.stderr).toBe(`promote: the last candidate of 1.5.0 is v1.5.0-rc.2 at ${p.commit}, not ${other} — promote that commit\n`);
    }
    expect(existsSync(file)).toBe(false);
    expect(promoteCheck(p.root, { commit: p.commit, version: '1.6.0' }).line).toContain('no candidate v1.6.0-rc.N');
  });

  // covers integration: staging-checks-a-tagged-release-candidate#4
  it('refuses a candidate whose check is missing, pending, failed or skipped, whatever an earlier one says', () => {
    const p = checked();
    const said = () => promoteCheck(p.root, { commit: p.commit, version: '1.5.0' });
    expect(said().line).toContain('no check of v1.5.0-rc.2 in docs/verification/');
    for (const result of ['pending', 'fail — step 1: blank', 'skipped — no time', 'pending · pass · fail', 'passed over']) {
      record(p.root, 'v1.5.0-rc.2', ['pass', result]);
      expect(said()).toEqual({
        status: 1,
        line: `promote: docs/verification/2026-12-22-v1-5-0-rc-2.md says "${result}", not pass, for v1.5.0-rc.2`,
      });
    }
  });

  it('takes the entry from its Change line alone, not from a mention', () => {
    const p = checked();
    record(p.root, 'v1.5.0-rc.2', ['pass'], { change: '`plan/x` at `abc1234`\n- **Notes:** after staging deploy of `v1.5.0-rc.2`' });
    expect(checksOf(p.root, 'v1.5.0-rc.2')).toEqual([]);
    record(p.root, 'v1.5.0-rc.2', ['pass'], { change: 'staging deploy of\n  `v1.5.0-rc.2` at `abc1234`' });
    expect(checksOf(p.root, 'v1.5.0-rc.2')).toHaveLength(1);
  });

  it('asks for the version where the project deploys to staging, and refuses the arguments that are gone', () => {
    const p = checked();
    expect(run(p.root, 'promote', 'check', p.commit).stderr)
      .toBe('promote: this project deploys to staging — give --version <X.Y.Z>, the version being released\n');
    for (const gone of ['--staged', '--allow']) {
      const r = run(p.root, 'promote', 'check', p.commit, gone, 'x');
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('--staged and --allow are gone');
    }
  });

  it('asks only for a commit on the main branch, not released, where pipeline/staging/ is empty', () => {
    const { dir, root, head } = project({ staging: false });
    expect(run(root, 'promote', 'check', head).stdout).toBe(`promote: ${head} may be tagged\n`);
    const file = join(dir, 'message');
    expect(run(root, 'promote', 'check', head, '--version', '1.5.0', '--message', file).status).toBe(0);
    const kept = run(root, 'promote', 'check', head, '--allow', 'RELEASES.md', '--allow', 'package.json');
    expect([kept.status, kept.stdout]).toEqual([0, `promote: ${head} may be tagged\n`]);
    expect(run(root, 'promote', 'check', head, '--allow').status).toBe(2);
    expect(run(root, 'promote', 'check', head, '--staged', head).status).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe('1.5.0\n\nChecked on staging: no — this project does not deploy to staging\n');
    expect(promoteCheck(root, { commit: head, version: '1.4.0' }).line).toBe('promote: v1.4.0 is already released');
  });
});

describe('the release line', () => {
  // covers integration: staging-checks-a-tagged-release-candidate#8
  it('names a version the notes on origin hold and no release tag does, a candidate tag being none', () => {
    const { root } = project();
    const waiting = 'Release: 1.5.0 is on staging, not released yet.';
    expect(releaseLine(root)).toBe(waiting);
    run(root, 'staging', 'tag', '1.5.0');
    expect(releaseLine(root)).toBe(waiting);
    git(root, 'push', '-q', 'origin', 'HEAD:refs/tags/v1.5.0');
    expect(releaseLine(root)).toBeNull();
  });

  // covers integration: staging-checks-a-tagged-release-candidate#8
  it('reads the main branch of origin, not the checkout, fetching what it lacks', () => {
    const { dir, root, origin } = project({ version: '1.4.0' });
    write(root, 'RELEASES.md', notesFor('1.5.0'));
    commit(root, 'not pushed');
    expect(releaseLine(root)).toBeNull();
    const other = join(dir, 'other');
    git(dir, 'clone', '-q', origin, other);
    write(other, 'RELEASES.md', notesFor('1.4.1'));
    commit(other, 'chore(release): 1.4.1');
    push(other);
    expect(releaseLine(root)).toBe('Release: 1.4.1 is on staging, not released yet.');
  });

  // covers integration: staging-checks-a-tagged-release-candidate#8
  it('counts a first version, and says "in the notes" where nothing goes to staging', () => {
    expect(releaseLine(project({ version: '1.0.0', released: false }).root)).toBe('Release: 1.0.0 is on staging, not released yet.');
    expect(releaseLine(project({ staging: false }).root)).toBe('Release: 1.5.0 is in the notes, not released yet.');
  });

  it('is silent on a version `/release` did not draft, as in a project whose older tags have no v', () => {
    const { root } = project({ version: '2.3.0', released: false });
    write(root, 'RELEASES.md', '## [Unreleased]\n\n## [2.3.0] — 2026-01-02\n\n- Old.\n\n## [2.2.0] — 2026-01-01\n\nChecked on staging: yes\n');
    commit(root, 'notes from before');
    push(root);
    git(root, 'push', '-q', 'origin', 'HEAD:refs/tags/2.3.0');
    expect(releaseLine(root)).toBeNull();
    // A fenced example above the sections is no version of the notes.
    write(root, 'RELEASES.md', `## [Unreleased]\n\n\`\`\`\n## [9.9.9]\n\`\`\`\n\n${notesFor('2.4.0')}`);
    commit(root, 'a draft');
    push(root);
    expect(releaseLine(root)).toBe('Release: 2.4.0 is on staging, not released yet.');
  });

  it('is silent without a /release command or a notes file, and says so when origin cannot be read', () => {
    const { root } = project();
    git(root, 'remote', 'set-url', 'origin', join(root, 'nowhere.git'));
    expect(releaseLine(root)).toMatch(/^Release: could not tell \(.+\)\.$/);
    rmSync(join(root, '.claude'), { recursive: true });
    expect(releaseLine(root)).toBeNull();
    const none = project();
    git(none.root, 'rm', '-q', 'RELEASES.md');
    commit(none.root, 'no notes');
    push(none.root);
    expect(releaseLine(none.root)).toBeNull();
  });
});

describe('what it reads', () => {
  it('finds the notes file in the fill-in, whatever is written around it', () => {
    const { root } = project();
    const named = (line) => {
      write(root, '.claude/commands/release.md', command(line));
      return notesFile(root);
    };
    expect(named('- Notes file: `docs/user/CHANGELOG.md`, kept by hand.')).toBe('docs/user/CHANGELOG.md');
    expect(named('- Notes file: ./NOTES.txt')).toBe('NOTES.txt');
    expect(named('<!-- e.g. - Notes file: EXAMPLE.md -->')).toBe('RELEASES.md');
    expect(named(readFileSync(join(source, 'commands/release.md'), 'utf8'))).toBe('RELEASES.md');
  });

  it('reads the first version heading outside a code block, and orders by number', () => {
    expect(newestVersion('## [Unreleased]\n\n```\n## [9.0.0]\n```\n\n## 1.10.0\n\n## [1.9.0] — x\n')).toBe('1.10.0');
    expect(newestVersion('## [Unreleased]\n\n## [1.5.0-rc.1]\n')).toBeNull();
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(lastCandidate(['v1.5.0-rc.9', 'v1.5.0-rc.10', 'v1.50.0-rc.11', 'v1.5.0'], '1.5.0')).toEqual({ tag: 'v1.5.0-rc.10', number: 10 });
  });
});

describe('the decision', () => {
  // covers unit: staging-checks-a-tagged-release-candidate#9
  it('says what it reverses of FW-030 and FW-044 and why, and both point at it', () => {
    const path = [join(source, 'framework/DECISIONS.md'), join(source, '../.claude/framework/DECISIONS.md')].find(existsSync);
    const entries = readFileSync(path, 'utf8').split(/^(?=## FW-)/m);
    const own = entries.find((e) => /^## FW-\d+: Staging is checked on a tagged candidate/.test(e));
    const id = /^## (FW-\d+)/.exec(own)[1];
    const reverses = own.slice(own.indexOf('**What this reverses:**'), own.indexOf('**Rejected:**')).replace(/\s+/g, ' ');
    expect(reverses).toContain('FW-030 rejected tagging the candidate because');
    expect(reverses).toContain('FW-044 replaced that commit with a promotion pull request');
    for (const earlier of ['FW-030', 'FW-044']) {
      expect(entries.find((e) => e.startsWith(`## ${earlier}:`))).toMatch(new RegExp(`Amended 2026-12-22 .*per ${id}`));
    }
  });
});
