// Level: unit
/**
 * The dispatch command and the isolation helper, run as a set-up project runs them.
 *
 * Each case builds a throwaway repository laid out as set-up-project.sh lays one out —
 * the shipped scripts in .tropis/scripts/, the hook wiring in .claude/, all committed —
 * so nothing here touches a real repository.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync, rmSync,
  realpathSync, chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// A namespace, so the file still loads while these are not yet exported.
import * as models from '../scripts/included-models.js';

// A developer's own TROPIS_SUBSCRIPTIONS would answer the cases that expect no record,
// so every run here gets an environment without it.
const CHILD_ENV = { ...process.env };
delete CHILD_ENV.TROPIS_SUBSCRIPTIONS;

const here = dirname(fileURLToPath(import.meta.url));
const blueprint = resolve(here, '..');
const PLAN = 'docs/superpowers/plans/2026-01-01-example.md';

const plan = (rows, header = '') => `# Example plan

**Model tier: small.** Everything is specified.

**Merge authority: parent review.** Somebody else merges.
${header ? `\n${header}\n` : ''}
## Delivers

None.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
${rows.join('\n')}

## Global Constraints

None.

## Traps

None.
`;

// Built from parts, so the literal command appears nowhere outside a plan's Repositories
// table.
const W = 'worktree';
const isolation = (dir) => `\`git ${W} add ../${dir} -b plan/example\``;

const PROJECT_ONLY = [
  `| project (\`example-project\`) | execute here | ${isolation('example-project-wt')} |`,
];

const BOTH = [
  PROJECT_ONLY[0],
  `| other (\`example-other\`) | execute here too | ${isolation('example-other-wt')} |`,
];

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
}

function repo(dir) {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 't@t');
  git(dir, 'config', 'user.name', 't');
  writeFileSync(join(dir, 'README.md'), 'x\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'seed');
}

const lines = (file) => readFileSync(join(blueprint, 'scripts', file), 'utf8').split('\n').filter(Boolean);

/** One repository laid out as the setup lays it out, all committed. */
function project(planText) {
  const parent = mkdtempSync(join(tmpdir(), 'dispatch-'));
  const root = join(parent, 'example-project');
  const fw = join(root, '.tropis');
  mkdirSync(join(fw, 'scripts'), { recursive: true });
  mkdirSync(join(fw, 'hooks'), { recursive: true });
  mkdirSync(join(root, '.claude/framework'), { recursive: true });
  mkdirSync(join(root, 'docs/superpowers/plans'), { recursive: true });
  mkdirSync(join(root, 'src'), { recursive: true });
  for (const f of lines('installed-scripts.txt')) {
    copyFileSync(join(blueprint, 'scripts', f), join(fw, 'scripts', f));
  }
  copyFileSync(join(blueprint, 'scripts/hook-reply.sh'), join(fw, 'hooks/hook-reply.sh'));
  writeFileSync(join(fw, 'package.json'), '{"type":"module"}\n');
  copyFileSync(join(blueprint, 'framework/included-models.md'), join(root, '.claude/framework/included-models.md'));
  copyFileSync(join(blueprint, 'templates/settings.json'), join(root, '.claude/settings.json'));
  writeFileSync(join(root, 'src/app.js'), 'console.log(1);\n');
  writeFileSync(join(root, PLAN), planText);
  repo(root);
  return { parent, root, fw };
}

function run(cwd, cmd, args) {
  return spawnSync(cmd, args, { cwd, encoding: 'utf8', env: CHILD_ENV });
}

/** The repository a worktree belongs to, physically resolved. */
function owner(worktree) {
  const common = run(worktree, 'git', ['rev-parse', '--git-common-dir']).stdout.trim();
  return realpathSync(resolve(worktree, common));
}

