// Level: unit
/**
 * A plan that shares a file with a plan already being built records that it merges after
 * it, and waits for it before merging.
 *
 * The pure functions are imported; the command-line cases run a copy of the script
 * installed at .tropis/scripts/ in a temporary project, as a session would run it. The
 * waiting cases use a bare repository as origin so the script's fetch is the thing under
 * test.
 */
import { spawnSync } from 'node:child_process';
import {
  readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, symlinkSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as overlap from '../scripts/plan-overlap.mjs';
import * as binding from '../scripts/plan-binding.js';

// Namespace imports, so a module that does not export a name yet fails the case that
// uses it and not the whole file at link time.
const { sharedFiles, BOOKKEEPING, orderedAfter } = overlap;
const { mergesAfterIds, withMergesAfter, validateDispatchable, deliversIds } = binding;

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');
const FILES = ['plan-overlap.mjs', 'load-yaml.mjs', 'plan-binding.js', 'projections.js'];

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};
const identify = (cwd) => {
  git(cwd, 'config', 'user.name', 'Test');
  git(cwd, 'config', 'user.email', 'test@example.com');
};

const plan = (files, { header = '', delivers = 'None.' } = {}) => `# A plan

${header}

## Delivers

${delivers}

## File Structure

| File | Change |
|---|---|
${files.map((f) => `| \`${f}\` | change |`).join('\n')}
`;

const HEADER = `**Model tier: Medium.** Care.

**Merge authority: parent review.** Reviewed.

**Requires:** nothing special.`;

const catalog = (entries) => entries.map(({
  id, status, refs = [], after = [], blockedBy = [],
}) => `- id: ${id}
  status: ${status}
  after: [${after.join(', ')}]
  blockedBy: [${blockedBy.join(', ')}]
  refs:
${refs.length ? refs.map((r) => `    - ${r}`).join('\n') : '    []'}
`).join('');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

function stage() {
  const root = mkdtempSync(join(tmpdir(), 'plan-overlap-'));
  roots.push(root);
  mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
  for (const f of FILES) copyFileSync(join(shipped, f), join(root, '.tropis/scripts', f));
  writeFileSync(join(root, '.tropis/package.json'), '{"type":"module"}\n');
  symlinkSync(resolve(here, '../node_modules'), join(root, '.tropis/node_modules'));
  mkdirSync(join(root, 'docs/superpowers/plans'), { recursive: true });
  git(root, 'init', '-q', '-b', 'main');
  identify(root);
  return root;
}
const put = (root, rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const run = (root, ...args) => spawnSync('node', ['.tropis/scripts/plan-overlap.mjs', ...args], {
  cwd: root, env: ENV, encoding: 'utf8',
});
const P = (name) => `docs/superpowers/plans/${name}.md`;

function claimProject({ own, ownHeader = '' }) {
  const root = stage();
  put(root, 'feature-catalog.yaml', catalog([
    { id: 'a', status: 'building', refs: [P('a')] },
    { id: 'b', status: 'building', refs: [P('b')] },
  ]));
  put(root, P('a'), plan(['src/x.js', 'feature-catalog.yaml']));
  put(root, P('b'), plan(own, { header: ownHeader || HEADER, delivers: 'b' }));
  return root;
}

describe('sharedFiles', () => {
  test('ignores every bookkeeping path and returns a shared source file', () => {
    const a = plan(['src/x.js', ...BOOKKEEPING]);
    const b = plan(['src/y.js', 'src/x.js', ...BOOKKEEPING]);
    expect(sharedFiles(a, b)).toEqual(['src/x.js']);
  });

  // covers unit: board-has-no-markdown-file#2
  test('two plans that share only the bands file do not overlap, and the Markdown board is not bookkeeping', () => {
    const a = plan(['src/x.js', 'docs/backlog-board/bands.yaml']);
    const b = plan(['src/y.js', 'docs/backlog-board/bands.yaml']);
    expect(sharedFiles(a, b)).toEqual([]);
    expect(BOOKKEEPING.has('docs/backlog-board/BOARD.md')).toBe(false);
  });

  test('reads every file in a row, not only the first', () => {
    const a = `${plan(['src/y.js'])}| \`src/z.js\`, \`src/x.js\` | change |\n`;
    const b = plan(['src/x.js']);
    expect(sharedFiles(a, b)).toEqual(['src/x.js']);
  });
});

