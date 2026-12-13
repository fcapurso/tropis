// Level: unit
/**
 * The trigger probe: every command either lists the developer's phrasings in its
 * when_to_use or is named as one an agent runs, how the command an agent started is read
 * from its transcript, and a probe run against a fake agent with its record. The script
 * is this repository's own and is not shipped.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NOT_PROBED, commandsIn, problems, startedCommand,
} from '../.github/scripts/trigger-probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '../.github/scripts/trigger-probe.mjs');
const COMMANDS = join(HERE, '../commands');
const ASKED_FOR = [
  'idea', 'next', 'refresh-board', 'sprint', 'release', 'update', 'capture-learning',
  'flush-upstream', 'scope', 'refresh-readme', 'refresh-model-tiers',
];

const temps = [];
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'trigger-probe-test-'));
  temps.push(dir);
  return dir;
};
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

const node = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

describe('the commands', () => {
  // covers unit: plain-english-requests-reach-the-right-command#1
  test('check passes on commands/, and each command the developer asks for lists two phrasings', () => {
    const r = node('check');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^trigger-probe: \d+ commands, \d+ phrasings, no problems$/m);
    const byName = Object.fromEntries(commandsIn(COMMANDS).map((c) => [c.command, c]));
    for (const name of ASKED_FOR) {
      expect(byName[name]).toBeDefined();
      expect(byName[name].phrasings.length).toBeGreaterThanOrEqual(2);
    }
    expect(byName['capture-learning'].phrasings.some((p) => p.startsWith('remember that'))).toBe(true);
  });

  // covers unit: plain-english-requests-reach-the-right-command#1
  test('problems names a command with no phrasings, a quoted when_to_use, and a NOT_PROBED name with no command', () => {
    const dir = temp();
    writeFileSync(join(dir, 'bare.md'), '---\ndescription: Nothing\n---\n\nBody.\n');
    writeFileSync(join(dir, 'quoted.md'),
      '---\ndescription: Quoted\nwhen_to_use: "say this" or "say that"\n---\n\nBody.\n');
    const found = problems(commandsIn(dir));
    expect(found).toContain('trigger-probe: commands/bare.md lists 0 phrasings in when_to_use; a command the developer asks for lists at least two, or is named in NOT_PROBED with why.');
    expect(found).toContain('trigger-probe: commands/quoted.md has a when_to_use that is not a plain one-line YAML value; drop the outer quotes, ": " and " #".');
    for (const name of Object.keys(NOT_PROBED)) {
      expect(found).toContain(`trigger-probe: NOT_PROBED names ${name}, which is not a command.`);
    }
    const r = node('check', dir);
    expect(r.status).toBe(1);
    expect(r.stdout).not.toContain('no problems');
  });
});

describe('startedCommand', () => {
  const assistant = (...content) => JSON.stringify({ type: 'assistant', message: { content } });
  const call = (name, input) => ({ type: 'tool_use', name, input });

  // covers unit: plain-english-requests-reach-the-right-command#2
  test('reads a Skill call, a SlashCommand call, the first of two, and nothing', () => {
    const init = JSON.stringify({ type: 'system', subtype: 'init' });
    expect(startedCommand([init, assistant(call('Skill', { skill: 'release' }))].join('\n'))).toBe('release');
    expect(startedCommand(assistant(call('SlashCommand', { command: '/idea dark board' })))).toBe('idea');
    expect(startedCommand([
      assistant({ type: 'text', text: 'Looking.' }, call('Read', { file_path: 'x' })),
      assistant(call('Skill', { skill: 'next' }), call('Skill', { skill: 'sprint' })),
      assistant(call('Skill', { skill: 'idea' })),
    ].join('\n'))).toBe('next');
    expect(startedCommand([init, assistant({ type: 'text', text: 'Done.' })].join('\n'))).toBeNull();
    expect(startedCommand('not json\n{"type":\n')).toBeNull();
  });
});

describe('run, against a fake agent', () => {
  const fake = (body) => {
    const dir = temp();
    const file = join(dir, 'claude');
    writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const answering = fake([
    'if [ "$1" = "--version" ]; then echo "9.9.9 (Fake)"; exit 0; fi',
    'if [ "$2" = "release" ]; then skill=release; else skill=idea; fi',
    'printf \'{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Skill","input":{"skill":"%s"}}]}}\\n\' "$skill"',
  ].join('\n'));
  let first;
  let record;

  beforeAll(() => {
    const dir = temp();
    mkdirSync(join(dir, 'docs'));
    record = join(dir, 'docs', 'trigger-probes.md');
    writeFileSync(record, '# Trigger probes\n');
    first = node('run', '--only', 'release', '--claude', answering, '--record', record);
  });

  // covers integration: plain-english-requests-reach-the-right-command#2
  test('prints a hit, a miss naming what started, and the summary with the tool', () => {
    expect(first.status).toBe(1);
    expect(first.stdout).toContain('  hit   /release  "release"');
    expect(first.stdout).toContain('  MISS  /release  "cut a release"  started idea');
    expect(first.stdout).toMatch(/trigger-probe: 1 of 3 phrasings started the command meant \(9\.9\.9 \(Fake\), \S+ \S+\)/);
  });

  // covers integration: plain-english-requests-reach-the-right-command#3
  test('appends the run to the record', () => {
    const text = readFileSync(record, 'utf8');
    expect(text).toMatch(/^## \d{4}-\d{2}-\d{2} on \S+$/m);
    expect(text).toContain('- Ran on: 9.9.9 (Fake), ');
    expect(text).toContain('- Only: /release');
    expect(text).toContain('- Started the command meant: 1 of 3');
    expect(text).toContain('- Missed: "cut a release" (/release, started idea)');
  });

  // covers integration: plain-english-requests-reach-the-right-command#2
  test('exits 2 and records nothing when the agent does not run', () => {
    const broken = fake([
      'if [ "$1" = "--version" ]; then echo "9.9.9 (Fake)"; exit 0; fi',
      'echo "Not logged in" >&2',
      'exit 1',
    ].join('\n'));
    const missing = join(temp(), 'trigger-probes.md');
    const r = node('run', '--only', 'release', '--claude', broken, '--record', missing);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('trigger-probe: the agent did not run for "release": Not logged in');
    expect(existsSync(missing)).toBe(false);
  });

  // covers unit: plain-english-requests-reach-the-right-command#2
  test('refuses an --only that names no command the developer asks for', () => {
    const r = node('run', '--only', 'dispatch', '--claude', answering, '--record', join(temp(), 'r.md'));
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('trigger-probe: dispatch is not a command the developer asks for.');
  });
});
