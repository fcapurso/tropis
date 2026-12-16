// Level: unit
/**
 * Verification entries, one file each under docs/verification/: the name an entry's file
 * takes, how an old newest-first log splits into entries, and the text the board's by-hand
 * level reads from the folder and from a log an update has not yet moved.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LEGACY_LOG, VERIFICATION_DIR, entryFileName, splitLog, verificationText,
} from '../scripts/verification.js';
import { manualCovers } from '../scripts/coverage.js';

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const project = (files) => {
  const root = mkdtempSync(join(tmpdir(), 'verification-'));
  roots.push(root);
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(join(root, rel, '..'), { recursive: true });
    writeFileSync(join(root, rel), body);
  }
  return root;
};

const FENCE = '```';
const HEAD = [
  '# Manual verification log',
  '',
  'Intro.',
  '',
  '## Entry template',
  '',
  `${FENCE}markdown`,
  '### YYYY-MM-DD — <what was checked> (<kind>)',
  '',
  '- **Result:** pending',
  FENCE,
  '',
  '## Entries',
  '',
].join('\n');
const ENTRY_A = [
  '### 2026-12-02 — The board shows bands (visual)',
  '',
  '- **Result:** fail — step 1: nothing',
  '',
  '#### Round 2 — 2026-12-03 — fixed',
  '',
  '- **Result:** pass',
  '',
].join('\n');
const ENTRY_B = [
  '### 2026-12-01 — Setup prints the steps',
  '',
  '- **Result:** pending',
  '',
].join('\n');

describe('the name of an entry file', () => {
  // covers unit: verification-log-entries-do-not-collide#1
  it('is the date and a slug of the subject, the kinds dropped', () => {
    expect(entryFileName('### 2026-12-02 — The board shows bands (visual | functional)', new Set()))
      .toBe('2026-12-02-the-board-shows-bands.md');
    expect(entryFileName('2026-12-02 — Setup', new Set())).toBe('2026-12-02-setup.md');
  });

  it('makes each run of other characters one dash and trims them', () => {
    expect(entryFileName('### 2026-12-02 — `/release` — Step 1: staging!', new Set()))
      .toBe('2026-12-02-release-step-1-staging.md');
  });

  it('cuts the slug to 60 characters and trims it again', () => {
    const subject = `${'a'.repeat(59)} bcd`;
    const name = entryFileName(`### 2026-12-02 — ${subject}`, new Set());
    expect(name).toBe(`2026-12-02-${'a'.repeat(59)}.md`);
    const long = entryFileName(`### 2026-12-02 — ${'x'.repeat(80)}`, new Set());
    expect(long).toBe(`2026-12-02-${'x'.repeat(60)}.md`);
  });

  it('is entry when the slug is empty, and undated with no leading date', () => {
    expect(entryFileName('### 2026-12-02 — !!! (visual)', new Set())).toBe('2026-12-02-entry.md');
    expect(entryFileName('### A check with no date', new Set())).toBe('undated-a-check-with-no-date.md');
  });

  it('takes -2, -3 when the name is taken, without adding to the set', () => {
    const taken = new Set(['2026-12-02-setup.md', '2026-12-02-setup-2.md']);
    expect(entryFileName('### 2026-12-02 — Setup', taken)).toBe('2026-12-02-setup-3.md');
    expect(taken.size).toBe(2);
  });
});

describe('splitting a log', () => {
  // covers unit: verification-log-entries-do-not-collide#4
  it('ignores the fenced template, starts at ## Entries, keeps rounds and order', () => {
    const entries = splitLog(`${HEAD}${ENTRY_A}\n${ENTRY_B}`);
    expect(entries.map((e) => e.heading)).toEqual([
      '### 2026-12-02 — The board shows bands (visual)',
      '### 2026-12-01 — Setup prints the steps',
    ]);
    expect(entries[0].text).toBe(ENTRY_A);
    expect(entries[1].text).toBe(ENTRY_B);
    expect(entries[0].text).toContain('#### Round 2');
  });

  it('reads every entry outside a fence when there is no ## Entries heading', () => {
    const entries = splitLog(`# Log\n\n${ENTRY_B}\n\n\n`);
    expect(entries).toEqual([{ heading: '### 2026-12-01 — Setup prints the steps', text: ENTRY_B }]);
  });

  it('finds no entry in a head alone', () => {
    expect(splitLog(HEAD)).toEqual([]);
  });
});

describe('the text the by-hand level reads', () => {
  const passed = [
    '### 2026-12-04 — A passes',
    '',
    '- **Result:** pass',
    '- **Closes:** `open-a` — "Shows it."',
    '',
  ].join('\n');
  const catalog = [{ id: 'open-a', status: 'building', acceptanceCriteria: ['Shows it.'] }];

  it('names the folder and the old log', () => {
    expect(VERIFICATION_DIR).toBe('docs/verification');
    expect(LEGACY_LOG).toBe('docs/verification-log.md');
  });

  // covers unit: verification-log-entries-do-not-collide#2
  it('reads the folder, skipping README.md, by name descending', () => {
    const root = project({
      'docs/verification/README.md': HEAD,
      'docs/verification/2026-12-01-setup-prints-the-steps.md': ENTRY_B,
      'docs/verification/2026-12-04-a-passes.md': passed,
    });
    expect(verificationText(root)).toBe(`${passed}\n${ENTRY_B}`);
    expect(manualCovers(verificationText(root), catalog)).toEqual(new Set(['open-a#1']));
  });

  it('reads a log alone', () => {
    const root = project({ 'docs/verification-log.md': `${HEAD}${ENTRY_B}` });
    expect(verificationText(root)).toBe(`${HEAD}${ENTRY_B}`);
  });

  it('reads the log first, then the folder', () => {
    const root = project({
      'docs/verification-log.md': `${HEAD}${ENTRY_B}`,
      'docs/verification/2026-12-04-a-passes.md': passed,
    });
    expect(verificationText(root)).toBe(`${HEAD}${ENTRY_B}\n${passed}`);
    expect(manualCovers(verificationText(root), catalog)).toEqual(new Set(['open-a#1']));
  });

  it('is empty with neither', () => {
    expect(verificationText(project({ 'README.md': 'x' }))).toBe('');
    expect(verificationText(project({ 'docs/verification/README.md': HEAD }))).toBe('');
  });
});
