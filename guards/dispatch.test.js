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
  realpathSync, chmodSync, readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// A namespace, so the file still loads while a name is not yet exported.
import * as binding from '../scripts/plan-binding.js';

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
  copyFileSync(join(blueprint, 'templates/settings.json'), join(root, '.claude/settings.json'));
  writeFileSync(join(root, 'src/app.js'), 'console.log(1);\n');
  writeFileSync(join(root, PLAN), planText);
  repo(root);
  return { parent, root, fw };
}

function run(cwd, cmd, args) {
  return spawnSync(cmd, args, { cwd, encoding: 'utf8' });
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
  it('passes a sound plan and prints no prompt', () => {
    const p = project(plan(PROJECT_ONLY) + table('| `src/thing.test.js` | **adapts** — a case added |'));
    try {
      withOrigin(p);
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

describe('the model of a dispatched plan', () => {
  const dispatch = (p, ...args) => run(p.root, 'node', ['.tropis/scripts/dispatch.mjs', ...args]);
  const modelLine = (r) => r.stdout.split('\n')[1];
  const within = (check, text = plan(PROJECT_ONLY)) => {
    const p = project(text);
    try { check(p); } finally { rmSync(p.parent, { recursive: true, force: true }); }
  };

  // covers integration: agents-start-on-a-claude-code-model-alias#1
  it('is opus when none is given, from the root and from .tropis/', () => within((p) => {
    const r = dispatch(p, PLAN);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n').slice(0, 2)).toEqual(['**Requires:**  · **Merge:** parent review', '**Model:** opus']);
    expect(run(p.fw, 'node', ['scripts/dispatch.mjs', PLAN]).stdout).toBe(r.stdout);
    expect(binding.DEFAULT_MODEL).toBe('opus');
  }));

  // covers integration: agents-start-on-a-claude-code-model-alias#2
  it('is the one given, unchanged, whatever it is and on either side of the plan', () => within((p) => {
    for (const name of ['sonnet', 'haiku', 'fable', 'Opus[1m]', 'claude-fable-5-2', 'Elm 0']) {
      const a = dispatch(p, PLAN, '--model', name);
      expect(a.stderr).toBe('');
      expect(a.status).toBe(0);
      expect(modelLine(a)).toBe(`**Model:** ${name}`);
      expect(a.stdout).toContain(`Execute ${PLAN} in`);
      expect(dispatch(p, '--model', name, PLAN).stdout).toBe(a.stdout);
    }
  }));

  // covers integration: agents-start-on-a-claude-code-model-alias#3
  it('needs no list and no record, and reads none', () => within((p) => {
    mkdirSync(join(p.root, '.git/tropis'), { recursive: true });
    writeFileSync(join(p.root, '.git/tropis/subscriptions.txt'), 'Claude Code: none\n');
    const r = spawnSync('node', ['.tropis/scripts/dispatch.mjs', PLAN, '--model', 'sonnet'], {
      cwd: p.root, encoding: 'utf8', env: { ...process.env, TROPIS_SUBSCRIPTIONS: 'Claude Code: none' },
    });
    expect(r.status).toBe(0);
    expect(modelLine(r)).toBe('**Model:** sonnet');
  }));

  // covers integration: agents-start-on-a-claude-code-model-alias#3
  it('prints the usage for an option an earlier release took, a --model with no name, and one with no plan', () => within((p) => {
    for (const args of [
      [], ['--models'], ['--subscriptions', 'Claude Code: Gold'], ['--tier', 'Large'], [PLAN, '--tier', 'Large'],
      ['--model'], ['--model', 'opus'], [PLAN, '--model'], [PLAN, '--model', ''], [PLAN, '--model', ' '],
      [PLAN, '--model', '--check'], [PLAN, '--model', 'opus', '--model', 'haiku'],
    ]) {
      const r = dispatch(p, ...args);
      expect([args, r.status, r.stdout]).toEqual([args, 1, '']);
      expect(r.stderr).toBe('usage: npm --prefix .tropis run dispatch -- <plan-path> [--model <name>]\n'
        + '   or: node .tropis/scripts/dispatch.mjs --check <plan-path>\n');
    }
    expect(existsSync(join(p.root, '.git/tropis'))).toBe(false);
  }));

  // covers integration: agents-choose-their-model-without-tiers#1
  it('does not come from a plan that has a Model tier, any or none', () => {
    for (const text of [
      plan(PROJECT_ONLY),
      plan(PROJECT_ONLY).replace('**Model tier: small.**', '**Model tier: Huge.**'),
      plan(PROJECT_ONLY).replace('**Model tier: small.** Everything is specified.\n\n', ''),
    ]) {
      within((p) => {
        const r = dispatch(p, PLAN);
        expect(r.stderr).toBe('');
        expect(modelLine(r)).toBe('**Model:** opus');
        expect(r.stdout).not.toMatch(/tier/i);
      }, text);
    }
  });
});

describe('the documents choose the model', () => {
  const flat = (text) => text.replace(/\s+/g, ' ');
  const read = (path) => flat(readFileSync(join(blueprint, path), 'utf8'));

  // covers unit: agents-start-on-a-claude-code-model-alias#4
  it('the workflow names every agent\'s model by the purposes the vendor states', () => {
    const workflow = read('framework/workflow.md');
    expect(workflow).toContain('**Name the model of every agent you start, as a Claude Code model alias chosen by what the work asks for: '
      + '`opus` by default, for most coding and other complex, multi-step work; `sonnet` for lighter, well-scoped tasks; `haiku` for simple tasks.**');
    expect(workflow).toContain("a plan's executor, a subagent, a reviewer, a probe, a sprint's team member.");
    expect(workflow).toContain('on `opus` unless the developer named another model for its review');
    expect(workflow).toContain('**Run the probe on `opus`**');
    expect(workflow).not.toMatch(/most capable/i);
  });

  // covers unit: agents-start-on-a-claude-code-model-alias#4
  it.each(['commands/sprint.md', 'commands/dispatch.md'])('%s gives each alias the same work as the workflow', (path) => {
    const text = read(path);
    expect(text).toMatch(/`opus` by default/);
    expect(text).toMatch(/`sonnet` (for a|where the backlog item is) well.scoped/);
    expect(text).toMatch(/`haiku` (for a simple|where it is simple)/);
  });

  // covers unit: agents-start-on-a-claude-code-model-alias#2
  it.each([
    ['framework/workflow.md', '**Never pick `fable`.** An agent runs on it only when the developer names it for that item'],
    ['commands/sprint.md', 'Never propose `fable`: a team member runs on it only when the developer names it for that backlog item.'],
    ['templates/README.md', '`opus` unless you agreed another for it, and never `fable` unless you name it for that backlog item.'],
    ['docs/user/guides/maintainer.md', 'No agent runs on `fable` unless you name it for an item.'],
    ['commands/dispatch.md', 'and `fable` only when the developer names it for this item.'],
  ])('%s keeps fable for the developer to name', (path, rule) => {
    const text = read(path);
    expect(text).toContain(rule);
    expect(text.match(/`fable`/g)).toHaveLength(1);
  });

  // covers unit: agents-start-on-a-claude-code-model-alias#2
  it('the workflow leaves no model out, and passes on a named one unchanged', () => {
    const workflow = read('framework/workflow.md');
    expect(workflow).toContain('**Never leave the model out.**');
    expect(workflow).toContain('**Pass on a model the developer names exactly as they named it.**');
    expect(workflow).toContain('never start it on another model instead');
    expect(read('framework/dispatch.md')).toContain('that name exactly as given, and `opus` without `--model`');
    expect(read('commands/sprint.md')).toContain('the one agreed for it, else `opus`.');
  });

  // covers unit: agents-start-on-a-claude-code-model-alias#3
  it('nothing shipped names a model version, the old list, its record or its options', () => {
    const files = [
      ...['framework/workflow.md', 'framework/dispatch.md', 'bootstrap.md', 'templates/README.md', 'rules/planning.md'],
      ...readdirSync(join(blueprint, 'commands')).map((f) => `commands/${f}`),
      ...lines('installed-scripts.txt').map((f) => `scripts/${f}`),
    ];
    for (const path of files) {
      const found = read(path).match(/included-models|TROPIS_SUBSCRIPTIONS|subscriptions\.(js|txt)|subscriptions include|dispatch\.mjs --(models|subscriptions)|claude-(fable|opus|sonnet|haiku)-\d|\b(Fable|Opus|Sonnet|Haiku) \d/i);
      expect([path, found?.[0]]).toEqual([path, undefined]);
    }
    for (const gone of ['framework/included-models.md', 'scripts/included-models.js', 'scripts/subscriptions.js']) {
      expect([gone, existsSync(join(blueprint, gone))]).toEqual([gone, false]);
    }
  });
});
