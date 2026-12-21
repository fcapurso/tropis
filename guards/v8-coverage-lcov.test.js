// Level: unit
/**
 * The converter of raw V8 coverage into this repository's lcov.info
 * (.github/scripts/v8-coverage-lcov.mjs): a script a guard starts as a child process is
 * counted, a copy that differs from the source is skipped, and a source file nothing loaded
 * is listed with every line uncovered. Not shipped.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeLcov } from '../.github/scripts/v8-coverage-lcov.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '../.github/scripts/v8-coverage-lcov.mjs');
const TOOLS = join(process.cwd(), 'node_modules');

const TWO_WAYS = [
  'const arg = process.argv[2];',
  'if (arg === "yes") {',
  '  console.log("yes");',
  '} else {',
  '  console.log("no");',
  '}',
  '',
].join('\n');

let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'v8-lcov-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

/** A source folder holding `files`, and the raw folder a child run of `copy` wrote. */
function setup(files, copyPath, copyText, args = ['yes']) {
  const scripts = join(dir, 'source/scripts');
  mkdirSync(scripts, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(scripts, name), text);
  const copy = join(dir, 'project', copyPath);
  mkdirSync(dirname(copy), { recursive: true });
  writeFileSync(copy, copyText);
  const raw = join(dir, 'raw');
  const ran = spawnSync(process.execPath, [copy, ...args], {
    env: { ...process.env, NODE_V8_COVERAGE: raw }, encoding: 'utf8',
  });
  expect(ran.status).toBe(0);
  return { scripts, raw, out: join(dir, 'out') };
}

/** LF, LH, BRF, BRH of one `SF:` record of an lcov file. */
function record(lcov, file) {
  const block = lcov.split('end_of_record').find((b) => b.includes(`SF:${file}\n`));
  const get = (key) => Number(new RegExp(`^${key}:(\\d+)$`, 'm').exec(block)[1]);
  return { LF: get('LF'), LH: get('LH'), BRF: get('BRF'), BRH: get('BRH') };
}