describe('dispatch command', () => {
  it('prints a thin prompt that points at the plan, from the root and from .tropis/', () => {
    const { parent, root, fw } = project(plan(PROJECT_ONLY));
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout.startsWith('**Requires:**  · **Merge:** parent review\n**Model:** ')).toBe(true);
      expect(r.stdout).not.toContain('**Tier:**');
      expect(r.stdout).not.toContain('Picks today');
      expect(r.stdout).not.toContain('Last verified');
      expect(r.stdout).not.toContain('**Use:**');
      expect(r.stdout).toContain(`bash .tropis/scripts/isolate-for-plan.sh ${PLAN}`);
      // No worktree setup file: the framework's install alone, as before.
      expect(r.stdout).toContain('In each worktree it creates that has a .tropis/ folder, before running anything else:\n  npm --prefix .tropis ci\n');
      expect(r.stdout).toContain('Do not run them yourself');
      expect(r.stdout).toContain('Read the whole plan before starting');
      // Points at the plan; does not restate it.
      expect(r.stdout).not.toContain('## Traps');
      // `npm --prefix .tropis run dispatch` runs it with .tropis/ as the working
      // directory.
      const fromFw = run(fw, 'node', ['scripts/dispatch.mjs', PLAN]);
      expect(fromFw.status).toBe(0);
      expect(fromFw.stdout).toBe(r.stdout);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('refuses a plan that lists an existing test unmarked, and accepts it marked adapts', () => {
    const table = (change) => `\n## File Structure\n\n| File | Change |\n|---|---|\n| \`src/thing.test.js\` | ${change} |\n`;
    const { parent, root } = project(plan(PROJECT_ONLY) + table('a case added'));
    try {
      writeFileSync(join(root, 'src/thing.test.js'), 'x\n');
      git(root, 'add', '.');
      git(root, 'commit', '-qm', 'a test');
      const remote = join(parent, 'remote.git');
      git(parent, 'clone', '-q', '--bare', root, remote);
      git(root, 'remote', 'add', 'origin', remote);
      git(root, 'fetch', '-q', 'origin');
      const refused = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(refused.status).toBe(1);
      expect(refused.stdout).toBe('');
      expect(refused.stderr).toContain('src/thing.test.js');
      expect(refused.stderr).toContain('**adapts**');
      writeFileSync(join(root, PLAN), plan(PROJECT_ONLY) + table('**adapts** — a case added'));
      const accepted = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(accepted.status).toBe(0);
      expect(accepted.stdout).toContain(`bash .tropis/scripts/isolate-for-plan.sh ${PLAN}`);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('prints nothing to paste and names each problem when the plan is not dispatchable', () => {
    const broken = plan(PROJECT_ONLY).replace('## Traps\n\nNone.\n', '');
    const { parent, root } = project(broken);
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toContain('Missing heading: Traps');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  // covers integration: framework-supports-claude-code-only#1
  it('refuses a plan that lists an additions file without the generated rule, in any project', () => {
    const unpaired = `${plan(PROJECT_ONLY)}\n## File Structure\n\n| File | Change |\n|---|---|\n| \`.claude/rule-additions/tests.md\` | One bullet |\n`;
    const { parent, root } = project(unpaired);
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toBe('.claude/rule-additions/tests.md is projected to .claude/rules/tests.md, which is not in the File Structure table\n');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("accepts a plan that lists a project's own rule alone, from which nothing is written", () => {
    const listed = `${plan(PROJECT_ONLY)}\n## File Structure\n\n| File | Change |\n|---|---|\n| \`.claude/rules/tests.md\` | One bullet |\n`;
    const { parent, root } = project(listed);
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('accepts a plan that lists a file under a top-level rules/ folder alone', () => {
    const listed = `${plan(PROJECT_ONLY)}\n## File Structure\n\n| File | Change |\n|---|---|\n| \`rules/tests.md\` | One bullet |\n`;
    const { parent, root } = project(listed);
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  // covers integration: framework-supports-claude-code-only#1
  it('refuses a plan that lists a shipped text without the file written from it', () => {
    const unpaired = `${plan(PROJECT_ONLY)}\n## File Structure\n\n| File | Change |\n|---|---|\n| \`.tropis/rules/tests.md\` | One bullet |\n`;
    const { parent, root } = project(unpaired);
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toBe('.tropis/rules/tests.md is projected to .claude/rules/tests.md, which is not in the File Structure table\n');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('reads a wrapped Requires field whole', () => {
    const { parent, root } = project(plan(PROJECT_ONLY, '**Requires:** the developer at the\napplication for Task 4.'));
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('**Requires:** the developer at the application for Task 4.');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('reads a Requires field whose bold spans the colon', () => {
    const { parent, root } = project(plan(PROJECT_ONLY, '**Requires: the developer for Task 4.**'));
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('**Requires:** the developer for Task 4.');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('refuses a header field that reads empty, naming its line', () => {
    const text = plan(PROJECT_ONLY, '**Requires:**');
    const line = text.split('\n').findIndex((l) => l === '**Requires:**') + 1;
    const { parent, root } = project(text);
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toContain(`Header field "Requires" on line ${line} reads empty`);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('tells the executor to attach every other checkout it isolates in', () => {
    const { parent, root } = project(plan(BOTH));
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      const at = r.stdout.indexOf('Before isolating: ');
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(r.stdout.indexOf('Isolate (from'));
      const paragraph = r.stdout.slice(at, r.stdout.indexOf('Isolate (from'));
      expect(paragraph).toContain('clone it beside this one under exactly this directory name:\n  - example-other\n');
      expect(paragraph).not.toContain('example-project');
      // The prompt states a capability, never a vendor.
      expect(paragraph).not.toMatch(/claude|cursor|codex|copilot|github|anthropic|openai/i);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('prints no attach step for one checkout', () => {
    const doNotEdit = '| other (`example-other`) | do not edit | |';
    for (const rows of [PROJECT_ONLY, [...PROJECT_ONLY, doNotEdit]]) {
      const { parent, root } = project(plan(rows));
      try {
        const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
        expect(r.status).toBe(0);
        expect(r.stdout).not.toContain('Before isolating');
      } finally {
        rmSync(parent, { recursive: true, force: true });
      }
    }
  });

  it('reminds the executor to verify every checkout it edits', () => {
    const { parent, root } = project(plan(BOTH));
    try {
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.stdout).toContain('Verify in EACH execute-here checkout');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("prints the project's own worktree setup, in order, in place of the framework install", () => {
    const { parent, root } = project(plan(PROJECT_ONLY));
    try {
      mkdirSync(join(root, '.tropis'), { recursive: true });
      writeFileSync(
        join(root, '.tropis/worktree-setup.txt'),
        '# Before the suite can run\ngit submodule update --init --recursive\n\nnpm ci\nnpm --prefix .tropis ci\n',
      );
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain(
        'Before running anything else, set up each worktree it creates:\n'
        + '  In project (`example-project`):\n'
        + '    git submodule update --init --recursive\n'
        + '    npm ci\n'
        + '    npm --prefix .tropis ci\n',
      );
      expect(r.stdout).not.toContain('In each worktree it creates that has a .tropis/ folder');
      expect(r.stdout).not.toContain('Before the suite can run');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('reads each checkout its own setup, the old .claude/ place for a sibling on an older release, and gives one without a file the framework install', () => {
    const { parent, root } = project(plan(BOTH));
    const other = join(parent, 'example-other');
    repo(other);
    try {
      mkdirSync(join(other, '.claude'), { recursive: true });
      writeFileSync(join(other, '.claude/worktree-setup.txt'), 'npm ci\n');
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain(
        '  In project (`example-project`), if it has a .tropis/ folder:\n'
        + '    npm --prefix .tropis ci\n'
        + '  In other (`example-other`):\n'
        + '    npm ci\n',
      );
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });
});

describe('the plan check, for a plan nobody dispatches', () => {
  const table = (...rows) => `\n## File Structure\n\n| File | Change |\n|---|---|\n${rows.join('\n')}\n`;
  const check = (root, ...more) => run(root, 'node', ['.tropis/scripts/dispatch.mjs', '--check', PLAN, ...more]);
  const withOrigin = ({ parent, root }) => {
    writeFileSync(join(root, 'src/thing.test.js'), 'x\n');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'a test');
    const remote = join(parent, 'remote.git');
    git(parent, 'clone', '-q', '--bare', root, remote);
    git(root, 'remote', 'add', 'origin', remote);
    git(root, 'fetch', '-q', 'origin');
  };

  // covers integration: sessions-build-what-they-plan#3
  it('passes a sound plan and prints no prompt, with no list of models', () => {
    const p = project(plan(PROJECT_ONLY) + table('| `src/thing.test.js` | **adapts** — a case added |'));
    try {
      withOrigin(p);
      rmSync(join(p.root, '.claude/framework/included-models.md'));
      const r = check(p.root);
      expect(r.stderr).toBe('');
      expect(r.stdout).toBe(`The plan passes: ${PLAN}\n`);
      expect(r.status).toBe(0);
    } finally {
      rmSync(p.parent, { recursive: true, force: true });
    }
  });

  // covers integration: sessions-build-what-they-plan#3
  it('names every problem at once, as a dispatch does', () => {
    const broken = plan(PROJECT_ONLY).replace('## Traps\n\nNone.\n', '')
      + table('| `src/thing.test.js` | a case added |', '| `.tropis/rules/tests.md` | a bullet |');
    const p = project(broken);
    try {
      withOrigin(p);
      const r = check(p.root);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      const said = r.stderr.trimEnd().split('\n');
      expect(said).toHaveLength(3);
      expect(said[0]).toBe('Missing heading: Traps');
      expect(said[1]).toContain('`src/thing.test.js` is a test on the main branch');
      expect(said[2]).toContain('.tropis/rules/tests.md is projected to .claude/rules/tests.md');
      expect(run(p.root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]).stderr).toBe(r.stderr);
    } finally {
      rmSync(p.parent, { recursive: true, force: true });
    }
  });

  // covers integration: sessions-build-what-they-plan#3
  it('says which check could not run where the main branch cannot be read', () => {
    const p = project(plan(PROJECT_ONLY) + table('| `src/thing.test.js` | a case added |'));
    try {
      const r = check(p.root);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain(`The plan passes: ${PLAN}\n`);
      expect(r.stdout).toContain('Not checked: whether it lists an existing test unmarked');
    } finally {
      rmSync(p.parent, { recursive: true, force: true });
    }
  });

  it('takes a plan and nothing else', () => {
    const p = project(plan(PROJECT_ONLY));
    try {
      for (const args of [['--check'], ['--check', PLAN, '--model', 'opus'], ['--check', '--check', PLAN], ['--check', '--models']]) {
        const r = run(p.root, 'node', ['.tropis/scripts/dispatch.mjs', ...args]);
        expect(r.status).toBe(1);
        expect(r.stdout).toBe('');
        expect(r.stderr).toContain('--check <plan-path>');
      }
    } finally {
      rmSync(p.parent, { recursive: true, force: true });
    }
  });
});

describe('worktree setup in both places', () => {
  it('prints the .tropis/ setup when a checkout holds both', () => {
    const { parent, root } = project(plan(PROJECT_ONLY));
    try {
      mkdirSync(join(root, '.tropis'), { recursive: true });
      mkdirSync(join(root, '.claude'), { recursive: true });
      writeFileSync(join(root, '.tropis/worktree-setup.txt'), 'npm run new-setup\n');
      writeFileSync(join(root, '.claude/worktree-setup.txt'), 'npm run old-setup\n');
      const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('    npm run new-setup\n');
      expect(r.stdout).not.toContain('old-setup');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });
});

describe('isolation helper', () => {
  it('isolates from a subdirectory, and the worktree carries the framework', () => {
    const { parent, root } = project(plan(PROJECT_ONLY));
    try {
      const r = run(join(root, 'src'), 'bash', ['../.tropis/scripts/isolate-for-plan.sh', PLAN]);
      expect(r.status).toBe(0);
      const wt = join(parent, 'example-project-wt');
      expect(owner(wt)).toBe(realpathSync(join(root, '.git')));
      // Committed, so it arrives with the worktree — no overlay to set up.
      expect(existsSync(join(wt, '.claude/settings.json'))).toBe(true);
      expect(existsSync(join(wt, '.tropis/hooks/hook-reply.sh'))).toBe(true);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('puts each worktree in the repository its row names', () => {
    const { parent, root } = project(plan(BOTH));
    const other = join(parent, 'example-other');
    repo(other);
    try {
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', PLAN]);
      expect(r.status).toBe(0);
      expect(owner(join(parent, 'example-project-wt'))).toBe(realpathSync(join(root, '.git')));
      expect(owner(join(parent, 'example-other-wt'))).toBe(realpathSync(join(other, '.git')));
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('names a checkout it cannot find, and creates nothing', () => {
    const rows = [
      PROJECT_ONLY[0],
      `| other (\`missing-checkout\`) | execute here too | ${isolation('missing-wt')} |`,
    ];
    const { parent, root } = project(plan(rows));
    try {
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', PLAN]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('missing-checkout');
      // Not even the row it could have satisfied: a plan that cannot be isolated
      // correctly must not be half-isolated.
      expect(existsSync(join(parent, 'example-project-wt'))).toBe(false);
      expect(existsSync(join(parent, 'missing-wt'))).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('says the main branch is red before it creates the worktree, and still creates it', () => {
    const { parent, root } = project(plan(PROJECT_ONLY));
    try {
      git(root, 'remote', 'add', 'origin', 'https://github.com/acme/example.git');
      // A stub gh first on PATH: nothing here reaches GitHub.
      const bin = join(parent, 'bin');
      mkdirSync(bin);
      writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash
case "$1 $2" in
  "api repos/{owner}/{repo}") echo '{"default_branch":"main"}' ;;
  "run list") echo '[{"status":"completed","conclusion":"failure","headSha":"bad0000aaaa","url":"https://github.com/acme/example/actions/runs/1","createdAt":"2026-10-31T11:00:00Z","displayTitle":"break it"}]' ;;
  *) echo "stub gh: unexpected call: $*" >&2; exit 99 ;;
esac
`);
      chmodSync(join(bin, 'gh'), 0o755);
      const r = spawnSync('bash', ['.tropis/scripts/isolate-for-plan.sh', PLAN], {
        cwd: root,
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
        encoding: 'utf8',
      });
      expect(r.status).toBe(0);
      const out = r.stdout.split('\n');
      expect(out[0]).toBe(
        'Main branch: red — the pipeline failed on bad0000 (break it). Run: https://github.com/acme/example/actions/runs/1',
      );
      expect(out[1]).toMatch(/^isolated in /);
      expect(owner(join(parent, 'example-project-wt'))).toBe(realpathSync(join(root, '.git')));
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('says it could not tell where there is no origin, and still creates the worktree', () => {
    const { parent, root } = project(plan(PROJECT_ONLY));
    try {
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', PLAN]);
      expect(r.status).toBe(0);
      const out = r.stdout.split('\n');
      expect(out[0]).toBe('Main branch: could not tell — no remote named origin.');
      expect(out[1]).toMatch(/^isolated in /);
      expect(owner(join(parent, 'example-project-wt'))).toBe(realpathSync(join(root, '.git')));
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('refuses a base that does not hold the plan, and creates nothing', () => {
    const { parent, root } = project(plan(PROJECT_ONLY));
    try {
      const uncommitted = 'docs/superpowers/plans/2026-01-02-uncommitted.md';
      writeFileSync(join(root, uncommitted), plan(PROJECT_ONLY));
      const short = run(root, 'git', ['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', uncommitted]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(uncommitted);
      expect(r.stderr).toContain('example-project');
      expect(r.stderr).toContain(short);
      expect(existsSync(join(parent, 'example-project-wt'))).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  /** A project whose origin is a bare clone of it, fetched. */
  function withOrigin() {
    const made = project(plan(PROJECT_ONLY));
    const remote = join(made.parent, 'remote.git');
    git(made.parent, 'clone', '-q', '--bare', made.root, remote);
    git(made.root, 'remote', 'add', 'origin', remote);
    git(made.root, 'fetch', '-q', 'origin');
    return made;
  }

  it("notes a base that is not on the remote's main branch, and still isolates", () => {
    const { parent, root } = withOrigin();
    try {
      writeFileSync(join(root, 'src/app.js'), 'console.log(2);\n');
      git(root, 'commit', '-qam', 'ahead of origin');
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain("is not on origin/main, where the plan's review record is read from");
      expect(existsSync(join(parent, 'example-project-wt'))).toBe(true);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("isolates a base that holds the plan and is on the remote's main branch, with no note", () => {
    const { parent, root } = withOrigin();
    try {
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', PLAN]);
      expect(r.status).toBe(0);
      expect(r.stdout).not.toContain('Note:');
      expect(existsSync(join(parent, 'example-project-wt'))).toBe(true);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  const LATE = 'docs/superpowers/plans/2026-01-03-late.md';
  const fromOrigin = (dir) => `| project (\`example-project\`) | execute here | \`git ${W} add ../${dir} -b plan/example origin/main\` |`;

  /** withOrigin, plus a plan that reached origin's main branch after this checkout last fetched. */
  function withLatePlan() {
    const made = withOrigin();
    const other = join(made.parent, 'other-clone');
    git(made.parent, 'clone', '-q', join(made.parent, 'remote.git'), other);
    git(other, 'config', 'user.email', 't@t');
    git(other, 'config', 'user.name', 't');
    writeFileSync(join(other, LATE), plan([fromOrigin('example-project-wt')]));
    git(other, 'add', '.');
    git(other, 'commit', '-qm', 'a plan lands on main');
    git(other, 'push', '-q', 'origin', 'main');
    return made;
  }

  it('reads a plan the working tree lacks from the remote\'s main branch, and isolates', () => {
    const { parent, root } = withLatePlan();
    try {
      expect(existsSync(join(root, LATE))).toBe(false);
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', LATE]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain(`Read ${LATE} from origin/main at `);
      expect(r.stdout).toContain("this checkout's working tree does not have it");
      expect(existsSync(join(parent, 'example-project-wt', LATE))).toBe(true);
      expect(existsSync(join(root, LATE))).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("reads the working tree's plan when it has one, and fetches nothing", () => {
    const { parent, root } = withLatePlan();
    try {
      writeFileSync(join(root, LATE), plan([fromOrigin('example-project-local')]));
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', LATE]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`${LATE} is not committed in`);
      expect(r.stdout).not.toContain('Read ');
      expect(existsSync(join(parent, 'example-project-local'))).toBe(false);
      expect(existsSync(join(parent, 'example-project-wt'))).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('names both places it looked when neither has the plan, and creates nothing', () => {
    const { parent, root } = withOrigin();
    try {
      const nowhere = 'docs/superpowers/plans/2026-01-04-nowhere.md';
      const r = run(root, 'bash', ['.tropis/scripts/isolate-for-plan.sh', nowhere]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`cannot read ${nowhere}`);
      expect(r.stderr).toContain("not in this checkout's working tree (");
      expect(r.stderr).toContain('in origin/main at ');
      expect(r.stderr).toContain('fetched just now');
      expect(existsSync(join(parent, 'example-project-wt'))).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });
});

// Invented models and subscriptions: nothing here is anyone's real plan.
const LIST = `# Included models

| Model | Command-line name | Included on |
|---|---|---|
| Alder 3 | Claude Code: alder-3 | Claude Code: Gold (up to half the weekly limit, then extra) |
| Birch 2 | Claude Code: birch-2; Cursor: birch-2-fast | Claude Code: Silver, Gold; Cursor: Plus |
| Cedar 1 | Cursor: none | Claude Code: Bronze, Silver, Gold |
`;

describe('dispatch checks a model, it does not choose one', () => {
  /** A project with the invented list (or none) and, when given, a subscriptions record. */
  function withList(list, record, text = plan(PROJECT_ONLY)) {
    const p = project(text);
    const at = join(p.root, '.claude/framework/included-models.md');
    if (list === null) rmSync(at);
    else writeFileSync(at, list);
    if (record !== undefined) {
      mkdirSync(join(p.root, '.git/tropis'), { recursive: true });
      writeFileSync(join(p.root, '.git/tropis/subscriptions.txt'), record);
    }
    return p;
  }
  const dispatch = (p, ...args) => run(p.root, 'node', ['.tropis/scripts/dispatch.mjs', ...args]);
  const runIn = (p, env, ...args) => spawnSync('node', ['.tropis/scripts/dispatch.mjs', ...args], {
    cwd: p.root, encoding: 'utf8', env: { ...CHILD_ENV, ...env },
  });
  const cleanUp = (p) => rmSync(p.parent, { recursive: true, force: true });
  const INCLUDED = "Models the developer's subscriptions include, most capable first:\n"
    + '- Birch 2 (birch-2), in Claude Code\n- Cedar 1, in Claude Code\n';
  const NOT_RECORDED = 'which subscriptions the developer holds is not recorded on this machine. Ask them, then run node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>", or set TROPIS_SUBSCRIPTIONS.';

  // covers integration: agents-choose-their-model-without-tiers#2
  it('--models lists the included models, most capable first', () => {
    const p = withList(LIST, 'Claude Code: Silver\nCursor: none\n');
    try {
      const r = dispatch(p, '--models');
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(INCLUDED);
      expect(r.stderr).toBe('');
    } finally { cleanUp(p); }
  });

  // covers integration: agents-choose-their-model-without-tiers#2
  it.each([
    ['no list', null, 'Claude Code: Gold\n', 'this project has no list of included models (.claude/framework/included-models.md).'],
    ['a list with no table', '# Included models\n', 'Claude Code: Gold\n', 'this project has no list of included models (.claude/framework/included-models.md).'],
    ['no record', LIST, undefined, NOT_RECORDED],
    ['no included model', LIST, 'Claude Code: Tin\n', 'the list includes no model for the recorded subscriptions, and a model that costs extra is not used (FW-053).'],
  ])('--models with %s says no model can be named, and why', (_name, list, record, reason) => {
    const p = withList(list, record);
    try {
      const r = dispatch(p, '--models');
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(`No model can be named: ${reason} Start agents on the tool's default model.\n`);
      const m = dispatch(p, '--model', 'Alder 3');
      expect(m.status).toBe(1);
      expect(m.stdout).toBe('');
      expect(m.stderr).toBe(`Refused: Alder 3 cannot be checked: ${reason}\n`);
    } finally { cleanUp(p); }
  });

  // covers integration: agents-choose-their-model-without-tiers#2
  it('--model accepts an included model by either name, in any case, and refuses one that would cost extra', () => {
    const p = withList(LIST, 'Claude Code: Silver\n');
    try {
      for (const name of ['Birch 2', 'BIRCH-2', 'birch-2-fast']) {
        const r = dispatch(p, '--model', name);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe('Birch 2 (birch-2), in Claude Code — included in the Silver subscription.\n');
      }
      for (const name of ['Alder 3', 'Elm 0']) {
        const r = dispatch(p, '--model', name);
        expect(r.status).toBe(1);
        expect(r.stdout).toBe('');
        expect(r.stderr).toBe(`Refused: ${name} is not a model the developer's subscriptions include, and a model that costs extra is not used (FW-053).\n${INCLUDED}`);
      }
    } finally { cleanUp(p); }
  });

  // covers integration: agents-choose-their-model-without-tiers#2
  it('names the subscription as the list writes it, without its note, and reads TROPIS_SUBSCRIPTIONS where no record exists', () => {
    const p = withList(LIST);
    try {
      const r = runIn(p, { TROPIS_SUBSCRIPTIONS: 'Claude Code: gold' }, '--model', 'alder-3');
      expect(r.stdout).toBe('Alder 3 (alder-3), in Claude Code — included in the Gold subscription.\n');
      expect(runIn(p, { TROPIS_SUBSCRIPTIONS: 'Cursor: Plus' }, '--models').stdout)
        .toBe("Models the developer's subscriptions include, most capable first:\n- Birch 2 (birch-2-fast), in Cursor\n");
    } finally { cleanUp(p); }
  });

  // covers integration: agents-choose-their-model-without-tiers#1
  it('refuses --tier, a --model with no name, and an unknown option, printing the usage', () => {
    const p = withList(LIST, 'Claude Code: Gold\n');
    try {
      for (const args of [['--tier', 'Large'], ['--tier'], ['--model'], [PLAN, '--model'], ['--models', 'x'], [PLAN, '--tier', 'Large'], []]) {
        const r = dispatch(p, ...args);
        expect(r.status).toBe(1);
        expect(r.stdout).toBe('');
        expect(r.stderr).toContain('usage: npm --prefix .tropis run dispatch -- <plan-path> [--model <name>]');
        expect(r.stderr).toContain('   or: node .tropis/scripts/dispatch.mjs --models');
      }
    } finally { cleanUp(p); }
  });

  // covers integration: agents-choose-their-model-without-tiers#1
  it('prints the model it was given in the prompt, in either order, and refuses the plan with a model not included', () => {
    const p = withList(LIST, 'Claude Code: Silver\n');
    try {
      const a = dispatch(p, PLAN, '--model', 'birch-2');
      const b = dispatch(p, '--model', 'birch-2', PLAN);
      expect(a.status).toBe(0);
      expect(a.stdout.split('\n').slice(0, 2)).toEqual([
        '**Requires:**  · **Merge:** parent review',
        '**Model:** Birch 2 (birch-2), in Claude Code — included in the Silver subscription.',
      ]);
      expect(a.stdout).toContain(`Execute ${PLAN} in`);
      expect(b.stdout).toBe(a.stdout);
      const refused = dispatch(p, PLAN, '--model', 'Alder 3');
      expect(refused.status).toBe(1);
      expect(refused.stdout).toBe('');
      expect(refused.stderr.startsWith('Refused: Alder 3 is not a model')).toBe(true);
    } finally { cleanUp(p); }
    const q = withList(LIST);
    try {
      const r = dispatch(q, PLAN, '--model', 'birch-2');
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toBe(`Refused: birch-2 cannot be checked: ${NOT_RECORDED}\n`);
    } finally { cleanUp(q); }
  });

  // covers integration: agents-choose-their-model-without-tiers#1
  it('without --model, the prompt lists the included models, or says the default and why', () => {
    const p = withList(LIST, 'Claude Code: Silver\n');
    try {
      const r = dispatch(p, PLAN);
      expect(r.status).toBe(0);
      expect(r.stdout.split('\n')[1]).toBe('**Model:** not chosen by the dispatcher. Included, most capable first: Birch 2 (birch-2), in Claude Code; Cedar 1, in Claude Code');
      expect(run(p.fw, 'node', ['scripts/dispatch.mjs', PLAN]).stdout).toBe(r.stdout);
    } finally { cleanUp(p); }
    const q = withList(null, 'Claude Code: Silver\n');
    try {
      expect(dispatch(q, PLAN).stdout.split('\n')[1])
        .toBe("**Model:** the tool's default — this project has no list of included models (.claude/framework/included-models.md).");
    } finally { cleanUp(q); }
  });

  // covers integration: agents-choose-their-model-without-tiers#1
  it('dispatches a plan with a Model tier, any or none, and ignores the field', () => {
    for (const text of [
      plan(PROJECT_ONLY),
      plan(PROJECT_ONLY).replace('**Model tier: small.**', '**Model tier: Huge.**'),
      plan(PROJECT_ONLY).replace('**Model tier: small.** Everything is specified.\n\n', ''),
    ]) {
      const p = withList(LIST, 'Claude Code: Silver\n', text);
      try {
        const r = dispatch(p, PLAN);
        expect(r.stderr).toBe('');
        expect(r.status).toBe(0);
        expect(r.stdout).not.toMatch(/tier/i);
      } finally { cleanUp(p); }
    }
  });

  // covers integration: agents-choose-their-model-without-tiers#2
  it('records the subscriptions it is given, and then names the models they include', () => {
    const p = withList(LIST);
    try {
      const w = dispatch(p, '--subscriptions', 'Cursor: Plus', 'Claude Code: none');
      expect(w.status).toBe(0);
      expect(w.stdout).toBe('Subscriptions recorded for 2 tools, on this machine only.\n');
      const file = readFileSync(join(p.root, '.git/tropis/subscriptions.txt'), 'utf8');
      expect(file.startsWith('# Written by dispatch.mjs --subscriptions. Never committed.\n')).toBe(true);
      expect(dispatch(p, '--models').stdout)
        .toBe("Models the developer's subscriptions include, most capable first:\n- Birch 2 (birch-2-fast), in Cursor\n");
    } finally { cleanUp(p); }
  });

  it('refuses a malformed subscription and writes nothing', () => {
    const p = withList(LIST);
    try {
      const w = dispatch(p, '--subscriptions', 'Cursor');
      expect(w.status).toBe(1);
      expect(w.stderr).toContain('usage: node .tropis/scripts/dispatch.mjs --subscriptions');
      expect(existsSync(join(p.root, '.git/tropis/subscriptions.txt'))).toBe(false);
    } finally { cleanUp(p); }
  });
});

describe('the list of included models', () => {

  // covers unit: agents-choose-their-model-without-tiers#2
  it('parses the list in its own order, notes dropped', () => {
    const list = models.parseIncludedModels(LIST);
    expect(list.map((r) => r.model)).toEqual(['Alder 3', 'Birch 2', 'Cedar 1']);
    expect(list[0].included.get('claude code').values.map((v) => v.label)).toEqual(['Gold']);
    expect(list[1].names.get('cursor').values[0].label).toBe('birch-2-fast');
    expect(list[2].names.get('cursor').values).toEqual([]);
    expect(models.parseIncludedModels('# No table\n')).toBeNull();
    expect(models.parseIncludedModels(null)).toBeNull();
  });

  // covers unit: agents-choose-their-model-without-tiers#2
  it('says which models a record includes, most capable first, matching a subscription that carries a note', () => {
    const list = models.parseIncludedModels(LIST);
    expect(models.includedModels(list, 'Claude Code: gold\n')).toEqual([
      { model: 'Alder 3', tool: 'Claude Code', name: 'alder-3', subscription: 'Gold' },
      { model: 'Birch 2', tool: 'Claude Code', name: 'birch-2', subscription: 'Gold' },
      { model: 'Cedar 1', tool: 'Claude Code', name: null, subscription: 'Gold' },
    ]);
    expect(models.includedModels(list, '# mine\nClaude Code: Silver (yearly)\nCursor: none\n').map((m) => m.model))
      .toEqual(['Birch 2', 'Cedar 1']);
    expect(models.includedModels(list, 'Claude Code: none\nCursor: Plus\n'))
      .toEqual([{ model: 'Birch 2', tool: 'Cursor', name: 'birch-2-fast', subscription: 'Plus' }]);
    // In one tool, only the models it has a command-line name for.
    expect(models.includedModels(list, 'Claude Code: Bronze\nCursor: Plus\n', 'Claude Code').map((m) => m.model))
      .toEqual([]);
    expect(models.includedModels(list, 'Claude Code: Gold\n', 'Claude Code').map((m) => m.model))
      .toEqual(['Alder 3', 'Birch 2']);
  });

  // covers unit: agents-choose-their-model-without-tiers#2
  it('names the first reason no model can be named', () => {
    expect(models.modelChoice(null, 'Claude Code: Gold')).toEqual({ models: [], reason: models.NO_LIST });
    expect(models.modelChoice('# none\n', 'Claude Code: Gold').reason).toBe(models.NO_LIST);
    expect(models.modelChoice(LIST, null)).toEqual({ models: [], reason: models.NOT_RECORDED });
    expect(models.modelChoice(LIST, 'Claude Code: Tin\n').reason).toBe(models.NONE_INCLUDED);
    expect(models.modelChoice(LIST, 'Claude Code: Gold\n').reason).toBeNull();
    expect(models.NO_LIST).toBe('this project has no list of included models (.claude/framework/included-models.md).');
    expect(models.NOT_RECORDED).toBe('which subscriptions the developer holds is not recorded on this machine. Ask them, then run node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>", or set TROPIS_SUBSCRIPTIONS.');
    expect(models.NONE_INCLUDED).toBe('the list includes no model for the recorded subscriptions, and a model that costs extra is not used (FW-053).');
    expect(models.modelChoice(LIST, 'Cursor: Plus\n', 'Claude Code').reason)
      .toBe('which Claude Code subscription the developer holds is not recorded on this machine. Ask them, then run node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>", or set TROPIS_SUBSCRIPTIONS.');
    expect(models.modelChoice(LIST, 'Claude Code: Bronze\n', 'Claude Code').reason)
      .toBe('the list includes no model for the recorded Claude Code subscription, and a model that costs extra is not used (FW-053).');
  });

  // covers unit: agents-choose-their-model-without-tiers#2
  it('finds a model by either name, in any letter case, and checks it', () => {
    const list = models.parseIncludedModels(LIST);
    expect(models.findModel(list, 'birch 2').model).toBe('Birch 2');
    expect(models.findModel(list, 'BIRCH-2-FAST').model).toBe('Birch 2');
    expect(models.findModel(list, 'Alder-3').model).toBe('Alder 3');
    expect(models.findModel(list, 'Elm 0')).toBeNull();
    expect(models.findModel(list, 'none')).toBeNull();
    expect(models.modelLine({ model: 'Alder 3', tool: 'Claude Code', name: 'alder-3' })).toBe('Alder 3 (alder-3), in Claude Code');
    expect(models.modelLine({ model: 'Cedar 1', tool: 'Claude Code', name: null })).toBe('Cedar 1, in Claude Code');
    expect(models.checkModel(LIST, 'Claude Code: Silver', 'birch-2'))
      .toEqual({ ok: true, entry: { model: 'Birch 2', tool: 'Claude Code', name: 'birch-2', subscription: 'Silver' } });
    expect(models.checkModel(LIST, 'Claude Code: Silver', 'alder 3')).toMatchObject({ ok: false, reason: null });
    expect(models.checkModel(LIST, null, 'alder 3')).toMatchObject({ ok: false, reason: models.NOT_RECORDED });
  });

  // covers unit: agents-choose-their-model-without-tiers#2
  it('ships a list that parses, whose first row a subscription includes', () => {
    const shipped = readFileSync(join(blueprint, 'framework/included-models.md'), 'utf8');
    const list = models.parseIncludedModels(shipped);
    expect(list.length).toBeGreaterThan(0);
    expect([...list[0].included.values()].some(({ values }) => values.length > 0)).toBe(true);
    for (const row of list) expect([...row.names.values()].some(({ values }) => values.length > 0)).toBe(true);
    expect(shipped).not.toContain('Last verified');
  });
});

describe('the workflow chooses the model', () => {
  const read = (path) => readFileSync(join(blueprint, path), 'utf8');
  const flat = (text) => text.replace(/\s+/g, ' ');

  // covers unit: agents-choose-their-model-without-tiers#3
  it('carries the sentence every agent a session starts is chosen by', () => {
    const workflow = flat(read('framework/workflow.md'));
    expect(workflow).toContain(flat(`**Choose the model and effort that fit the work, from the models the developer's
subscriptions include: a smaller, faster one for mechanical work that follows an
explicit plan, and the most capable one for open-ended judgement, review and
planning.** This holds for every agent a session starts: a plan's executor, a subagent,
a reviewer, a probe, a sprint's team member.`));
    expect(workflow).toContain('`node .tropis/scripts/dispatch.mjs --models` lists the included models');
    expect(workflow).not.toMatch(/model tier/i);
  });

  // covers unit: agents-choose-their-model-without-tiers#3
  it('names no model of the list in the workflow, the rules or the commands', () => {
    const list = models.parseIncludedModels(read('framework/included-models.md'));
    const names = list.flatMap((row) => [row.model, ...[...row.names.values()].flatMap(({ values }) => values.map((v) => v.label))]);
    expect(names.length).toBeGreaterThan(0);
    for (const path of ['framework/workflow.md', 'framework/dispatch.md', 'rules/planning.md', 'commands/dispatch.md', 'commands/sprint.md']) {
      const text = flat(read(path)).toLowerCase();
      for (const name of names) expect([path, text.includes(name.toLowerCase())]).toEqual([path, false]);
    }
  });
});