describe('Merges after in a plan header', () => {
  test('is inserted after Requires, keeping what is there', () => {
    const out = withMergesAfter(plan(['src/x.js'], { header: HEADER }), ['a']);
    expect(out).toContain('**Requires:** nothing special.\n\n**Merges after:** a\n\n## Delivers');
    expect(mergesAfterIds(out)).toEqual(['a']);
  });

  test('keeps existing ids, appends new ones without duplicates', () => {
    let out = withMergesAfter(plan(['src/x.js'], { header: HEADER }), ['z', 'a']);
    out = withMergesAfter(out, ['a', 'c', 'z']);
    expect(mergesAfterIds(out)).toEqual(['z', 'a', 'c']);
    expect(out).toContain('**Merges after:** z, a, c');
  });

  test('returns the input unchanged when nothing is new', () => {
    const once = withMergesAfter(plan(['src/x.js'], { header: HEADER }), ['a']);
    expect(withMergesAfter(once, ['a'])).toBe(once);
    expect(withMergesAfter(once, [])).toBe(once);
  });

  test('a plan with no header field gets the line before its first heading', () => {
    const out = withMergesAfter('# T\n\nintro\n\n## Delivers\n\nNone.\n', ['a']);
    expect(out).toBe('# T\n\nintro\n\n**Merges after:** a\n\n## Delivers\n\nNone.\n');
  });

  test('an empty field is refused as dispatchable, naming it; one with an id is not', () => {
    const stripped = `# P

${HEADER}

## Delivers

None.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| \`proj\` | execute here | \`git worktree add ../proj-x -b plan/x origin/main\` |

## Global Constraints

- none

## Traps

- none

## File Structure

| File | Change |
|---|---|
| \`src/x.js\` | change |
`;
    const empty = validateDispatchable(`${stripped}\n\n**Merges after:**\n`);
    expect(empty.errors.join('\n')).toMatch(/"Merges after"/);
    const filled = validateDispatchable(withMergesAfter(stripped, ['a']));
    expect(filled.errors.join('\n')).not.toMatch(/Merges after/);
  });

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#2
  test('reads an id written in backticks as the same id', () => {
    const md = '# T\n\n**Merges after:** `a`, b, `c-d`\n\n## Delivers\n\nNone.\n';
    expect(mergesAfterIds(md)).toEqual(['a', 'b', 'c-d']);
    expect(withMergesAfter(md, ['a'])).toBe(md);
  });
});

describe('the ids a plan delivers', () => {
  const delivers = (body) => `# T\n\n## Delivers\n\n${body}\n\n## Tasks\n\nDo it.\n`;

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#1
  test('reads an id written with or without backticks as the same id', () => {
    expect(deliversIds(delivers('`a-b`'))).toEqual(['a-b']);
    expect(deliversIds(delivers('a-b'))).toEqual(['a-b']);
    expect(deliversIds(delivers('- `a-b`, c\n* `d`\n\n<!-- a note -->'))).toEqual(['a-b', 'c', 'd']);
    expect(deliversIds(delivers('None.'))).toEqual([]);
    expect(deliversIds('# T\n\nNo section.\n')).toEqual([]);
  });

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#3
  test('stops on a token that is not an id, naming the plan and the token', () => {
    expect(() => deliversIds(delivers('`a-b` and more'), 'docs/p.md'))
      .toThrow('docs/p.md: "`a-b` and more" under Delivers is not a backlog id');
    expect(() => deliversIds(delivers('a, `B_c`'), 'docs/p.md'))
      .toThrow('docs/p.md: "`B_c`" under Delivers is not a backlog id');
  });
});