describe('v8-coverage-lcov', () => {
  // covers unit: tropis-coverage-counts-child-processes#1
  test('counts a script a guard ran as a child process, from its copy in a project', async () => {
    const { scripts, raw, out } = setup({ 'two.mjs': TWO_WAYS }, '.tropis/scripts/two.mjs', TWO_WAYS);
    const r = await writeLcov({ raw, scripts, out, tools: TOOLS });
    const lcov = readFileSync(join(out, 'lcov.info'), 'utf8');
    const rec = record(lcov, 'scripts/two.mjs');
    expect(r.skipped).toEqual([]);
    expect(rec.LH).toBeGreaterThan(0);
    expect(rec.LH).toBeLessThan(rec.LF);
    expect(rec.BRH).toBeGreaterThan(0);
    expect(rec.BRH).toBeLessThan(rec.BRF);
  });

  test('adds up the runs of several processes', async () => {
    const { scripts, raw, out } = setup({ 'two.mjs': TWO_WAYS }, '.tropis/scripts/two.mjs', TWO_WAYS);
    const again = spawnSync(process.execPath, [join(dir, 'project/.tropis/scripts/two.mjs'), 'no'], {
      env: { ...process.env, NODE_V8_COVERAGE: raw }, encoding: 'utf8',
    });
    expect(again.status).toBe(0);
    await writeLcov({ raw, scripts, out, tools: TOOLS });
    const rec = record(readFileSync(join(out, 'lcov.info'), 'utf8'), 'scripts/two.mjs');
    expect(rec.LH).toBe(rec.LF);
    expect(rec.BRH).toBe(rec.BRF);
  });

  test('skips a copy that differs from the source, naming it, and counts nothing for it', async () => {
    const { scripts, raw, out } = setup({ 'two.mjs': TWO_WAYS }, 'scripts/two.mjs', `${TWO_WAYS}// planted\n`);
    const r = await writeLcov({ raw, scripts, out, tools: TOOLS });
    expect(r.skipped).toEqual([expect.stringMatching(/two\.mjs differs from the source/)]);
    const rec = record(readFileSync(join(out, 'lcov.info'), 'utf8'), 'scripts/two.mjs');
    expect(rec.LH).toBe(0);
  });

  test('lists a source file nothing loaded, with every line uncovered', async () => {
    const { scripts, raw, out } = setup({ 'two.mjs': TWO_WAYS, 'idle.mjs': TWO_WAYS }, 'scripts/two.mjs', TWO_WAYS);
    await writeLcov({ raw, scripts, out, tools: TOOLS });
    const rec = record(readFileSync(join(out, 'lcov.info'), 'utf8'), 'scripts/idle.mjs');
    expect(rec.LF).toBeGreaterThan(0);
    expect(rec.LH).toBe(0);
  });

  test('ignores a file outside a scripts or hooks folder, and a file the source does not have', async () => {
    const { scripts, raw, out } = setup({ 'two.mjs': TWO_WAYS }, 'other/two.mjs', TWO_WAYS);
    const r = await writeLcov({ raw, scripts, out, tools: TOOLS });
    expect(r.entries).toBe(0);
    expect(record(readFileSync(join(out, 'lcov.info'), 'utf8'), 'scripts/two.mjs').LH).toBe(0);
  });

  // covers unit: tropis-coverage-counts-child-processes#2
  test('counts a script that starts with a shebang line from a process that never saw the line', async () => {
    const text = `#!/usr/bin/env node\n${TWO_WAYS}`;
    const scripts = join(dir, 'source/scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(join(scripts, 'bang.mjs'), text);
    const raw = join(dir, 'raw');
    mkdirSync(raw);
    const line = '#!/usr/bin/env node'.length;
    const at = text.indexOf('console.log("yes")') - line;
    const url = `file://${join(dir, 'project/scripts/bang.mjs')}`;
    const functions = [{ functionName: '', isBlockCoverage: true, ranges: [
      { startOffset: 0, endOffset: text.length - line, count: 1 },
      { startOffset: at + 'console.log("yes");'.length + 1, endOffset: text.length - line, count: 0 },
    ] }];
    writeFileSync(join(raw, 'coverage-1.json'), JSON.stringify({ result: [{ scriptId: '1', url, functions }] }));
    const r = await writeLcov({ raw, scripts, out: join(dir, 'out'), tools: TOOLS });
    expect(r.skipped).toEqual([]);
    expect(r.entries).toBe(1);
    const rec = record(readFileSync(join(dir, 'out/lcov.info'), 'utf8'), 'scripts/bang.mjs');
    expect(rec.LH).toBeGreaterThan(0);
  });

  test('the command line exits 1 when nothing was counted', () => {
    const { scripts, out } = setup({ 'two.mjs': TWO_WAYS }, 'other/two.mjs', TWO_WAYS);
    const none = spawnSync(process.execPath, [SCRIPT, '--raw', join(dir, 'raw'), '--scripts', scripts, '--out', out, '--tools', TOOLS], { encoding: 'utf8' });
    expect(none.status).toBe(1);
    expect(none.stderr).toMatch(/no coverage of .* found/);
  });

  test('the command line prints what it counted, and says its usage when given nothing', () => {
    const { scripts, raw, out } = setup({ 'two.mjs': TWO_WAYS }, 'scripts/two.mjs', TWO_WAYS);
    const ok = spawnSync(process.execPath, [SCRIPT, '--raw', raw, '--scripts', scripts, '--out', out, '--tools', TOOLS], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(readFileSync(join(out, 'lcov.info'), 'utf8')).toMatch(/^SF:scripts\/two\.mjs$/m);
    expect(ok.stdout).toMatch(/^v8-coverage-lcov: 1 files, 1 entries from 1 processes, 0 skipped/);
    const bad = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/usage: node \.github\/scripts\/v8-coverage-lcov\.mjs/);
  });
});
