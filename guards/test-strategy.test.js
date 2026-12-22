// Level: unit
/**
 * The test strategy page: the template Tropis ships, the setup and update steps that
 * draft it, and the planning rule that has a plan name its test levels from it.
 *
 * The page's levels are the ones the board's coverage counts (FW-082), read here from
 * scripts/coverage.js, so a level renamed there and not in the template, or in the
 * rule, fails this guard instead of leaving pages and plans naming levels nothing
 * counts. Checks the source in this repository: the template, the commands and the
 * rule are read beside the guard.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { LEVELS, levelName } from '../scripts/coverage.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(resolve(here, '..', path), 'utf8');
const NAMES = LEVELS.map(levelName);
const PAGE = '`docs/playbooks/test-strategy.md`';
const TEMPLATE = '`.tropis/templates/test-strategy.md`';

// The text from a heading to the next heading of the same depth or higher.
function section(text, heading) {
  const start = text.indexOf(`${heading}\n`);
  if (start < 0) return null;
  const depth = heading.match(/^#+/)[0].length;
  const rest = text.slice(start + heading.length + 1);
  const next = rest.search(new RegExp(`^#{1,${depth}} `, 'm'));
  return next < 0 ? rest : rest.slice(0, next);
}

// The body rows of the first Markdown table in a text, as arrays of trimmed cells.
function tableRows(text) {
  const lines = text.split('\n').filter((l) => l.startsWith('|'));
  return lines.slice(2).map((l) => l.slice(1, -1).split('|').map((c) => c.trim()));
}

describe('the test strategy template', () => {
  const template = read('templates/test-strategy.md');

  // covers unit: test-strategy-page-is-drafted#1
  it('has its sections in order', () => {
    const headings = template.match(/^## .*$/gm);
    expect(headings).toEqual([
      '## Principles',
      '## Test levels',
      '## Which levels a change needs',
      '## Where tests and test data live',
      '## Data kept between versions',
      '## What is deliberately not covered',
    ]);
  });

  // covers unit: test-strategy-page-is-drafted#1
  it('states each principle', () => {
    const principles = section(template, '## Principles');
    for (const phrase of [
      'tested once, in the cheapest place that can see it',
      'checked on a schedule',
      'never blocking a merge',
      'Nothing is retried',
      'lowest level that would have caught it',
    ]) expect(principles).toContain(phrase);
  });

  // covers unit: test-strategy-page-is-drafted#1, test-strategy-page-is-drafted#4
  it('has one row per level the coverage counts, in its order, with what, when, blocking and where', () => {
    const levels = section(template, '## Test levels');
    expect(levels).toContain('| Level | What it proves | When it runs | Blocks a merge | Where its tests live |');
    expect(tableRows(levels).map((row) => row[0])).toEqual(NAMES.map((n) => `\`${n}\``));
  });

  // covers unit: test-strategy-page-is-drafted#1, test-strategy-page-is-drafted#4
  it('maps change types to levels using only the level names the coverage counts', () => {
    const changes = section(template, '## Which levels a change needs');
    const rows = tableRows(changes);
    expect(rows.length).toBeGreaterThan(3);
    const named = rows.flatMap((row) => [...row[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((n) => !NAMES.includes(n))).toEqual([]);
  });

  // covers unit: test-strategy-page-is-drafted#1
  it('says where tests and their data live, and what is not covered and why', () => {
    expect(section(template, '## Where tests and test data live')).toMatch(/test\s+data/);
    expect(section(template, '## What is deliberately not covered')).toMatch(/why/);
  });
});

describe('setup and update draft the page', () => {
  // covers unit: test-strategy-page-is-drafted#2
  it('setup installs the template', () => {
    expect(read('scripts/set-up-project.sh')).toContain('"$BP"/templates/test-strategy.md');
  });

  // covers unit: test-strategy-page-is-drafted#2
  it('both bootstrap texts draft the page from the pipeline stages and ask the developer to confirm it', () => {
    for (const [path, heading] of [['commands/bootstrap.md', '## Stage 3c'], ['bootstrap.md', '## Step 3b']]) {
      const text = read(path);
      const start = text.search(new RegExp(`^${heading} `, 'm'));
      expect(start).toBeGreaterThan(-1);
      const step = text.slice(start, text.indexOf('\n## ', start + 1));
      expect(step).toContain(TEMPLATE);
      expect(step).toContain(PAGE);
      expect(step).toContain('`pipeline/<stage>.sh`');
      expect(step).toMatch(/confirm/);
      expect(step).toMatch(/already exists/);
    }
  });

  // covers unit: test-strategy-page-is-drafted#2
  // covers unit: update-offers-how-to-adopt-each-new-feature#5
  // covers unit: update-offers-how-to-adopt-each-new-feature#6
  it('an update offers it with the optional features, whichever take added the template', () => {
    const stage = section(read('commands/update.md'), '## Stage 6 — Finish what the take left');
    expect(stage).toContain('node .tropis/scripts/optional-features.mjs');
    expect(stage).not.toContain(TEMPLATE);
    const list = read('templates/optional-features.yaml');
    const from = list.indexOf('  - id: test-strategy-page\n');
    expect(from).toBeGreaterThan(-1);
    const offer = list.slice(from, list.indexOf('\n  - id: ', from));
    expect(offer).toContain(TEMPLATE);
    expect(offer).toContain(PAGE);
  });
});

describe('the planning rule', () => {
  const rule = read('rules/planning.md');
  const clause = section(rule, '## A plan names the test levels its change needs');

  // covers unit: test-strategy-page-is-drafted#3
  it('has a plan name its test levels from the page', () => {
    expect(clause).not.toBeNull();
    expect(clause).toContain(PAGE);
    expect(clause).toContain('`## Test levels`');
  });

  // covers unit: test-strategy-page-is-drafted#4
  it('names every level the coverage counts', () => {
    expect(NAMES.filter((n) => !clause.includes(`\`${n}\``))).toEqual([]);
  });
});