describe('--claim', () => {
  test('on an overlap names the entry and file, writes the field, ignores bookkeeping and itself', () => {
    const root = claimProject({ own: ['src/x.js', 'src/y.js', 'feature-catalog.yaml'] });
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/Overlaps a .*src\/x\.js/);
    expect(r.stdout).not.toMatch(/Overlaps a .*feature-catalog\.yaml/);
    expect(r.stdout).not.toMatch(/Overlaps b/);
    expect(readFileSync(join(root, P('b')), 'utf8')).toContain('**Merges after:** a');
  });

  test('with no overlap says so and leaves the plan byte for byte', () => {
    const root = claimProject({ own: ['src/y.js', 'feature-catalog.yaml'] });
    const before = readFileSync(join(root, P('b')), 'utf8');
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/No overlap/);
    expect(readFileSync(join(root, P('b')), 'utf8')).toBe(before);
  });

  test('adds to a field the plan already has', () => {
    const root = claimProject({
      own: ['src/x.js'],
      ownHeader: `${HEADER}\n\n**Merges after:** z`,
    });
    expect(run(root, '--claim', P('b')).status).toBe(0);
    expect(readFileSync(join(root, P('b')), 'utf8')).toContain('**Merges after:** z, a');
  });

  test('reads a claiming plan whose only row lists several files', () => {
    const root = claimProject({ own: [] });
    put(root, P('b'), `${plan([], { header: HEADER, delivers: 'b' })}| \`src/w.js\`, \`src/x.js\` | change |\n`);
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/Overlaps a .*src\/x\.js/);
    expect(readFileSync(join(root, P('b')), 'utf8')).toContain('**Merges after:** a');
  });

  test('exits 2 on a plan with no File Structure table', () => {
    const root = claimProject({ own: ['src/x.js'] });
    put(root, P('b'), '# No table\n\n## Delivers\n\nb\n');
    expect(run(root, '--claim', P('b')).status).toBe(2);
  });

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#1, a-plan-delivers-the-id-it-names-in-backticks#4
  test('never names the plan\'s own entry, written in backticks under Delivers', () => {
    const root = stage();
    put(root, 'feature-catalog.yaml', catalog([
      { id: 'b', status: 'building', refs: [P('b-first'), P('b')] },
    ]));
    put(root, P('b-first'), plan(['src/x.js']));
    put(root, P('b'), plan(['src/x.js'], { header: HEADER, delivers: '`b`' }));
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/No overlap/);
    expect(readFileSync(join(root, P('b')), 'utf8')).not.toContain('Merges after');
  });

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#3
  test('exits 2 naming the plan and the token when Delivers holds something that is not an id', () => {
    const root = claimProject({ own: ['src/x.js'] });
    put(root, P('b'), plan(['src/x.js'], { header: HEADER, delivers: 'b, and the rest' }));
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(`plan-overlap: ${P('b')}: "and the rest" under Delivers is not a backlog id`);
    expect(readFileSync(join(root, P('b')), 'utf8')).not.toContain('Merges after');
  });
});

