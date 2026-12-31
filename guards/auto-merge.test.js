// Level: unit
/**
 * Setting a pull request to merge itself: gh pr merge on a computer, the cloud session's
 * route only where gh is refused GraphQL.
 *
 * Runs the shipped auto-merge.mjs in throwaway repositories against a stub gh placed
 * first on PATH, so nothing here reaches GitHub. The stub's log shows which route ran.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { autoMerge } from '../scripts/auto-merge.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(resolve(here, '..'), 'scripts/auto-merge.mjs');

const GRAPHQL_403 = 'non-200 OK status code: 403 Forbidden body: "{\\"message\\":\\"GitHub GraphQL is not '
  + 'available from Claude Code sessions; use the REST API (gh api repos/{owner}/{repo}/...).\\"}"';

// Logs every call with each argument on its own line, then a line `--`. `pr merge` answers
// with the file merge-answer: its first line is the exit code, the rest goes to stderr;
// without the file it succeeds. `api` answers with route-answer the same way, or prints
// route-stdout and succeeds, or {"enabled":true,"merge_method":"squash"} without either.
// An `api` call whose path is exactly repos/{owner}/{repo}/pulls/<n>, with no further
// segment, is the pull request read: each one appends a line to pull-reads, and the n-th
// prints pull.<n>.json where that file exists and pull.json otherwise, or fails with a 404
// while the file pull-fails exists. The base branch's rules answer with rules.json, and the
// n-th read of a commit's statuses with statuses.<n>.json where that file exists and
// statuses.json otherwise. Every other `api` call answers as above.
const STUB_GH = `#!/usr/bin/env bash
for a in "$@"; do printf '%s\\n' "$a" >> "$STUB_DIR/gh.log"; done
echo -- >> "$STUB_DIR/gh.log"
answer() {
  if [ -f "$STUB_DIR/$1" ]; then
    code=$(head -n 1 "$STUB_DIR/$1"); tail -n +2 "$STUB_DIR/$1" >&2; exit "$code"
  fi
}
case "$1 $2" in
  "pr merge") answer merge-answer; exit 0 ;;
esac
if [ "$1" = api ]; then
  case "$2" in
    */rules/branches/*) cat "$STUB_DIR/rules.json"; exit 0 ;;
    */commits/*/status*)
      echo read >> "$STUB_DIR/status-reads"
      n=$(( $(wc -l < "$STUB_DIR/status-reads") ))
      if [ -f "$STUB_DIR/statuses.$n.json" ]; then cat "$STUB_DIR/statuses.$n.json"; else cat "$STUB_DIR/statuses.json"; fi
      exit 0 ;;
    repos/*/pulls/[0-9]*)
      case "\${2#repos/*/*/pulls/}" in
        *[!0-9]*) ;;
        *)
          echo read >> "$STUB_DIR/pull-reads"
          n=$(( $(wc -l < "$STUB_DIR/pull-reads") ))
          if [ -f "$STUB_DIR/pull-fails" ]; then echo 'gh: Not Found (HTTP 404)' >&2; exit 1; fi
          if [ -f "$STUB_DIR/pull.$n.json" ]; then cat "$STUB_DIR/pull.$n.json"; else cat "$STUB_DIR/pull.json"; fi
          exit 0 ;;
      esac ;;
  esac
  answer route-answer
  if [ -f "$STUB_DIR/route-stdout" ]; then cat "$STUB_DIR/route-stdout"; exit 0; fi
  echo '{"enabled":true,"merge_method":"squash"}'; exit 0
