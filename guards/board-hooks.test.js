// Level: integration
/**
 * The backlog board keeps itself current through git hooks that the framework package's
 * install writes: the hooks after a commit, merge, checkout or rebase rebuild the page,
 * which is never committed, and no hook runs before a commit. These check the hooks do
 * their one job in the git operations that change the backlog (commit, checkout, merge,
 * rebase, a linked worktree), that none leaves the tree dirty, that the installer
 * removes the pre-commit hook an earlier release wrote, that it leaves a project's own
 * hooks and core.hooksPath alone, that it stays out of
 * a repository it merely sits inside, and that the wiring (the package's prepare script,
 * the installed-scripts list, the self-check's --ignore-scripts) is in place. A hook
 * that quietly does nothing would leave a stale board that looks current.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '..');
const scripts = join(src, 'scripts');

const PAGE_HOOKS = ['post-commit', 'post-merge', 'post-checkout', 'post-rewrite'];
const HOOKS = PAGE_HOOKS;
const PAGE_HOOK = `#!/bin/sh
# tropis-backlog-board: written by .tropis/scripts/install-board-hooks.mjs at each npm --prefix .tropis install.
# Rebuilds the backlog board's page, docs/backlog-board/index.html, from the backlog as checked out. Never fails or prints.
[ -d .tropis/node_modules ] || exit 0
node .tropis/scripts/build-backlog-board.mjs >/dev/null 2>&1
exit 0
`;
// The pre-commit hook an earlier release wrote, which rebuilt and staged the Markdown board.
const OLD_FILE_HOOK = `#!/bin/sh
# tropis-backlog-board: written by .tropis/scripts/install-board-hooks.mjs at each npm --prefix .tropis install.
# Rebuilds docs/backlog-board/BOARD.md from the working tree and stages it, so the commit carries it. Never fails or prints.
[ -d .tropis/node_modules ] || exit 0
node .tropis/scripts/build-backlog-board.mjs --file-only >/dev/null 2>&1 || exit 0
git add docs/backlog-board/BOARD.md >/dev/null 2>&1
exit 0
`;
const hookText = () => PAGE_HOOK;
const PAGE_LINE =
  '[ -d .tropis/node_modules ] && node .tropis/scripts/build-backlog-board.mjs >/dev/null 2>&1 || true';
const OLD_FILE_LINE =
  '[ -d .tropis/node_modules ] && node .tropis/scripts/build-backlog-board.mjs --file-only >/dev/null 2>&1 && git add docs/backlog-board/BOARD.md >/dev/null 2>&1 || true';
const DELETE_LINE =
  'Backlog board: your pre-commit hook still runs build-backlog-board.mjs --file-only. The Markdown board is no longer built, so that line can be deleted.';

const entry = (id, status = 'idea') => `- id: ${id}
  title: Title of ${id}
  status: ${status}
  type: feature
  layer: product
  value: Do this.
  acceptanceCriteria: []
  modules: []
  refs: []
`;
const BANDS = `base:
  band: B
  verdict: Later.
  seen:
    status: idea
    blockers: []
`;

const emptyConfig = join(mkdtempSync(join(tmpdir(), 'board-hooks-config-')), 'empty');
writeFileSync(emptyConfig, '');
const env = { ...process.env, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: '1' };

function run(cmd, args, cwd) {
  return spawnSync(cmd, args, { cwd, env, encoding: 'utf8' });
}
function git(cwd, ...args) {
  const r = run('git', args, cwd);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}
function link(dir) {
  symlinkSync(join(src, 'node_modules'), join(dir, '.tropis/node_modules'));
}
function fill(dir) {
  const fw = join(dir, '.tropis');
  mkdirSync(join(fw, 'scripts'), { recursive: true });
  mkdirSync(join(fw, 'templates'), { recursive: true });
  for (const f of [
    'build-backlog-board.mjs', 'load-yaml.mjs', 'next-work.js', 'board-bands.js', 'readme-freshness.js',
    'install-board-hooks.mjs', 'coverage.js', 'criteria-history.mjs', 'pipeline.mjs', 'stage-secrets.mjs', 'verification.js',
    'stale-checks.mjs', 'test-coverage.mjs',
  ]) {
    copyFileSync(join(scripts, f), join(fw, 'scripts', f));
  }
  copyFileSync(join(src, 'templates/backlog-board.html'), join(fw, 'templates/backlog-board.html'));
  writeFileSync(join(fw, 'package.json'), '{"type":"module"}\n');
  link(dir);
  writeFileSync(join(dir, '.gitignore'), 'docs/backlog-board/index.html\n.tropis/node_modules\n');
  writeFileSync(join(dir, 'feature-catalog.yaml'), entry('base'));
  mkdirSync(join(dir, 'docs/backlog-board'), { recursive: true });
  writeFileSync(join(dir, 'docs/backlog-board/bands.yaml'), BANDS);
}

const made = [];
function parent() {
  const p = mkdtempSync(join(tmpdir(), 'board-hooks-'));
  made.push(p);
  return p;
}
function project({ install = true } = {}) {
  const dir = join(parent(), 'proj');
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'user.email', 'test@example.com');
  fill(dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'initial');
  const out = install ? installer(dir) : null;
  return { dir, out };
}
function installer(dir) {
  return run('node', ['scripts/install-board-hooks.mjs'], join(dir, '.tropis'));
}
function hooksDir(dir) {
  return join(dir, '.git/hooks');
}
function page(dir) {
  return readFileSync(join(dir, 'docs/backlog-board/index.html'), 'utf8');
}
function catalogCommit(dir, ...ids) {
  const file = join(dir, 'feature-catalog.yaml');
  writeFileSync(file, readFileSync(file, 'utf8') + ids.map((i) => entry(i)).join(''));
  git(dir, 'add', 'feature-catalog.yaml');
  git(dir, 'commit', '-q', '-m', `add ${ids.join()}`);
}

afterAll(() => {
  for (const p of made) rmSync(p, { recursive: true, force: true });
  rmSync(dirname(emptyConfig), { recursive: true, force: true });
});

describe('backlog board hooks', () => {
  // covers unit: board-has-no-markdown-file#2
  it('install writes the four page hooks, executable, no pre-commit, and builds the page alone', () => {
    const { dir, out } = project();
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('Backlog board: rebuilds itself at each commit, merge, checkout and rebase.');
    expect(HOOKS).toEqual(['post-commit', 'post-merge', 'post-checkout', 'post-rewrite']);
    for (const h of HOOKS) {
      expect(readFileSync(join(hooksDir(dir), h), 'utf8')).toBe(hookText(h));
      expect(statSync(join(hooksDir(dir), h)).mode & 0o111).not.toBe(0);
    }
    expect(existsSync(join(hooksDir(dir), 'pre-commit'))).toBe(false);
    expect(page(dir)).toContain('base');
    expect(existsSync(join(dir, 'docs/backlog-board/BOARD.md'))).toBe(false);
  });

  // covers unit: board-has-no-markdown-file#1
  it('a commit that changes only the backlog carries the backlog alone, and leaves the tree clean', () => {
    const { dir } = project();
    catalogCommit(dir, 'fresh-entry');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean))
      .toEqual(['feature-catalog.yaml']);
    expect(existsSync(join(dir, 'docs/backlog-board/BOARD.md'))).toBe(false);
    expect(page(dir)).toContain('fresh-entry');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  // covers unit: board-has-no-markdown-file#2
  it('an install deletes the pre-commit hook an earlier release wrote', () => {
    const { dir } = project({ install: false });
    mkdirSync(hooksDir(dir), { recursive: true });
    writeFileSync(join(hooksDir(dir), 'pre-commit'), OLD_FILE_HOOK);
    chmodSync(join(hooksDir(dir), 'pre-commit'), 0o755);
    const out = installer(dir);
    expect(out.status).toBe(0);
    expect(existsSync(join(hooksDir(dir), 'pre-commit'))).toBe(false);
    for (const h of HOOKS) expect(readFileSync(join(hooksDir(dir), h), 'utf8')).toBe(PAGE_HOOK);
    expect(out.stdout).not.toContain('pre-commit');
  });

  // covers integration: board-is-a-markdown-file-on-main#7
  it('checkout, merge and rebase each bring the page to the catalog they leave, and change no tracked file', () => {
    const clean = () => expect(git(dir, 'status', '--porcelain')).toBe('');
    const { dir } = project();
    git(dir, 'checkout', '-q', '-b', 'side');
    catalogCommit(dir, 'side-entry');
    git(dir, 'checkout', '-q', 'main');
    expect(page(dir)).not.toContain('side-entry');
    clean();
    git(dir, 'checkout', '-q', 'side');
    expect(page(dir)).toContain('side-entry');

    git(dir, 'checkout', '-q', 'main');
    git(dir, 'merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    expect(page(dir)).toContain('side-entry');
    clean();

    git(dir, 'checkout', '-q', '-b', 'topic', 'HEAD~1');
    writeFileSync(join(dir, 'note.txt'), 'x');
    git(dir, 'add', 'note.txt');
    git(dir, 'commit', '-q', '-m', 'note');
    expect(page(dir)).not.toContain('side-entry');
    git(dir, 'rebase', '-q', 'main');
    expect(page(dir)).toContain('side-entry');
    clean();
  });

  it('a rebuild leaves the bands file byte-identical', () => {
    const { dir } = project();
    const before = readFileSync(join(dir, 'docs/backlog-board/bands.yaml'));
    catalogCommit(dir, 'another');
    expect(readFileSync(join(dir, 'docs/backlog-board/bands.yaml')).equals(before)).toBe(true);
  });

  it('every hook, run directly, exits 0 and prints nothing, with and without the tools installed', () => {
    const { dir } = project();
    for (const withTools of [true, false]) {
      if (!withTools) rmSync(join(dir, '.tropis/node_modules'));
      for (const h of HOOKS) {
        const r = run('sh', [join(hooksDir(dir), h)], dir);
        expect([h, r.status, r.stdout, r.stderr]).toEqual([h, 0, '', '']);
      }
    }
  });

  it('a hook of the project is left as it is, the others are written, and the line to add is printed', () => {
    const dir = join(parent(), 'proj');
    mkdirSync(dir);
    git(dir, 'init', '-q', '-b', 'main');
    fill(dir);
    mkdirSync(hooksDir(dir), { recursive: true });
    const own = '#!/bin/sh\necho mine\n';
    writeFileSync(join(hooksDir(dir), 'post-commit'), own);
    chmodSync(join(hooksDir(dir), 'post-commit'), 0o755);
    const out = installer(dir);
    expect(out.status).toBe(0);
    expect(readFileSync(join(hooksDir(dir), 'post-commit'), 'utf8')).toBe(own);
    for (const h of HOOKS.filter((x) => x !== 'post-commit')) {
      expect(readFileSync(join(hooksDir(dir), h), 'utf8')).toBe(hookText(h));
    }
    expect(out.stdout).toContain('left your post-commit hook as it is');
    expect(out.stdout).toContain(PAGE_LINE);
    expect(out.stdout).not.toContain('--file-only');
  });

  // covers unit: board-has-no-markdown-file#2
  it.each([
    ['without our old line, and says nothing of it', '#!/bin/sh\nexit 0\n', false],
    ['with our old line added by hand, and says that line can be deleted', `#!/bin/sh\n${OLD_FILE_LINE}\nexit 0\n`, true],
  ])('a pre-commit hook of the project is left as it is %s', (_label, own, told) => {
    const dir = join(parent(), 'proj');
    mkdirSync(dir);
    git(dir, 'init', '-q', '-b', 'main');
    fill(dir);
    mkdirSync(hooksDir(dir), { recursive: true });
    writeFileSync(join(hooksDir(dir), 'pre-commit'), own);
    chmodSync(join(hooksDir(dir), 'pre-commit'), 0o755);
    const out = installer(dir);
    expect(out.status).toBe(0);
    expect(readFileSync(join(hooksDir(dir), 'pre-commit'), 'utf8')).toBe(own);
    for (const h of PAGE_HOOKS) expect(readFileSync(join(hooksDir(dir), h), 'utf8')).toBe(PAGE_HOOK);
    if (told) expect(out.stdout).toContain(DELETE_LINE);
    else expect(out.stdout).not.toContain('pre-commit');
    expect(out.stdout).not.toContain(PAGE_LINE);
  });

  it('writes no hook where core.hooksPath is set, and prints the line to add', () => {
    const dir = join(parent(), 'proj');
    mkdirSync(dir);
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'core.hooksPath', 'my-hooks');
    fill(dir);
    mkdirSync(join(dir, 'my-hooks'));
    const out = installer(dir);
    expect(out.status).toBe(0);
    for (const h of HOOKS) {
      expect(existsSync(join(dir, 'my-hooks', h))).toBe(false);
      expect(existsSync(join(hooksDir(dir), h))).toBe(false);
    }
    expect(out.stdout).toContain('core.hooksPath is set');
    expect(out.stdout).toContain(PAGE_LINE);
    expect(out.stdout).not.toContain('--file-only');
    expect(out.stdout).not.toContain('BOARD.md');
    expect(existsSync(join(dir, 'my-hooks', 'pre-commit'))).toBe(false);
  });

  it('a second install changes nothing', () => {
    const { dir } = project();
    const before = HOOKS.map((h) => readFileSync(join(hooksDir(dir), h), 'utf8'));
    const again = installer(dir);
    expect(again.status).toBe(0);
    expect(HOOKS.map((h) => readFileSync(join(hooksDir(dir), h), 'utf8'))).toEqual(before);
  });

  it('a linked worktree uses the same hooks and rebuilds its own page', () => {
    const { dir } = project();
    const sibling = join(dirname(dir), 'linked');
    git(dir, 'worktree', 'add', '-q', sibling, '-b', 'wt');
    link(sibling);
    catalogCommit(sibling, 'in-worktree');
    expect(page(sibling)).toContain('in-worktree');
    expect(page(dir)).not.toContain('in-worktree');
  });

  it('a project folder inside a repository, not its top, gets no hook written there', () => {
    const outer = parent();
    git(outer, 'init', '-q', '-b', 'main');
    const dir = join(outer, 'sub');
    mkdirSync(dir);
    fill(dir);
    const out = installer(dir);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("is not the top of a git repository");
    for (const h of HOOKS) expect(existsSync(join(outer, '.git/hooks', h))).toBe(false);
  });

  it('the package, the installed-scripts list and the self-check carry the wiring', () => {
    const pkg = JSON.parse(readFileSync(join(src, 'templates/package.json'), 'utf8'));
    expect(pkg.scripts.prepare).toBe('node ./scripts/install-board-hooks.mjs');
    expect(readFileSync(join(scripts, 'installed-scripts.txt'), 'utf8').split('\n')).toContain('install-board-hooks.mjs');
    const line = readFileSync(join(scripts, 'check-blueprint.sh'), 'utf8')
      .split('\n').find((l) => l.includes('npm ci --prefix "$TOOLS"'));
    expect(line).toContain('--ignore-scripts');
  });
});