describe('a backlog item ordered after the plan\'s own', () => {
  const later = (entries) => {
    const root = stage();
    put(root, 'feature-catalog.yaml', catalog(entries));
    put(root, P('a'), plan(['src/x.js']));
    put(root, P('b'), plan(['src/x.js'], { header: HEADER, delivers: 'b' }));
    if (entries.some((e) => e.id === 'c')) put(root, P('c'), plan(['src/x.js']));
    return root;
  };

  // covers unit: merges-after-skips-later-items#1
  test('is left out, with the reason, and not written', () => {
    const root = later([
      { id: 'a', status: 'building', refs: [P('a')], after: ['b'] },
      { id: 'b', status: 'building', refs: [P('b')] },
    ]);
    const before = readFileSync(join(root, P('b')), 'utf8');
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`Leaves out a (${P('a')}): it is ordered after b, so it merges after this plan, not this plan after it.`);
    expect(r.stdout).toMatch(/No overlap/);
    expect(readFileSync(join(root, P('b')), 'utf8')).toBe(before);
  });

  // covers unit: merges-after-skips-later-items#1
  test('is left out when the order runs through other items', () => {
    const root = later([
      { id: 'a', status: 'building', refs: [P('a')], blockedBy: ['m'] },
      { id: 'm', status: 'shaped', after: ['b'] },
      { id: 'b', status: 'building', refs: [P('b')] },
    ]);
    const r = run(root, '--claim', P('b'));
    expect(r.stdout).toContain(`Leaves out a (${P('a')}): it is ordered after b,`);
    expect(readFileSync(join(root, P('b')), 'utf8')).not.toContain('Merges after');
  });

  // covers unit: merges-after-skips-later-items#1
  test('does not stop an unordered item sharing a file from being written', () => {
    const root = later([
      { id: 'a', status: 'building', refs: [P('a')], after: ['b'] },
      { id: 'c', status: 'building', refs: [P('c')] },
      { id: 'b', status: 'building', refs: [P('b')] },
    ]);
    const r = run(root, '--claim', P('b'));
    expect(r.stdout).toContain('Leaves out a');
    expect(readFileSync(join(root, P('b')), 'utf8')).toContain('**Merges after:** c');
    expect(readFileSync(join(root, P('b')), 'utf8')).not.toMatch(/Merges after:\*\* .*a/);
  });

  // covers unit: merges-after-skips-later-items#3
  test('orderedAfter maps each item to the own id it reaches, skipping unknown ids', () => {
    const cat = [
      { id: 'b' },
      { id: 'x', after: ['b'] },
      { id: 'y', blockedBy: ['x'] },
      { id: 'z', after: ['nope'] },
      { id: 'w', after: 'b' },
    ];
    expect([...orderedAfter(cat, ['b'])]).toEqual([['x', 'b'], ['y', 'b']]);
  });
});

describe('a plan in building that already merges after the plan\'s own', () => {
  const looped = (entries, plans) => {
    const root = stage();
    put(root, 'feature-catalog.yaml', catalog(entries));
    put(root, P('b'), plan(['src/x.js'], { header: HEADER, delivers: 'b' }));
    for (const [id, text] of Object.entries(plans)) put(root, P(id), text);
    return root;
  };
  const after = (id, files = ['src/x.js']) => plan(files, { header: `**Merges after:** ${id}` });

  // covers unit: plans-never-wait-for-each-other#1
  test('is left out, with the reason, and not written', () => {
    const root = looped([
      { id: 'a', status: 'building', refs: [P('a')] },
      { id: 'b', status: 'building', refs: [P('b')] },
    ], { a: after('b') });
    const before = readFileSync(join(root, P('b')), 'utf8');
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`Leaves out a (${P('a')}): its plan merges after b, directly or through other plans in building, so it merges after this plan, not this plan after it.`);
    expect(r.stdout).toMatch(/No overlap/);
    expect(readFileSync(join(root, P('b')), 'utf8')).toBe(before);
  });

  // covers unit: plans-never-wait-for-each-other#1
  test('is left out when the chain runs through another plan in building', () => {
    const root = looped([
      { id: 'a', status: 'building', refs: [P('a')] },
      { id: 'c', status: 'building', refs: [P('c')] },
      { id: 'b', status: 'building', refs: [P('b')] },
    ], { a: after('c'), c: after('b', ['src/y.js']) });
    const before = readFileSync(join(root, P('b')), 'utf8');
    const r = run(root, '--claim', P('b'));
    expect(r.stdout).toContain('Leaves out a (');
    expect(readFileSync(join(root, P('b')), 'utf8')).toBe(before);
  });

  // covers unit: plans-never-wait-for-each-other#1
  test('a chain through an item not in building is no loop', () => {
    const root = looped([
      { id: 'a', status: 'building', refs: [P('a')] },
      { id: 'c', status: 'shaped', refs: [P('c')] },
      { id: 'b', status: 'building', refs: [P('b')] },
    ], { a: after('c'), c: after('b', ['src/y.js']) });
    const r = run(root, '--claim', P('b'));
    expect(r.stdout).not.toContain('Leaves out');
    expect(readFileSync(join(root, P('b')), 'utf8')).toContain('**Merges after:** a');
  });

  // covers unit: plans-never-wait-for-each-other#1
  test('orderedAfter follows plan edges given as a third argument', () => {
    const cat = [{ id: 'b' }, { id: 'x' }, { id: 'y', after: ['x'] }];
    expect([...orderedAfter(cat, ['b'], new Map([['x', ['b']]]))]).toEqual([['x', 'b'], ['y', 'b']]);
    expect([...orderedAfter(cat, ['b'])]).toEqual([]);
  });
});

