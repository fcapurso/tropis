// Level: unit
/**
 * Word counting, the word budget of each rule file, the rule-trials record's two entry
 * kinds (tidy-up passes and past one-clause trials) and the three subcommands of the
 * rule-budget script. The script is this repository's own and is not shipped.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  wordCount, budgetProblems, overBudget, parseRecord, recordProblems,
} from '../.github/scripts/rule-budget.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '../.github/scripts/rule-budget.mjs');
const RECORD = join(HERE, '../docs/rule-trials.md');
const BUDGETS = join(HERE, '../.github/rule-budgets.json');
const RULES = join(HERE, '../rules');

const full = (heading, over = {}) => {
  const fields = {
    'Rule file': '`rules/planning.md`',
    Clause: '"A plan names the checkouts"',
    Task: 'Add a script.',
    'What the agent did': 'Read the file.',
    Outcome: 'kept',
    'Ran on': 'a tool 1.0, macOS arm64',
    ...over,
  };
  const lines = [`## ${heading}`, ''];
  for (const [k, v] of Object.entries(fields)) if (v !== null) lines.push(`- ${k}: ${v}`);
  return lines.join('\n');
};
const PASS = 'Pass 2026-12-21, rules/planning.md';
const pass = (over = {}, heading = PASS) => {
  const fields = {
    'Rule file': '`rules/planning.md`',
    Words: '5700 → 5150, budget 5600',
    Changes: '33: 20 reworded, 8 repeats removed, 5 stories moved',
    Check: '29 sound, 4 taken back',
    'Instructions removed': 'none',
    Outcome: 'pruned',
    'Ran on': 'a tool 1.0, a model, Linux x86_64',
    ...over,
  };
  const lines = [`## ${heading}`, ''];
  for (const [k, v] of Object.entries(fields)) if (v !== null) lines.push(`- ${k}: ${v}`);
  return lines.join('\n');
};
const problems = (...entries) => recordProblems(parseRecord(entries.join('\n\n')));

describe('wordCount', () => {
  test('counts whitespace-separated tokens', () => {
    expect(wordCount('one  two\nthree\t four ')).toBe(4);
  });
  test('is zero for empty text', () => {
    expect(wordCount('')).toBe(0);
    expect(wordCount('  \n ')).toBe(0);
  });
});

describe('budgetProblems', () => {
  const files = ['rules/a.md', 'rules/b.md'];

  // covers unit: rule-pruning-keeps-pace#1
  test('a sound set of budgets has no problems', () => {
    expect(budgetProblems({ 'rules/a.md': 600, 'rules/b.md': 100 }, files)).toEqual([]);
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('a rule file with no budget is named', () => {
    expect(budgetProblems({ 'rules/a.md': 600 }, files)).toEqual([
      'rules/b.md has no word budget: add it to .github/rule-budgets.json',
    ]);
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('a budget for a file that is not there is named', () => {
    expect(budgetProblems({ 'rules/a.md': 600, 'rules/b.md': 100, 'rules/y.md': 100 }, files))
      .toEqual(['.github/rule-budgets.json names rules/y.md, which is not a rule file']);
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('a budget is a whole number of words above zero', () => {
    for (const bad of [0, 1.5, '600', -100, null]) {
      expect(budgetProblems({ 'rules/a.md': bad, 'rules/b.md': 100 }, files)).toEqual([
        'rules/a.md: a budget is a whole number of words above zero',
      ]);
    }
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('missing budgets come first, then the rest by file name', () => {
    expect(budgetProblems(
      { 'rules/z.md': 100, 'rules/b.md': 0 },
      ['rules/a.md', 'rules/b.md', 'rules/c.md'],
    )).toEqual([
      'rules/a.md has no word budget: add it to .github/rule-budgets.json',
      'rules/c.md has no word budget: add it to .github/rule-budgets.json',
      'rules/b.md: a budget is a whole number of words above zero',
      '.github/rule-budgets.json names rules/z.md, which is not a rule file',
    ]);
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('the committed budgets name every rule file and nothing else', () => {
    const budgets = JSON.parse(readFileSync(BUDGETS, 'utf8'));
    const ruleFiles = readdirSync(RULES, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith('.md'))
      .map((d) => `rules/${d.name}`);
    expect(ruleFiles.length).toBeGreaterThan(0);
    expect(budgetProblems(budgets, ruleFiles)).toEqual([]);
  });
});

describe('overBudget', () => {
  // covers unit: rule-pruning-keeps-pace#2
  test('names only a file over its budget, by how much; one at its budget is within it', () => {
    const budgets = { 'rules/a.md': 100, 'rules/b.md': 100, 'rules/c.md': 100 };
    expect(overBudget(budgets, { 'rules/c.md': 101, 'rules/a.md': 100, 'rules/b.md': 99 }))
      .toEqual([{ file: 'rules/c.md', words: 101, budget: 100, over: 1 }]);
  });

  test('sorts by file name', () => {
    const budgets = { 'rules/a.md': 1, 'rules/b.md': 1 };
    expect(overBudget(budgets, { 'rules/b.md': 3, 'rules/a.md': 2 }).map((o) => o.file))
      .toEqual(['rules/a.md', 'rules/b.md']);
  });
});

describe('the record', () => {
  test('a sound record has no problems', () => {
    const skipped = ['## Since v0.8.0', '', '- Outcome: skipped', '- Why: nothing grew'].join('\n');
    expect(problems(full('Since v0.9.0'), skipped)).toEqual([]);
  });

  test('a field continues on indented lines, and one clause line is counted', () => {
    const [entry] = parseRecord(full('Since v0.9.0', { Task: 'First half\n  second half' }));
    expect(entry.fields.Task).toBe('First half second half');
    expect(entry.clauses).toBe(1);
  });

  test('a fenced example is not an entry', () => {
    const text = ['# Rule trials', '', '```', full('Since v0.1.0'), '```', '', full('Since v0.2.0')].join('\n');
    expect(parseRecord(text).map((e) => e.heading)).toEqual(['Since v0.2.0']);
  });

  test('a heading names a release', () => {
    expect(problems(full('Later'))).toEqual([
      '"Later": a heading is "Since vX.Y.Z" for a trial or "Pass YYYY-MM-DD, rules/<name>.md" for a tidy-up pass',
    ]);
  });

  test('a heading may not appear twice', () => {
    expect(problems(full('Since v0.9.0'), full('Since v0.9.0', { Outcome: 'removed' })))
      .toContain('"Since v0.9.0" appears twice: one trial per release');
  });

  test('one clause per entry', () => {
    const two = `${full('Since v0.9.0')}\n- Clause: "another"`;
    expect(problems(two)).toEqual(['"Since v0.9.0" tries more than one clause: one per release']);
  });

  test('the outcome is one of four', () => {
    const msg = '"Since v0.9.0": Outcome must be kept, removed, inconclusive or skipped';
    expect(problems(full('Since v0.9.0', { Outcome: 'maybe' }))).toEqual([msg]);
    expect(problems(full('Since v0.9.0', { Outcome: null }))).toEqual([msg]);
  });

  test('a skipped trial needs its reason', () => {
    const entry = ['## Since v0.9.0', '', '- Outcome: skipped'].join('\n');
    expect(problems(entry)).toEqual(['"Since v0.9.0": missing Why']);
  });

  test('a tried entry needs every field', () => {
    expect(problems(full('Since v0.9.0', { Task: null }))).toEqual(['"Since v0.9.0": missing Task']);
    expect(problems(full('Since v0.9.0', { 'Ran on': '' }))).toEqual(['"Since v0.9.0": missing Ran on']);
  });

  test('a clause kept once is not tried again', () => {
    expect(problems(full('Since v0.8.0'), full('Since v0.9.0'))).toEqual([
      '"Since v0.9.0" tries again a clause kept at "Since v0.8.0"',
    ]);
    expect(problems(full('Since v0.8.0', { Outcome: 'inconclusive' }), full('Since v0.9.0'))).toEqual([]);
  });

  test('the committed record is sound', () => {
    expect(recordProblems(parseRecord(readFileSync(RECORD, 'utf8')))).toEqual([]);
  });
});

describe('pass entries of the record', () => {
  const h = `"${PASS}"`;

  // covers unit: rule-pruning-keeps-pace#5
  test('a sound pruned pass and a sound refused pass have no problems', () => {
    const refused = [
      '## Pass 2026-12-22, rules/tests.md', '', '- Outcome: refused', '- Why: the developer kept it',
    ].join('\n');
    expect(problems(pass(), refused)).toEqual([]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a pruned pass needs each of its six fields', () => {
    for (const f of ['Rule file', 'Words', 'Changes', 'Check', 'Instructions removed', 'Ran on']) {
      expect(problems(pass({ [f]: null }))).toEqual([`${h}: missing ${f}`]);
      expect(problems(pass({ [f]: '' }))).toEqual([`${h}: missing ${f}`]);
    }
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('the rule file matches the heading', () => {
    expect(problems(pass({ 'Rule file': '`rules/tests.md`' })))
      .toEqual([`${h}: Rule file does not match the heading`]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('Words reads before, after and the budget', () => {
    expect(problems(pass({ Words: '5700 to 5150' })))
      .toEqual([`${h}: Words reads "<before> → <after>, budget <budget>"`]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a pruned file is shorter than it was', () => {
    expect(problems(pass({ Words: '5150 → 5150, budget 5600' })))
      .toEqual([`${h}: a pruned file is shorter than it was`]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a pruned file is within its budget', () => {
    expect(problems(pass({ Words: '5700 → 5601, budget 5600' })))
      .toEqual([`${h}: a pruned file is within its budget`]);
    expect(problems(pass({ Words: '5700 → 5600, budget 5600' }))).toEqual([]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a refused pass needs its reason, and nothing else', () => {
    const entry = ['## Pass 2026-12-22, rules/tests.md', '', '- Outcome: refused'].join('\n');
    expect(problems(entry)).toEqual(['"Pass 2026-12-22, rules/tests.md": missing Why']);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('the outcome of a pass is pruned or refused', () => {
    expect(problems(pass({ Outcome: 'kept' })))
      .toEqual([`${h}: Outcome of a pass must be pruned or refused`]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a pass heading may not appear twice', () => {
    expect(problems(pass(), pass())).toEqual([`${h} appears twice`]);
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a heading that is neither kind is refused', () => {
    expect(problems(pass({}, 'Pass rules/planning.md'))).toContain(
      '"Pass rules/planning.md": a heading is "Since vX.Y.Z" for a trial or "Pass YYYY-MM-DD, rules/<name>.md" for a tidy-up pass',
    );
  });

  // covers unit: rule-pruning-keeps-pace#5
  test('a pruned pass after a kept trial of the same file is not tried again', () => {
    expect(problems(full('Since v0.8.0'), pass())).toEqual([]);
  });
});

describe('the command line', () => {
  let dir;
  const run = (...args) => spawnSync('node', [SCRIPT, ...args], { cwd: dir, encoding: 'utf8' });
  const write = (file, text) => writeFileSync(join(dir, file), text);
  const budgets = (obj) => write('.github/rule-budgets.json', JSON.stringify(obj));
  const sound = () => {
    write('rules/a.md', 'one two three\n');
    write('rules/b.md', 'one two\n');
    budgets({ 'rules/a.md': 5, 'rules/b.md': 2 });
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'rule-budget-'));
    mkdirSync(join(dir, 'rules/incidents'), { recursive: true });
    mkdirSync(join(dir, 'docs'));
    mkdirSync(join(dir, '.github'));
    write('docs/rule-trials.md', '# Rule trials\n');
    write('rules/incidents/a.md', 'many words that no budget counts at all\n');
    sound();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  // covers unit: rule-pruning-keeps-pace#3
  test('report lists every rule file within its budget', () => {
    const r = run('report');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Rule files against their word budgets:');
    expect(r.stdout).toMatch(/rules\/a\.md {2}3 of 5 {2}2 to spare/);
    expect(r.stdout).toMatch(/rules\/b\.md {2}2 of 2 {2}0 to spare/);
    expect(r.stdout).toContain('Every rule file is within its budget.');
    expect(r.stdout).not.toContain('incidents');
  });

  // covers unit: rule-pruning-keeps-pace#3
  test('report names a file over its budget and still exits 0', () => {
    write('rules/b.md', 'one two three four\n');
    const r = run('report');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/rules\/b\.md {2}4 of 2 {2}over by 2/);
    expect(r.stdout).toContain('Over budget: rules/b.md. Run /rule-prune.');
  });

  // covers unit: rule-pruning-keeps-pace#2
  test('check passes when every rule file is within its budget', () => {
    const r = run('check');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('rule-budgets: 2 rule files within budget');
  });

  // covers unit: rule-pruning-keeps-pace#2
  test('check refuses a file over its budget', () => {
    write('rules/b.md', 'one two three four\n');
    const r = run('check');
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(
      'rules/b.md holds 4 words, 2 over its budget of 2: run /rule-prune before the release',
    );
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('a rule file with no budget stops both', () => {
    write('rules/c.md', 'one\n');
    for (const cmd of ['report', 'check']) {
      const r = run(cmd);
      expect(r.status).toBe(1);
      expect(r.stdout).toContain('rules/c.md has no word budget: add it to .github/rule-budgets.json');
    }
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('a missing budget file stops both', () => {
    rmSync(join(dir, '.github/rule-budgets.json'));
    for (const cmd of ['report', 'check']) {
      const r = run(cmd);
      expect(r.status).toBe(1);
      expect(r.stdout).toContain('.github/rule-budgets.json is missing');
    }
  });

  // covers unit: rule-pruning-keeps-pace#1
  test('a budget file that is not a JSON object stops both', () => {
    write('.github/rule-budgets.json', '[]');
    for (const cmd of ['report', 'check']) {
      const r = run(cmd);
      expect(r.status).toBe(1);
      expect(r.stdout).toContain('.github/rule-budgets.json is not a JSON object');
    }
  });

  test('an unknown subcommand prints the usage', () => {
    const r = run('growth');
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('usage: rule-budget.mjs report | check | record [file]');
  });

  test('record reports a problem and exits 1', () => {
    write('docs/rule-trials.md', '## Later\n\n- Outcome: maybe\n');
    const r = run('record');
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toContain('"Later"');
  });

  test('record passes a sound record', () => {
    const r = run('record');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('rule-trials: 0 entries, no problems');
  });
});
