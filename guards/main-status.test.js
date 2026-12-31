// Level: unit
/**
 * The main branch's pipeline status: one line, from GitHub through gh, or a line saying
 * why it could not tell.
 *
 * Runs the shipped main-status.mjs in throwaway repositories against a stub gh placed
 * first on PATH, so nothing here reaches GitHub. A repository whose origin is not on
 * GitHub must never run gh at all; the stub's log shows it.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync, symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mainStatus } from '../scripts/main-status.mjs';
import { FAILED_TESTS } from '../scripts/pipeline.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const blueprint = resolve(here, '..');
const script = join(blueprint, 'scripts/main-status.mjs');

// Logs every call as one line. An `api` call is routed by its path: update-branch
// answers {} (or fails when the file update-fails exists), check-runs answers
// checks.json, commits/<sha>/status answers statuses.json, rules/branches/<branch> answers rules.json (or fails when the file
// rules-fails exists), and pulls/<n> answers pull-<k>.json on its k-th call when that file
// exists, and pull.json otherwise. Else `api repos/{owner}/{repo}` answers the default
// branch, and `run list` answers runs-<n>.json on its n-th call when that file exists,
// and runs.json otherwise.
// `actions/runs/<id>/jobs` answers jobs.json and `check-runs/<id>/annotations` notes.json.
// With STUB_SLOW set, every call first sleeps that many seconds.
const STUB_GH = `#!/usr/bin/env bash
if [ -n "$STUB_SLOW" ]; then sleep "$STUB_SLOW"; fi
echo "$*" >> "$STUB_DIR/gh.log"
if [ "$1" = api ]; then
  case "$*" in
    *pulls/*/update-branch*)
      if [ -f "$STUB_DIR/update-fails" ]; then
        echo "gh: merge conflict between base and head (HTTP 422)" >&2; exit 1
      fi
      echo "{}"; exit 0 ;;
    *actions/runs/*/jobs*) cat "$STUB_DIR/jobs.json"; exit 0 ;;
    *check-runs/*/annotations*) cat "$STUB_DIR/notes.json"; exit 0 ;;
    *check-runs*) cat "$STUB_DIR/checks.json"; exit 0 ;;
    *commits/*/status*) cat "$STUB_DIR/statuses.json"; exit 0 ;;
    *rules/branches/*)
      if [ -f "$STUB_DIR/rules-fails" ]; then echo "gh: Not Found (HTTP 404)" >&2; exit 1; fi
      cat "$STUB_DIR/rules.json"; exit 0 ;;
    *pulls/*)
      k=$(( $(cat "$STUB_DIR/pull-count" 2>/dev/null || echo 0) + 1 )); echo "$k" > "$STUB_DIR/pull-count"
      f="$STUB_DIR/pull-$k.json"; [ -f "$f" ] || f="$STUB_DIR/pull.json"
      cat "$f"; exit 0 ;;
  esac
fi
case "$1 $2" in
  "api repos/{owner}/{repo}") echo "{\\"default_branch\\":\\"\${STUB_DEFAULT:-main}\\"}"; exit 0 ;;
  "run list")
    n=$(( $(cat "$STUB_DIR/count" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STUB_DIR/count"
    f="$STUB_DIR/runs-$n.json"; [ -f "$f" ] || f="$STUB_DIR/runs.json"
    cat "$f"; exit 0 ;;
esac
echo "stub gh: unexpected call: $*" >&2
exit 99
`;

const run = (status, conclusion, headSha, createdAt, extra = {}) => ({
  status, conclusion, headSha, createdAt, displayTitle: `title of ${headSha.slice(0, 7)}`,
  url: `https://github.com/acme/example/actions/runs/${headSha.slice(0, 4)}`, ...extra,
});
const RED_RUN = run('completed', 'failure', 'bad0000aaaaaaaa', '2026-10-31T11:00:00Z');
const GREEN_RUN = run('completed', 'success', 'good000bbbbbbbb', '2026-10-31T10:00:00Z');
const GOING = run('in_progress', '', 'busy000cccccccc', '2026-10-31T12:00:00Z');
const CANCELLED = run('completed', 'cancelled', 'gone000dddddddd', '2026-10-31T11:30:00Z');

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

describe('main branch status', () => {
  let dir;
  let repo;
  let env;
  const log = () => readFileSync(join(dir, 'gh.log'), 'utf8');
  const runs = (list, n) => writeFileSync(join(dir, n ? `runs-${n}.json` : 'runs.json'), JSON.stringify(list));
  const cli = (...args) => spawnSync('node', [script, ...args], { cwd: repo, env, encoding: 'utf8' });
  // Polling options for a case whose answer is not "still waiting at the deadline". The
  // stub's last answer ends the wait, so the two-minute deadline only bounds a script
  // that never stops. A three-second one made cases that poll several times exit 3 on a
  // busy machine, where one stub gh call can take most of a second. A case that tests the
  // deadline passes a short --timeout of its own.
  const settles = ['--interval', '0.05', '--timeout', '2'];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'main-status-'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin/gh'), STUB_GH);
    chmodSync(join(dir, 'bin/gh'), 0o755);
    writeFileSync(join(dir, 'gh.log'), '');
    runs([]);
    writeFileSync(join(dir, 'checks.json'), JSON.stringify({ total_count: 0, check_runs: [] }));
    writeFileSync(join(dir, 'rules.json'), '[]');
    writeFileSync(join(dir, 'statuses.json'), '{"statuses":[]}');
    repo = join(dir, 'repo');
    mkdirSync(repo);
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'seed');
    git(repo, 'remote', 'add', 'origin', 'https://github.com/acme/example.git');
    env = { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, STUB_DIR: dir };
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('names the commit and the run when the last finished run failed, and exits 0', () => {
    runs([GOING, RED_RUN, GREEN_RUN]);
    const r = cli();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(
      'Main branch: red — the pipeline failed on bad0000 (title of bad0000). '
      + 'Run: https://github.com/acme/example/actions/runs/bad0\n',
    );
    expect(log()).toBe(
      'api repos/{owner}/{repo}\n'
      + 'run list --workflow pipeline.yml --branch main --event push --limit 20 '
      + '--json status,conclusion,headSha,url,createdAt,displayTitle\n',
    );
  });

  describe('a red run whose end-to-end tests failed', () => {
    const red = run('completed', 'failure', 'bad0000aaaaaaaa', '2026-10-31T11:00:00Z', {
      url: 'https://github.com/acme/example/actions/runs/77',
    });
    const told = (jobs, notes) => {
      runs([red]);
      writeFileSync(join(dir, 'jobs.json'), JSON.stringify({ jobs }));
      writeFileSync(join(dir, 'notes.json'), JSON.stringify(notes));
    };
    const note = [
      { message: 'Process completed with exit code 1.' },
      { message: `end-to-end: pipeline/end-to-end.sh exited 1\n${FAILED_TESTS}e2e/home.spec.js: opens, e2e/users.spec.js: adds one\n` },
    ];
    const LINE = 'Main branch: red — the pipeline failed on bad0000 (title of bad0000). Run: https://github.com/acme/example/actions/runs/77';

    // covers unit: end-to-end-runs-the-tests-a-change-can-reach#5
    it.each(['pipeline / end-to-end', 'pipeline / end-to-end-main'])('names them, from the annotation of %s', (name) => {
      told([{ id: 4, name: 'pipeline / unit', conclusion: 'success' }, { id: 5, name, conclusion: 'failure' }], note);
      expect(cli().stdout).toBe(`${LINE} Failed end-to-end tests: e2e/home.spec.js: opens, e2e/users.spec.js: adds one.\n`);
      expect(log()).toContain('api repos/{owner}/{repo}/check-runs/5/annotations?per_page=100\n');
      const waited = cli('--wait', 'HEAD', ...settles);
      expect(waited.status).toBe(1);
      expect(waited.stdout).toContain(' Failed end-to-end tests: e2e/home.spec.js: opens');
    });

    it.each([
      ['another job failed', [{ id: 4, name: 'pipeline / unit', conclusion: 'failure' }], note],
      ['the job named none', [{ id: 5, name: 'pipeline / end-to-end', conclusion: 'failure' }], note.slice(0, 1)],
      ['GitHub answers something else', [{ id: 5, name: 'pipeline / end-to-end', conclusion: 'failure' }], { message: 'no' }],
    ])('says only that main is red when %s', (_, jobs, notes) => {
      told(jobs, notes);
      expect(cli().stdout).toBe(`${LINE}\n`);
    });
  });

  it('says green on one line when the last finished run passed', () => {
    runs([GOING, GREEN_RUN, RED_RUN].map((r, i) => ({ ...r, createdAt: `2026-10-31T1${2 - i}:00:00Z` })));
    const r = cli();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('Main branch: green — the pipeline passed on good000 (title of good000).\n');
  });

  it('skips a run that was cancelled', () => {
    runs([CANCELLED, RED_RUN]);
    expect(cli().stdout).toContain('Main branch: red — the pipeline failed on bad0000');
  });

  it('asks about the default branch GitHub names', () => {
    runs([RED_RUN]);
    env.STUB_DEFAULT = 'trunk';
    expect(cli().status).toBe(0);
    expect(log()).toContain('--branch trunk ');
  });

  it.each([
    ['no finished run', () => runs([GOING]), 'no finished push run of pipeline.yml on main'],
    ['gh failing', () => writeFileSync(join(dir, 'bin/gh'),
      '#!/usr/bin/env bash\necho "To get started with GitHub CLI, please run:  gh auth login" >&2\nexit 4\n'),
    'gh failed: To get started with GitHub CLI, please run:  gh auth login'],
    ['gh answering something else', () => writeFileSync(join(dir, 'runs.json'), 'not json'),
      'gh answered with something other than JSON'],
  ])('says it could not tell, and why, for %s', (_, arrange, reason) => {
    arrange();
    const r = cli();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`Main branch: could not tell — ${reason}.\n`);
  });

  it('says gh is not installed when there is none on PATH', () => {
    const bare = join(dir, 'bare');
    mkdirSync(bare);
    for (const tool of ['node', 'git']) {
      symlinkSync(spawnSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim(), join(bare, tool));
    }
    env.PATH = bare;
    const r = cli();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('Main branch: could not tell — gh is not installed.\n');
  });

  it('says gh did not answer when it hangs', () => {
    writeFileSync(join(dir, 'bin/gh'), '#!/usr/bin/env bash\nsleep 5\n');
    const status = mainStatus(repo, { env, ghTimeoutMs: 300 });
    expect(status.line).toBe('Main branch: could not tell — gh did not answer within 0.3 seconds.');
  });

  it.each([
    ['no origin', () => git(repo, 'remote', 'remove', 'origin'), 'no remote named origin'],
    ['an origin not on GitHub', () => git(repo, 'remote', 'set-url', 'origin', join(dir, 'elsewhere.git')),
      'origin is not on GitHub'],
  ])('never runs gh with %s', (_, arrange, reason) => {
    arrange();
    expect(cli().stdout).toBe(`Main branch: could not tell — ${reason}.\n`);
    expect(cli('--wait', 'HEAD', '--interval', '0', '--timeout', '0.01').stdout)
      .toBe(`Main branch: could not tell — ${reason}.\n`);
    expect(cli('--pull-request', '1', '--interval', '0', '--timeout', '0.01').stdout)
      .toBe(`Pull request #1: could not tell — ${reason}.\n`);
    expect(log()).toBe('');
  });

  describe('--wait', () => {

    it('waits for the run on the commit to appear and finish, and exits 1 when it failed', () => {
      const head = git(repo, 'rev-parse', 'HEAD');
      runs([], 1);
      runs([run('queued', '', head, '2026-10-31T12:00:00Z')], 2);
      runs([run('completed', 'failure', head, '2026-10-31T12:00:00Z')]);
      const r = cli('--wait', 'HEAD', ...settles);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe(
        `Main branch: red — the pipeline failed on ${head.slice(0, 7)} (title of ${head.slice(0, 7)}). `
        + `Run: https://github.com/acme/example/actions/runs/${head.slice(0, 4)}\n`,
      );
      const calls = log().split('\n').filter((l) => l.startsWith('run list'));
      expect(calls).toHaveLength(3);
      // The full hash: GitHub matches --commit against the whole SHA only.
      expect(calls[0]).toBe(
        `run list --workflow pipeline.yml --commit ${head} --event push --limit 20 `
        + '--json status,conclusion,headSha,url,createdAt,displayTitle',
      );
    });

    it('exits 0 with the green line when the run passed', () => {
      const head = git(repo, 'rev-parse', 'HEAD');
      runs([run('completed', 'success', head, '2026-10-31T12:00:00Z')]);
      const r = cli('--wait', head, ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toMatch(/^Main branch: green — the pipeline passed on /);
    });

    it('says it could not tell when the run was cancelled', () => {
      const head = git(repo, 'rev-parse', 'HEAD');
      runs([run('completed', 'cancelled', head, '2026-10-31T12:00:00Z')]);
      const r = cli('--wait', 'HEAD', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toMatch(/^Main branch: could not tell — the pipeline run on \w{7} ended cancelled \(/);
    });

    it('exits 3 when nothing has finished by the timeout', () => {
      const r = cli('--wait', 'HEAD', '--interval', '0.05', '--timeout', '0.005');
      expect(r.status).toBe(3);
      expect(r.stdout).toMatch(/^Main branch: still running — no pipeline run on \w{7} finished within 0\.005 minutes\.\n$/);
    });

    it.each([[['--wait']], [['--wait', '--interval']], [['--interval', '1']], [['--wait', 'HEAD', '--timeout', '0']]])(
      'refuses %j with the usage and exit 2', (args) => {
        const r = cli(...args);
        expect(r.status).toBe(2);
        expect(r.stderr).toContain('usage: main-status.mjs');
        expect(log()).toBe('');
      },
    );

    it('refuses a commit that is not here', () => {
      const r = cli('--wait', 'no-such-ref', ...settles);
      expect(r.status).toBe(2);
      expect(r.stderr).toBe('main-status: no-such-ref is not a commit here\n');
      expect(log()).toBe('');
    });
  });

  describe('--pull-request', () => {
    const HEAD_SHA = 'feed000' + '1'.repeat(33);
    const MERGED_SHA = 'beef000' + '2'.repeat(33);
    const pull = (fields) => ({
      number: 7, state: 'open', merged: false, merge_commit_sha: 'test0000', mergeable_state: 'blocked',
      auto_merge: { merge_method: 'squash' }, head: { sha: HEAD_SHA }, base: { ref: 'main' }, ...fields,
    });
    const MERGED = pull({ state: 'closed', merged: true, merge_commit_sha: MERGED_SHA, mergeable_state: 'unknown' });
    const pulls = (...list) => list.forEach((p, i) => writeFileSync(
      join(dir, i === list.length - 1 ? 'pull.json' : `pull-${i + 1}.json`), JSON.stringify(p),
    ));
    const checks = (...list) => writeFileSync(join(dir, 'checks.json'), JSON.stringify({
      total_count: list.length,
      check_runs: list.map(([name, conclusion]) => ({
        name, status: 'completed', conclusion, html_url: `https://github.com/acme/example/runs/${name.length}`,
      })),
    }));
    const requires = (...contexts) => writeFileSync(join(dir, 'rules.json'), JSON.stringify([
      { type: 'pull_request', parameters: {} },
      { type: 'required_status_checks', parameters: { required_status_checks: contexts.map((context) => ({ context })) } },
    ]));
    const lines = (word) => log().split('\n').filter((l) => l.includes(word));
    const updates = () => log().split('\n').filter((l) => l.includes('/update-branch'));
    const GREEN = `Pull request #7 merged as beef000. Main branch: green — the pipeline passed on beef000 (title of beef000).\n`;

    beforeEach(() => runs([run('completed', 'success', MERGED_SHA, '2026-10-31T12:00:00Z')]));

    it('waits for the run on the merge commit and exits 0 when main is green', () => {
      pulls(MERGED);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(r.stderr).toContain('main-status: waiting for pull request #7 to merge, asking every 0.05 s for up to 2 min');
      expect(log()).toContain('api repos/{owner}/{repo}/pulls/7\n');
      expect(log()).toContain(`run list --workflow pipeline.yml --commit ${MERGED_SHA} --event push`);
    });

    it('exits 1 when the merge left main red', () => {
      pulls(MERGED);
      runs([run('completed', 'failure', MERGED_SHA, '2026-10-31T12:00:00Z')]);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe(
        'Pull request #7 merged as beef000. Main branch: red — the pipeline failed on beef000 (title of beef000). '
        + 'Run: https://github.com/acme/example/actions/runs/beef\n',
      );
    });

    it('brings a branch that is behind up to date once, and waits on', () => {
      pulls(pull({ mergeable_state: 'behind' }), pull({ mergeable_state: 'clean' }), MERGED);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(r.stderr).toContain('main-status: pull request #7 was behind main; brought it up to date');
      expect(updates()).toEqual([
        `api -X PUT repos/{owner}/{repo}/pulls/7/update-branch -f expected_head_sha=${HEAD_SHA}`,
      ]);
    });

    it('stops a rebase-merge pull request that is behind, without updating it', () => {
      pulls(pull({ mergeable_state: 'behind', auto_merge: { merge_method: 'rebase' } }));
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(4);
      expect(r.stdout).toBe('Pull request #7: did not merge — it is behind main and set to merge by rebase, '
        + 'which this does not update: rebase the branch on main, push it with --force-with-lease, and run this again.\n');
      expect(updates()).toEqual([]);
    });

    it('still updates a squash-merge pull request that is behind', () => {
      pulls(pull({ mergeable_state: 'behind', auto_merge: { merge_method: 'squash' } }),
        pull({ mergeable_state: 'clean' }), MERGED);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(updates()).toHaveLength(1);
    });

    it('waits on a rebase-merge pull request that is clean, and reports green as any other', () => {
      pulls(pull({ mergeable_state: 'clean', auto_merge: { merge_method: 'rebase' } }), MERGED);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(updates()).toEqual([]);
    });

    it('never asks twice to update the same head', () => {
      pulls(pull({ mergeable_state: 'behind' }), pull({ mergeable_state: 'behind' }), MERGED);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(updates()).toHaveLength(1);
    });

    it('gives the same answer when every gh call is slow', () => {
      env.STUB_SLOW = '0.8';
      pulls(pull({ mergeable_state: 'behind' }), pull({ mergeable_state: 'behind' }), MERGED);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(updates()).toHaveLength(1);
    });

    it('stops with exit 4 when the update is refused', () => {
      pulls(pull({ mergeable_state: 'behind' }));
      writeFileSync(join(dir, 'update-fails'), '');
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(4);
      expect(r.stdout).toBe('Pull request #7: did not merge — it is behind main and could not be brought up to date: '
        + 'merge conflict between base and head (HTTP 422).\n');
    });

    it('reports a pull request that merged while its update was refused as merged', () => {
      pulls(pull({ mergeable_state: 'behind' }), MERGED);
      writeFileSync(join(dir, 'update-fails'), '');
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
      expect(updates()).toHaveLength(1);
      expect(lines('api repos/{owner}/{repo}/pulls/7')
        .filter((l) => !l.includes('update-branch'))).toHaveLength(3);
    });

    it('stops with exit 4 on a conflict, without asking for an update', () => {
      pulls(pull({ mergeable_state: 'dirty' }));
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(4);
      expect(r.stdout).toBe('Pull request #7: did not merge — it conflicts with main.\n');
      expect(updates()).toHaveLength(0);
    });

    it('stops with exit 4 naming the check that failed', () => {
      pulls(pull({}));
      checks(['pipeline / host', 'cancelled'], ['pipeline / gate', 'failure'], ['pipeline / skip', 'skipped']);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(4);
      expect(r.stdout).toBe('Pull request #7: did not merge — the check pipeline / gate failed on feed000. '
        + 'Run: https://github.com/acme/example/runs/15\n');
      expect(log()).toContain(`api repos/{owner}/{repo}/commits/${HEAD_SHA}/check-runs?per_page=100`);
    });

    it('does not count a cancelled or skipped check as a failure', () => {
      pulls(pull({}), MERGED);
      checks(['pipeline / host', 'cancelled'], ['pipeline / skip', 'skipped']);
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(GREEN);
    });

    it('stops with exit 4 when auto-merge is off', () => {
      pulls(pull({ auto_merge: null }));
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(4);
      expect(r.stdout).toBe('Pull request #7: did not merge — auto-merge is off.\n');
    });

    it('stops with exit 4 when it was closed without merging', () => {
      pulls(pull({ state: 'closed' }));
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(4);
      expect(r.stdout).toBe('Pull request #7: did not merge — it was closed without merging.\n');
    });

    it('exits 3 when it has not merged by the timeout', () => {
      pulls(pull({}));
      const r = cli('--pull-request', '7', '--interval', '0.05', '--timeout', '0.005');
      expect(r.status).toBe(3);
      expect(r.stdout).toBe('Pull request #7: still open — not merged within 0.005 minutes.\n');
    });

    it('says it could not tell when gh fails', () => {
      writeFileSync(join(dir, 'bin/gh'), '#!/usr/bin/env bash\necho "HTTP 401: Bad credentials" >&2\nexit 1\n');
      const r = cli('--pull-request', '7', ...settles);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('Pull request #7: could not tell — gh failed: HTTP 401: Bad credentials.\n');
    });

    describe('a pipeline that finished without its required check', () => {
      const GATE = 'pipeline / gate';
      const done = (url) => run('completed', 'success', HEAD_SHA, '2026-10-31T12:00:00Z', { url });
      const RUN_URL = 'https://github.com/acme/example/actions/runs/7700112233';
      const LINE = 'Pull request #7: did not merge — the pipeline finished on feed000 without the required '
        + `check ${GATE}, and nothing will start it now. Run: ${RUN_URL}\n`;
      const mergedRun = () => run('completed', 'success', MERGED_SHA, '2026-10-31T14:00:00Z');
      beforeEach(() => {
        requires(GATE);
        checks(['pipeline / host', 'success'], ['pipeline / build', 'success']);
        runs([done(RUN_URL)]);
      });

      it('stops with exit 4 naming the check, the commit and the newest run', () => {
        pulls(pull({}));
        runs([{ ...done('https://github.com/acme/example/actions/runs/1'), createdAt: '2026-10-31T11:00:00Z' },
          done(RUN_URL)]);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(4);
        expect(r.stdout).toBe(LINE);
        expect(lines('rules/branches/main').length).toBeGreaterThan(0);
        const listed = lines('run list');
        expect(listed.some((l) => l.includes(`--commit ${HEAD_SHA}`) && !l.includes('--event'))).toBe(true);
      });

      it('writes nothing on GitHub', () => {
        pulls(pull({}));
        cli('--pull-request', '7', ...settles);
        for (const word of ['-X', 'rerun', 'workflow run', 'update-branch']) expect(lines(word)).toEqual([]);
      });

      it('waits while a run on the head is still going, then stops', () => {
        pulls(pull({}));
        runs([run('in_progress', '', HEAD_SHA, '2026-10-31T12:30:00Z'), done(RUN_URL)], 1);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(4);
        expect(r.stdout).toBe(LINE);
        expect(lines('run list').filter((l) => l.includes(HEAD_SHA)).length).toBeGreaterThan(1);
      });

      it('exits 3 at the timeout when a run on the head never finishes', () => {
        pulls(pull({}));
        runs([run('in_progress', '', HEAD_SHA, '2026-10-31T12:30:00Z')]);
        const r = cli('--pull-request', '7', '--interval', '0.05', '--timeout', '0.005');
        expect(r.status).toBe(3);
        expect(r.stdout).toBe('Pull request #7: still open — not merged within 0.005 minutes.\n');
      });

      it('says nothing when the required check is there', () => {
        pulls(pull({}), MERGED);
        checks([GATE, 'success']);
        runs([done(RUN_URL), mergedRun()]);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('run list').filter((l) => l.includes(HEAD_SHA))).toEqual([]);
      });

      // Such as `saved secrets`, which tropis-saved-secrets.yml sets.
      describe('when a required check is a commit status', () => {
        const status = (state) => writeFileSync(join(dir, 'statuses.json'), JSON.stringify({
          statuses: [{ context: 'saved secrets', state, target_url: 'https://github.com/acme/example/actions/runs/42' }],
        }));
        beforeEach(() => {
          requires(GATE, 'saved secrets');
          checks([GATE, 'success']);
          runs([done(RUN_URL), mergedRun()]);
        });

        it.each(['pending', 'success'])('goes on waiting while it is %s', (state) => {
          pulls(pull({}), MERGED);
          status(state);
          const r = cli('--pull-request', '7', ...settles);
          expect([r.status, r.stdout]).toEqual([0, GREEN]);
        });

        it.each(['failure', 'error'])('stops with exit 4 when it is %s', (state) => {
          pulls(pull({}));
          status(state);
          const r = cli('--pull-request', '7', ...settles);
          expect(r.status).toBe(4);
          expect(r.stdout).toBe('Pull request #7: did not merge — the check saved secrets failed on feed000. '
            + 'Run: https://github.com/acme/example/actions/runs/42\n');
        });

        it('stops when nothing set it', () => {
          pulls(pull({}));
          const r = cli('--pull-request', '7', ...settles);
          expect(r.status).toBe(4);
          expect(r.stdout).toContain('without the required check saved secrets, and nothing will start it now');
        });
      });

      it('goes on waiting when the rules cannot be read, and asks only once', () => {
        pulls(pull({}), pull({}), MERGED);
        writeFileSync(join(dir, 'rules-fails'), '');
        runs([mergedRun()]);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('rules/branches')).toHaveLength(1);
      });

      it('goes on waiting when the rules require no check', () => {
        pulls(pull({}), MERGED);
        writeFileSync(join(dir, 'rules.json'), '[]');
        runs([mergedRun()]);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
      });

      it.each(['clean', 'unstable'])('does not ask the rules when the pull request is %s', (state) => {
        pulls(pull({ mergeable_state: state }), MERGED);
        runs([mergedRun()]);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('rules/branches')).toEqual([]);
      });

      it('does not report a head that has no run', () => {
        pulls(pull({}), MERGED);
        runs([], 1);
        runs([mergedRun()]);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
      });
    });

    // covers unit: ready-right-after-a-push-is-not-lost#2
    describe('a ready pull request with no run on its head', () => {
      const SKIPPED_RUN = run('completed', 'skipped', HEAD_SHA, '2026-10-31T12:00:00Z');
      const LINE = 'Pull request #7: did not merge — no pipeline run is testing feed000 after 0 seconds: a push and '
        + 'a mark ready seconds apart can start none. Convert it to a draft and mark it ready again, '
        + 'which starts one, and run this again.\n';
      const now = ['--no-run-after', '0', ...settles];
      beforeEach(() => checks(['pipeline / plan', 'skipped'], ['pipeline / gate', 'skipped']));

      it('stops with exit 4 when the only run on the head is a draft\'s skipped run', () => {
        pulls(pull({ mergeable_state: 'clean' }));
        runs([SKIPPED_RUN]);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(4);
        expect(r.stdout).toBe(LINE);
        expect(lines('run list').some((l) => l.includes(`--commit ${HEAD_SHA}`))).toBe(true);
      });

      it('stops though the saved secrets job ran on the head, since it runs on a draft too', () => {
        pulls(pull({ mergeable_state: 'clean' }));
        checks(['pipeline / plan', 'skipped'], ['pipeline / gate', 'skipped'], ['saved-secrets', 'success']);
        runs([SKIPPED_RUN]);
        const r = cli('--pull-request', '7', ...now);
        expect([r.status, r.stdout]).toEqual([4, LINE]);
      });

      it('stops when the head has no check and no run at all', () => {
        pulls(pull({ mergeable_state: 'clean' }));
        writeFileSync(join(dir, 'checks.json'), JSON.stringify({ total_count: 0, check_runs: [] }));
        runs([]);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(4);
        expect(r.stdout).toBe(LINE);
      });

      it('waits on while a run on the head is going', () => {
        pulls(pull({ mergeable_state: 'clean' }), pull({ mergeable_state: 'clean' }), MERGED);
        runs([run('in_progress', '', HEAD_SHA, '2026-10-31T12:30:00Z'), SKIPPED_RUN], 1);
        runs([run('in_progress', '', HEAD_SHA, '2026-10-31T12:30:00Z'), SKIPPED_RUN], 2);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
      });

      it('does not ask about a draft', () => {
        pulls(pull({ draft: true }), MERGED);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('run list').filter((l) => l.includes(HEAD_SHA))).toEqual([]);
      });

      it('does not ask while a check on the head is going', () => {
        pulls(pull({ mergeable_state: 'clean' }), MERGED);
        writeFileSync(join(dir, 'checks.json'), JSON.stringify({ total_count: 1, check_runs: [
          { name: 'pipeline / plan', status: 'in_progress', conclusion: null, html_url: 'https://github.com/acme/example/runs/1' },
        ] }));
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('run list').filter((l) => l.includes(HEAD_SHA))).toEqual([]);
      });

      it('waits three minutes by default before it stops', () => {
        pulls(pull({ mergeable_state: 'clean' }), MERGED);
        runs([SKIPPED_RUN], 1);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
      });
    });

    it.each([[['--pull-request']], [['--pull-request', 'abc']], [['--pull-request', '0']],
      [['--wait', 'HEAD', '--pull-request', '1']], [['--pull-request', '1', '--no-run-after', 'soon']]])(
      'refuses %j with the usage and exit 2', (args) => {
        const r = cli(...args);
        expect(r.status).toBe(2);
        expect(r.stderr).toContain('usage: main-status.mjs');
        expect(log()).toBe('');
      },
    );
  });

  it('the merge sequence ends by waiting for the run the merge started, and stops on red', () => {
    const workflow = readFileSync(join(blueprint, 'framework/workflow.md'), 'utf8');
    const section = workflow.split('## Merge and clean up')[1].split('\n## ')[0];
    const block = section.split('```bash')[1].split('```')[0].trim().split('\n');
    expect(block.at(-1)).toMatch(/^node \.tropis\/scripts\/main-status\.mjs --wait HEAD(\s|$)/);
    const prose = section.replace(/\s+/g, ' ');
    expect(prose).toContain('Exit 1 means the main branch is red');
    expect(prose).toContain('and stop.');
  });
});
