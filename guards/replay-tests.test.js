// Level: unit
/**
 * A test a plan marks **changes** is run in its main-branch form on the branch's code
 * (FW-117): replay-tests.mjs puts each old test into a throwaway worktree of HEAD, runs it
 * through pipeline/unit.sh with TROPIS_TEST_FILE, and says whether it fails, as it must,
 * or passes, leaving the plan's checkout as it found it.
 *
 * Each case builds a temporary git repository whose origin is a local bare repository.
 * Its unit stage runs the selected file as a shell script, so nothing in the stage reads
 * the test; the old test checks a value the branch changes.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, '../scripts/replay-tests.mjs');
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
delete ENV.TROPIS_TEST_FILE;
delete ENV.TROPIS_TEST_TITLES;
delete ENV.TROPIS_PACKAGES_READY;

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'replay-tests-test-'));
  roots.push(dir);
  return dir;
};

const git = (cwd, args) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

function write(root, rel, text) {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, text);
}

const OLD_TEST = 'test "$(cat src/value.txt)" = 1 || { echo "expected 1, got $(cat src/value.txt)"; exit 1; }\n';
const NEW_TEST = 'test "$(cat src/value.txt)" = 2 || { echo "expected 2, got $(cat src/value.txt)"; exit 1; }\n';
const PLAN = 'docs/plans/plan.md';
const ROW = '| `tests/value.test.sh` | **changes** — stops holding: the value is 1; allowed by: criterion 1 |';

const plan = (row) => [
  '# A plan', '', '## File Structure', '', '| File | Change |', '|---|---|',
  '| `src/value.txt` | the value |', row, '',
].join('\n');

/**
 * A clone whose origin/main has the value 1 and a test expecting it, and whose branch
 * commits `branch`'s files over it. The unit stage touches $MARKER, then runs the file.
 */
function repo({ branch = {}, unit = true } = {}) {
  const dir = scratch();
  const bare = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare]);
  const work = join(dir, 'work');
  git(dir, ['clone', '-q', bare, work]);
  git(work, ['checkout', '-q', '-b', 'main']);
  git(work, ['config', 'user.name', 'Test']);
  git(work, ['config', 'user.email', 'test@example.com']);
  if (unit) write(work, 'pipeline/unit.sh', 'touch "$MARKER"\nbash "$TROPIS_TEST_FILE"\n');
  write(work, 'src/value.txt', '1\n');
  write(work, 'tests/value.test.sh', OLD_TEST);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'base']);
  git(work, ['push', '-q', 'origin', 'main']);
  git(work, ['fetch', '-q', 'origin']);
  git(work, ['checkout', '-q', '-b', 'plan/x']);
  const files = {
    'src/value.txt': '2\n', 'tests/value.test.sh': NEW_TEST, [PLAN]: plan(ROW), ...branch,
  };
  for (const [rel, text] of Object.entries(files)) write(work, rel, text);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'branch']);
  const tmp = join(dir, 'tmp');
  mkdirSync(tmp);
  return { dir, work, tmp, marker: join(dir, 'unit-ran.marker') };
}

const run = (r, args = [PLAN]) => spawnSync(process.execPath, [script, ...args], {
  cwd: r.work, encoding: 'utf8', env: { ...ENV, TMPDIR: r.tmp, MARKER: r.marker },
});

/** Everything about the checkout a run must not change. */
const state = (r, file) => ({
  status: git(r.work, ['status', '--porcelain']),
  head: git(r.work, ['rev-parse', 'HEAD']),
  branches: git(r.work, ['branch', '--list']),
  stash: git(r.work, ['stash', 'list']),
  worktrees: git(r.work, ['worktree', 'list', '--porcelain']),
  file: readFileSync(join(r.work, file), 'utf8'),
});

/** Leaves a tracked file modified and an untracked file present. */
function dirty(r) {
  write(r.work, 'src/other.txt', 'untracked\n');
  write(r.work, PLAN, `${plan(ROW)}\nan uncommitted line\n`);
}