fi
echo "stub gh: unexpected call: $*" >&2
exit 99
`;

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

describe('auto-merge', () => {
  let dir;
  let repo;
  let env;
  let baseSha;
  let proseSha;
  let codeSha;
  const pullIs = (head, base = baseSha, state = undefined, file = 'pull.json') => writeFileSync(
    join(dir, file),
    JSON.stringify({
      number: 17,
      base: { ref: 'main', sha: base },
      head: { sha: head },
      ...(state === undefined ? {} : { mergeable_state: state }),
    }),
  );
  const calls = () => readFileSync(join(dir, 'gh.log'), 'utf8')
    .split('--\n').filter(Boolean).map((c) => c.replace(/\n$/, '').split('\n'));
  const reads = () => calls().filter((c) => c[0] === 'api' && c[1] === 'repos/{owner}/{repo}/pulls/17');
  const merges = () => calls().filter((c) => c[0] === 'pr');
  const routes = () => calls().filter((c) => c[0] === 'api' && c[3]?.endsWith('/ccr/auto_merge'));
  const cli = (...args) => spawnSync('node', [script, ...args], { cwd: repo, env, encoding: 'utf8' });
  const subject = 'fix(release): a release runs from a cloud session';
  const body = 'Line one: with a colon.\n\nImplements: example';
  const standard = ['17', '--subject', subject, '--body', body];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'auto-merge-'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin/gh'), STUB_GH);
    chmodSync(join(dir, 'bin/gh'), 0o755);
    writeFileSync(join(dir, 'gh.log'), '');
    writeFileSync(join(dir, 'rules.json'), '[]');
    writeFileSync(join(dir, 'statuses.json'), '{"statuses":[]}');
    repo = join(dir, 'repo');
    mkdirSync(repo);
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, 'remote', 'add', 'origin', 'https://github.com/acme/example.git');
    // A real history, so the prose check runs the real planStages: a base commit and two
    // branches from it, one changing only a framework path and one changing code.
    git(repo, 'config', 'user.name', 'Test');
    git(repo, 'config', 'user.email', 'test@example.com');
    writeFileSync(join(repo, 'README.md'), 'base\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    baseSha = git(repo, 'rev-parse', 'HEAD');
    git(repo, 'checkout', '-q', '-b', 'prose');
    writeFileSync(join(repo, 'feature-catalog.yaml'), 'items: []\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'backlog edit');
    proseSha = git(repo, 'rev-parse', 'HEAD');
    git(repo, 'checkout', '-q', 'main');
    git(repo, 'checkout', '-q', '-b', 'code');
    mkdirSync(join(repo, 'src'));
    writeFileSync(join(repo, 'src/app.js'), 'export {};\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'code change');
    codeSha = git(repo, 'rev-parse', 'HEAD');
    git(repo, 'checkout', '-q', 'main');
    env = { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, STUB_DIR: dir };
    pullIs(codeSha, baseSha, 'blocked');
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads the pull request once, then sets it with gh pr merge, the subject and the body', () => {
    const r = cli(...standard);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('Pull request #17: set to merge itself as a squash.\n');
    expect(calls()).toEqual([
      ['api', 'repos/{owner}/{repo}/pulls/17'],
      ['pr', 'merge', '17', '--auto', '--squash', '--subject', subject, '--body', ...body.split('\n')],
    ]);
  });

  it('falls back to the cloud session route, with the subject and body, on the GraphQL refusal', () => {
    writeFileSync(join(dir, 'merge-answer'), `1\n${GRAPHQL_403}\n`);
    const r = cli(...standard);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(
      "Pull request #17: set to merge itself as a squash, through the cloud session's route.\n",
    );
    expect(routes()).toEqual([[
      'api', '-X', 'PUT', 'repos/{owner}/{repo}/pulls/17/ccr/auto_merge',
      '-f', 'merge_method=squash', '-f', `commit_title=${subject}`,
      '-f', ...`commit_message=${body}`.split('\n'),
    ]]);
  });

  it('reports any other refusal of gh pr merge and never tries the cloud route', () => {
    writeFileSync(join(dir, 'merge-answer'),
      '1\nGraphQL: Pull request Auto merge is not allowed for this repository (enablePullRequestAutoMerge)\n');
    const r = cli(...standard);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('Pull request #17: not set to merge itself — gh pr merge answered: '
      + 'GraphQL: Pull request Auto merge is not allowed for this repository (enablePullRequestAutoMerge).\n');
    expect(routes()).toEqual([]);
  });

  it('reports a refused cloud route with its answer', () => {
    writeFileSync(join(dir, 'merge-answer'), `1\n${GRAPHQL_403}\n`);
    writeFileSync(join(dir, 'route-answer'), '1\ngh: Pull request is a draft (HTTP 422)\n');
    const r = cli(...standard);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('Pull request #17: not set to merge itself — gh is refused GraphQL here, '
      + "and the cloud session's route answered: gh: Pull request is a draft (HTTP 422).\n");
  });

  it.each([
    ['does not say it was enabled', '{"enabled":false}', "the cloud session's route did not say it was enabled"],
    ['answers with something other than JSON', 'not json', "the cloud session's route answered with something other than JSON"],
  ])('reports a cloud route that %s, though gh exited 0', (_, said, why) => {
    writeFileSync(join(dir, 'merge-answer'), `1\n${GRAPHQL_403}\n`);
    writeFileSync(join(dir, 'route-stdout'), `${said}\n`);
    const r = cli(...standard);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe(`Pull request #17: not set to merge itself — ${why}.\n`);
  });

  it('runs no gh at all where origin is not on GitHub', () => {
    git(repo, 'remote', 'set-url', 'origin', 'https://gitlab.example/acme/example.git');
    const r = cli(...standard);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('Pull request #17: not set to merge itself — origin is not on GitHub.\n');
    expect(calls()).toEqual([]);
  });

  it.each([
    [[]],
    [['17']],
    [['17', '--subject', subject]],
    [['x', '--subject', subject, '--body', body]],
    [['17', '--subject', '', '--body', body]],
    [['17', '--subject', subject, '--body', body, '--rebase', 'yes']],
    [['17', '--rebase', '--subject', subject]],
    [['17', '--rebase', '--body', body]],
    [['17', '--subject', subject, '--body', body, '--rebase']],
    [['17', '--rebase', '--rebase']],
  ])('refuses the command line %j with its usage and exit 2', (args) => {
    const r = cli(...args);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage: auto-merge.mjs <number> --subject <subject> --body <body>');
    expect(r.stderr).toContain('auto-merge.mjs <number> --rebase');
    expect(calls()).toEqual([]);
  });

  describe('--rebase, for a pull request of prose alone', () => {
    const NOT_PROSE = "Pull request #17: not set to merge itself — it is not prose: the pipeline's plan runs "
      + 'sanity, unit, integration, end-to-end, deploy on it, and only prose merges by rebase.\n';

    it('sets a rebase with gh pr merge, no title and no message', () => {
      pullIs(proseSha);
      const r = cli('17', '--rebase');
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('Pull request #17: set to merge itself by rebase.\n');
      expect(reads()).toHaveLength(1);
      expect(merges()).toEqual([['pr', 'merge', '17', '--auto', '--rebase']]);
      expect(routes()).toEqual([]);
    });

    it('sets a rebase through the cloud session route on the GraphQL refusal, with no title or message', () => {
      pullIs(proseSha);
      writeFileSync(join(dir, 'merge-answer'), `1\n${GRAPHQL_403}\n`);
      writeFileSync(join(dir, 'route-stdout'), '{"enabled":true,"merge_method":"rebase"}\n');
      const r = cli('17', '--rebase');
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(
        "Pull request #17: set to merge itself by rebase, through the cloud session's route.\n",
      );
      expect(routes()).toEqual([[
        'api', '-X', 'PUT', 'repos/{owner}/{repo}/pulls/17/ccr/auto_merge', '-f', 'merge_method=rebase',
      ]]);
    });

    it('refuses a pull request that is not prose, and sets nothing', () => {
      pullIs(codeSha);
      const r = cli('17', '--rebase');
      expect(r.status).toBe(1);
      expect(r.stdout).toBe(NOT_PROSE);
      expect(merges()).toEqual([]);
      expect(routes()).toEqual([]);
    });

    it.each([
      ['head', (sha) => pullIs(sha)],
      ['base', (sha) => pullIs(proseSha, sha)],
    ])('refuses when the %s commit is not in the repository', (_, set) => {
      const missing = 'deadbeef'.repeat(5);
      set(missing);
      const r = cli('17', '--rebase');
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('Pull request #17: not set to merge itself — deadbee is not in this repository; '
        + 'run git fetch origin and run this again.\n');
      expect(merges()).toEqual([]);
      expect(routes()).toEqual([]);
    });

    it('refuses when the pull request cannot be read', () => {
      pullIs(proseSha);
      writeFileSync(join(dir, 'pull-fails'), '');
      const r = cli('17', '--rebase');
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('Pull request #17: not set to merge itself — gh could not read the pull request: '
        + 'gh: Not Found (HTTP 404).\n');
      expect(merges()).toEqual([]);
    });

    it('reads the pull request once for a squash that reads blocked', () => {
      const r = cli(...standard);
      expect(r.status).toBe(0);
      expect(reads()).toHaveLength(1);
    });
  });

  describe('a pull request that reads clean waits for its run', () => {
    let said;
    const say = (line) => said.push(line);
    const opts = { number: 17, subject, body };
    const run = (o = opts, sayWith = say) => autoMerge(repo, o, { env, waitMs: 300, intervalMs: 20, say: sayWith });
    const short = () => codeSha.slice(0, 7);

    beforeEach(() => {
      said = [];
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it.each(['clean', 'unstable', 'has_hooks'])('refuses one that still reads %s when the wait runs out', (state) => {
      pullIs(codeSha, baseSha, state);
      const r = run();
      expect(r.exit).toBe(1);
      expect(r.line).toBe(`Pull request #17: not set to merge itself — it still reads ${state} on ${short()} `
        + 'after 0.005 minutes, so no run has made its required check pending since it was marked ready, '
        + 'and GitHub would merge it at once or refuse auto-merge. '
        + `If a run on ${short()} has passed since it was marked ready, merge it by hand; `
        + 'otherwise convert it to a draft, mark it ready again, and run this again.');
      expect(merges()).toEqual([]);
      expect(routes()).toEqual([]);
      expect(reads().length).toBeGreaterThanOrEqual(2);
      expect(said).toEqual([`auto-merge: pull request #17 reads ${state} on ${short()}, which a draft's `
        + 'skipped check also gives; waiting up to 0.005 minutes for its run to make the required check pending']);
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it('sets it once the pull request reads blocked', () => {
      pullIs(codeSha, baseSha, 'clean');
      pullIs(codeSha, baseSha, 'blocked', 'pull.3.json');
      const r = autoMerge(repo, opts, { env, waitMs: 60000, intervalMs: 20, say });
      expect(r.exit).toBe(0);
      expect(reads()).toHaveLength(3);
      expect(merges()).toHaveLength(1);
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it('reads again while the state is unknown', () => {
      pullIs(codeSha, baseSha, 'unknown');
      pullIs(codeSha, baseSha, 'blocked', 'pull.2.json');
      const r = autoMerge(repo, opts, { env, waitMs: 60000, intervalMs: 20, say });
      expect(r.exit).toBe(0);
      expect(reads()).toHaveLength(2);
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it('goes ahead at once on blocked', () => {
      const r = run();
      expect(r.exit).toBe(0);
      expect(said).toEqual([]);
      expect(reads()).toHaveLength(1);
    });

    describe('where `saved secrets`, which runs on drafts too, is required', () => {
      const status = (state, file = 'statuses.json') => writeFileSync(join(dir, file), JSON.stringify({
        statuses: state === undefined ? [] : [{ context: 'saved secrets', state }],
      }));
      beforeEach(() => {
        writeFileSync(join(dir, 'rules.json'), JSON.stringify([
          { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'pipeline / gate' }, { context: 'saved secrets' }] } },
        ]));
        mkdirSync(join(repo, '.github/workflows'), { recursive: true });
        writeFileSync(join(repo, '.github/workflows/tropis-saved-secrets.yml'), 'name: Saved secrets\n');
      });

      it('does not take blocked for a run that has started until it has finished', () => {
        status('success');
        status('pending', 'statuses.1.json');
        const r = autoMerge(repo, opts, { env, waitMs: 60000, intervalMs: 20, say });
        expect(r.exit).toBe(0);
        expect(said).toEqual([`auto-merge: the check saved secrets has not finished on ${short()}, and until it does nothing `
          + "shows whether the pipeline's run has started; waiting up to 1 minute"]);
        expect(merges()).toHaveLength(1);
      });

      it.each(['pending', undefined])('sets nothing when it is still %s at the end of the wait', (state) => {
        status(state);
        const r = run();
        expect(r.exit).toBe(1);
        expect(r.line).toBe(`Pull request #17: not set to merge itself — the check saved secrets has not finished on ${short()} `
          + 'after 0.005 minutes. Read its run, then run this again.');
        expect(merges()).toEqual([]);
      });

      it('goes ahead when it passed and a second read is still blocked, at the end of the wait too', () => {
        status('success');
        expect(autoMerge(repo, opts, { env, waitMs: 0, intervalMs: 20, say }).exit).toBe(0);
        expect(reads()).toHaveLength(2);
        expect(said).toEqual([]);
      });

      it.each([['failure', 'failed'], ['error', 'could not finish']])('sets nothing when it is %s: a second blocked would show nothing of the run', (state, how) => {
        status(state);
        const r = run();
        expect(r.exit).toBe(1);
        expect(r.line).toBe(`Pull request #17: not set to merge itself — the check saved secrets ${how} on ${short()}. `
          + 'Read its run, fix what it names, then run this again.');
        expect(merges()).toEqual([]);
      });

      it('waits for a second run of it that starts between the two reads', () => {
        status('success');
        status('pending', 'statuses.2.json');
        expect(autoMerge(repo, opts, { env, waitMs: 60000, intervalMs: 20, say }).exit).toBe(0);
        expect(reads()).toHaveLength(4);
      });

      it('sets nothing when it was all that blocked, and the pull request reads clean once it has finished', () => {
        status('success');
        pullIs(codeSha, baseSha, 'clean');
        pullIs(codeSha, baseSha, 'blocked', 'pull.1.json');
        const r = run();
        expect(r.exit).toBe(1);
        expect(r.line).toContain('it still reads clean');
        expect(merges()).toEqual([]);
        expect(routes()).toEqual([]);
      });

      it('takes rules it cannot read for ones that require it', () => {
        writeFileSync(join(dir, 'rules.json'), 'no JSON');
        status('pending');
        expect(run().exit).toBe(1);
        expect(merges()).toEqual([]);
        status('success');
        expect(run().exit).toBe(0);
      });

      it('reads a third time when the commit changed between two reads, though both passed', () => {
        status('success');
        pullIs(proseSha, baseSha, 'blocked');
        pullIs(codeSha, baseSha, 'blocked', 'pull.1.json');
        expect(run({ ...opts }).exit).toBe(0);
        expect(reads()).toHaveLength(3);
      });

      it('asks again about a commit pushed meanwhile', () => {
        status('success');
        status('pending', 'statuses.2.json');
        pullIs(proseSha, baseSha, 'blocked');
        pullIs(codeSha, baseSha, 'blocked', 'pull.1.json');
        expect(autoMerge(repo, opts, { env, waitMs: 60000, intervalMs: 20, say }).exit).toBe(0);
        expect(reads()).toHaveLength(4);
      });
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it('waits on the cloud route too', () => {
      writeFileSync(join(dir, 'merge-answer'), `1\n${GRAPHQL_403}\n`);
      pullIs(codeSha, baseSha, 'clean');
      pullIs(codeSha, baseSha, 'blocked', 'pull.2.json');
      const r = autoMerge(repo, opts, { env, waitMs: 60000, intervalMs: 20, say });
      expect(r.exit).toBe(0);
      expect(routes()).toHaveLength(1);
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it('waits before a rebase too', () => {
      pullIs(proseSha, baseSha, 'clean');
      pullIs(proseSha, baseSha, 'blocked', 'pull.2.json');
      const r = autoMerge(repo, { number: 17, rebase: true }, { env, waitMs: 60000, intervalMs: 20, say });
      expect(r.exit).toBe(0);
      expect(merges()).toEqual([['pr', 'merge', '17', '--auto', '--rebase']]);
    });

    // covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3
    it('a failed re-read sets nothing', () => {
      pullIs(codeSha, baseSha, 'clean');
      const r = run(opts, (line) => {
        if (said.length === 0) writeFileSync(join(dir, 'pull-fails'), '');
        said.push(line);
      });
      expect(r.exit).toBe(1);
      expect(r.line).toContain('gh could not read the pull request');
      expect(merges()).toEqual([]);
      expect(routes()).toEqual([]);
    });
  });
});

// The backlog item a-sessions-prose-lands-as-one-pull-request was shipped on statements
// here, and paperwork-lands-once-a-day-unless-work-waits replaced them with these: each
// one is what an acceptance criterion says the workflow tells a session.
// Joined on whitespace, since the source wraps its lines.
describe('the workflow tells a session how its prose lands', () => {
  const read = (path) => readFileSync(join(resolve(here, '..'), path), 'utf8').replace(/\s+/g, ' ');
  const workflow = read('framework/workflow.md');

  it.each([
    ['the queue on origin', 'adds it to one queue on `origin`, the branch `tropis/paperwork`'],
    ['prose as the pipeline plan says', 'prints `framework=run` and `skipped` for every other stage. Nothing else decides it'],
    ['a worktree of its own', 'on a branch `paperwork/<yyyy-mm-dd>-<slug>` in `../<repo>-paperwork-<slug>`'],
    ['add as soon as committed', '**Add each step as soon as it is committed:**'],
    ['a step that is not prose, by cherry-pick', 'Cherry-pick that commit onto a branch of its own from `origin/main`'],
    ['never the stash', 'Never `git stash`'],
    ['when it lands', 'Land it at once, without asking, before anything that needs a queued step on the main branch'],
    ['once a day', 'its oldest step a day old'],
    ['landing under the token', 'Take the merge token (*The merge token*), then run `node .tropis/scripts/paperwork.mjs land`'],
    ['a claim under the token', '**A claim enters the queue only under the merge token, and lands at once.**'],
  ])('says %s', (_, statement) => {
    expect(workflow).toContain(statement);
  });

  it('has dispatch land the queue first', () => {
    expect(read('commands/dispatch.md')).toContain('land the queue first, without asking, and dispatch once it has landed');
  });
});