describe('--wait', () => {
  // origin is a bare repository; `clone` is the session's checkout.
  function waitProject({
    status, header = '**Merges after:** a', delivers = 'None.', entries, plans = {},
  }) {
    const root = mkdtempSync(join(tmpdir(), 'plan-overlap-wait-'));
    roots.push(root);
    const origin = join(root, 'origin.git');
    git(root, 'init', '-q', '--bare', '-b', 'main', origin);
    const clone = join(root, 'clone');
    git(root, 'clone', '-q', origin, clone);
    identify(clone);
    git(clone, 'checkout', '-q', '-b', 'main');
    mkdirSync(join(clone, '.tropis/scripts'), { recursive: true });
    for (const f of FILES) copyFileSync(join(shipped, f), join(clone, '.tropis/scripts', f));
    writeFileSync(join(clone, '.tropis/package.json'), '{"type":"module"}\n');
    symlinkSync(resolve(here, '../node_modules'), join(clone, '.tropis/node_modules'));
    put(clone, '.gitignore', '.tropis/\n');
    put(clone, 'feature-catalog.yaml', catalog(entries ?? [{ id: 'a', status }]));
    put(clone, P('mine'), plan(['src/x.js'], { header: `${HEADER}\n\n${header}`, delivers }));
    for (const [id, text] of Object.entries(plans)) put(clone, P(id), text);
    git(clone, 'add', '-A');
    git(clone, 'commit', '-q', '-m', 'catalog');
    git(clone, 'push', '-q', 'origin', 'main');
    return { root, origin, clone };
  }
  const FAST = ['--interval', '0', '--timeout', '0.01'];

  test('stops naming the entry when it has not shipped in time', () => {
    const { clone } = waitProject({ status: 'building' });
    const r = run(clone, '--wait', P('mine'), ...FAST);
    expect(r.status).toBe(3);
    expect(r.stdout).toMatch(/STOPPED: waiting on a/);
  });

  test('sees a ship pushed from another clone after this one last fetched', () => {
    const { root, origin, clone } = waitProject({ status: 'building' });
    const other = join(root, 'other');
    git(root, 'clone', '-q', origin, other);
    identify(other);
    put(other, 'feature-catalog.yaml', catalog([{ id: 'a', status: 'shipped' }]));
    git(other, 'commit', '-q', '-am', 'a ships');
    git(other, 'push', '-q', 'origin', 'main');
    const r = run(clone, '--wait', P('mine'), ...FAST);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/go ahead/);
  });

  test('† --once exits 5 naming the ids while one is building, and 0 once none is', () => {
    const { root, origin, clone } = waitProject({ status: 'building' });
    const waiting = run(clone, '--wait', P('mine'), '--once');
    expect(waiting.status).toBe(5);
    expect(waiting.stdout).toBe('Still waiting: this plan merges after a, which is still building.\n');

    const other = join(root, 'other');
    git(root, 'clone', '-q', origin, other);
    identify(other);
    put(other, 'feature-catalog.yaml', catalog([{ id: 'a', status: 'shipped' }]));
    git(other, 'commit', '-q', '-am', 'a ships');
    git(other, 'push', '-q', 'origin', 'main');
    const done = run(clone, '--wait', P('mine'), '--once');
    expect(done.status).toBe(0);
    expect(done.stdout).toMatch(/go ahead/);
  });

  test('† --once with --timeout is a usage error', () => {
    const { clone } = waitProject({ status: 'building' });
    const r = run(clone, '--wait', P('mine'), '--once', '--timeout', '1');
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/usage/);
  });

  const LOOP = 'STOPPED: plans waiting on each other — mine (docs/superpowers/plans/mine.md) merges after a (docs/superpowers/plans/a.md), which merges after mine.\n';
  const mineEntry = { id: 'mine', status: 'building', refs: [P('mine')] };
  const aEntry = { id: 'a', status: 'building', refs: [P('a')] };
  const afterIn = (id) => plan(['src/x.js'], { header: `**Merges after:** ${id}` });

  // covers unit: plans-never-wait-for-each-other#2
  test('stops naming both plans when the one it waits on merges after it', () => {
    const { clone } = waitProject({
      status: 'building', delivers: 'mine', entries: [aEntry, mineEntry], plans: { a: afterIn('mine') },
    });
    const r = run(clone, '--wait', P('mine'), ...FAST);
    expect(r.status).toBe(3);
    expect(r.stdout).toBe(LOOP);
  });

  // covers unit: plans-never-wait-for-each-other#2
  test('stops when the loop runs through another plan', () => {
    const { clone } = waitProject({
      status: 'building',
      delivers: 'mine',
      entries: [aEntry, { id: 'c', status: 'building', refs: [P('c')] }, mineEntry],
      plans: { a: afterIn('c'), c: afterIn('mine') },
    });
    const r = run(clone, '--wait', P('mine'), ...FAST);
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('STOPPED: plans waiting on each other — mine (docs/superpowers/plans/mine.md) merges after a (docs/superpowers/plans/a.md), which merges after c (docs/superpowers/plans/c.md), which merges after mine.\n');
  });

  // covers unit: plans-never-wait-for-each-other#2
  test('--once stops too, rather than saying it is still waiting', () => {
    const { clone } = waitProject({
      status: 'building', delivers: 'mine', entries: [aEntry, mineEntry], plans: { a: afterIn('mine') },
    });
    const r = run(clone, '--wait', P('mine'), '--once');
    expect(r.status).toBe(3);
    expect(r.stdout).toBe(LOOP);
  });

  // covers unit: plans-never-wait-for-each-other#2
  test('a chain through a shipped item is no loop', () => {
    const { clone } = waitProject({
      status: 'building',
      delivers: 'mine',
      entries: [aEntry, { id: 'c', status: 'shipped', refs: [P('c')] }, mineEntry],
      plans: { a: afterIn('c'), c: afterIn('mine') },
    });
    const r = run(clone, '--wait', P('mine'), '--once');
    expect(r.status).toBe(5);
    expect(r.stdout).toBe('Still waiting: this plan merges after a, which is still building.\n');
  });

  test('goes ahead when the entry was dropped', () => {
    const { clone } = waitProject({ status: 'dropped' });
    expect(run(clone, '--wait', P('mine'), ...FAST).status).toBe(0);
  });

  test('exits 2 naming an id the origin catalog lacks', () => {
    const { clone } = waitProject({ status: 'shipped', header: '**Merges after:** ghost' });
    const r = run(clone, '--wait', P('mine'), ...FAST);
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/ghost/);
  });

  test('goes ahead when the entry was parked back to shaped', () => {
    const { clone } = waitProject({ status: 'shaped' });
    const r = run(clone, '--wait', P('mine'), ...FAST);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/none building on origin\/main \(a shaped\); go ahead/);
  });

  test('keeps waiting past an hour while the entry is building, and goes ahead when it ships', async () => {
    const { root, origin, clone } = waitProject({ status: 'building' });
    const other = join(root, 'other');
    git(root, 'clone', '-q', origin, other);
    identify(other);
    let ms = Date.now();
    let pauses = 0;
    const sleep = async () => {
      pauses += 1;
      ms += 20 * 60000;
      if (pauses === 6) {
        put(other, 'feature-catalog.yaml', catalog([{ id: 'a', status: 'shipped' }]));
        git(other, 'commit', '-q', '-am', 'a ships');
        git(other, 'push', '-q', 'origin', 'main');
      }
    };
    const code = await overlap.waitForPlans(
      clone,
      { plan: P('mine'), intervalS: 0, timeoutMin: Infinity },
      { now: () => ms, sleep },
    );
    expect(code).toBe(0);
    expect(pauses).toBe(6);
  }, 60000);

  test('a plan with no Merges after goes ahead with no origin at all', () => {
    const root = stage();
    put(root, P('mine'), plan(['src/x.js'], { header: HEADER }));
    const r = run(root, '--wait', P('mine'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/go ahead/);
  });
});