describe('replay-tests.mjs', () => {
  // covers unit: a-changed-test-is-replayed#1
  it('reports an old test that fails on the new code, with the runner\'s output', () => {
    const r = repo();
    const result = run(r);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('expected 1, got 2');
    expect(result.stdout).toContain('replay `tests/value.test.sh`: fails — its main-branch version fails on this branch\'s code (exit 1)');
    expect(result.stdout).toMatch(/\nreplay of docs\/plans\/plan\.md at [0-9a-f]+:\nreplay `tests\/value\.test\.sh`: fails/);
  });

  // covers unit: a-changed-test-is-replayed#1
  it('reports an old test that still passes, and exits 1', () => {
    const r = repo({ branch: { 'src/value.txt': '1\n', 'tests/value.test.sh': 'test -f src/value.txt\n' } });
    const result = run(r);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('replay `tests/value.test.sh`: passes — its main-branch version passes on this branch\'s code; correct the plan or the test');
  });

  // covers unit: a-changed-test-is-replayed#1
  it('replays nothing when the plan marks no test changes', () => {
    const r = repo({ branch: { [PLAN]: plan('| `tests/value.test.sh` | **adapts** — a new case |') } });
    const result = run(r);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('replay: the plan marks no test **changes**; nothing to replay');
    expect(existsSync(r.marker)).toBe(false);
  });

  // covers unit: a-changed-test-is-replayed#1
  it('refuses a changes path that is not on the main branch, and runs nothing', () => {
    const r = repo({ branch: { [PLAN]: plan('| `tests/new.test.sh` | **changes** — stops holding: x; allowed by: criterion 1 |') } });
    const result = run(r);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('replay-tests: `tests/new.test.sh` is marked **changes** but is not on the main branch');
    expect(existsSync(r.marker)).toBe(false);
  });

  // covers unit: a-changed-test-is-replayed#1
  it('refuses a HEAD with no unit stage', () => {
    const r = repo({ unit: false });
    const result = run(r);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('replay-tests: HEAD has no pipeline/unit.sh, so there is no unit stage to replay a test through');
    expect(existsSync(r.marker)).toBe(false);
  });

  // covers unit: a-changed-test-is-replayed#1
  it('refuses no plan, two plans, and an unreadable plan with exit 2', () => {
    const r = repo();
    for (const args of [[], [PLAN, PLAN], ['docs/plans/missing.md']]) {
      const result = run(r, args);
      expect(result.status).toBe(2);
      expect(result.stderr).not.toBe('');
    }
    expect(existsSync(r.marker)).toBe(false);
  });

  // covers unit: a-changed-test-is-replayed#2
  it('leaves the checkout as it found it, and warns that uncommitted changes are not replayed', () => {
    const r = repo();
    dirty(r);
    const before = state(r, PLAN);
    const result = run(r);
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('uncommitted changes');
    expect(state(r, PLAN)).toEqual(before);
    expect(readdirSync(r.tmp)).toEqual([]);
  });

  // covers unit: a-changed-test-is-replayed#2
  it.each([
    ['whose stage fails', { 'pipeline/unit.sh': 'touch "$MARKER"\nexit 7\n' }, 0, 'fails'],
    ['whose old test passes', { 'src/value.txt': '1\n', 'tests/value.test.sh': 'true\n' }, 1, 'passes'],
  ])('leaves the checkout as it found it after a run %s', (_, branch, exit, result) => {
    const r = repo({ branch });
    dirty(r);
    const before = state(r, PLAN);
    const ran = run(r);
    expect(ran.stdout).toContain(`replay \`tests/value.test.sh\`: ${result}`);
    expect(ran.status).toBe(exit);
    expect(state(r, PLAN)).toEqual(before);
    expect(readdirSync(r.tmp)).toEqual([]);
  });
});
