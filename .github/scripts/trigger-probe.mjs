// This repository's own trigger probe, not shipped to projects. Tested by
// guards/trigger-probe.test.js.
//   node .github/scripts/trigger-probe.mjs check [<dir>]
//     every command either lists at least two phrasings in its when_to_use, or is named
//     in NOT_PROBED with why
//   node .github/scripts/trigger-probe.mjs run [--only <command>] [--claude <path>] [--record <file>]
//     sets a project up from this checkout, sends each phrasing to a fresh agent, and
//     appends how many started the command they name to docs/trigger-probes.md.
//     Exits 1 on a miss, 2 (recording nothing) when the agent did not run.
import {
  readFileSync, readdirSync, appendFileSync, mkdtempSync, realpathSync, rmSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const USAGE = 'Usage: trigger-probe.mjs check [<dir>] | run [--only <command>] [--claude <path>] [--record <file>]';

export const NOT_PROBED = {
  bootstrap: 'it runs from the framework\'s checkout, before a project has the commands',
  dispatch: 'an agent runs it to hand a plan over',
  feature: 'an agent runs it to move a backlog item',
  'manual-check': 'an agent runs it when a check needs a person',
};

/** The trimmed value of the frontmatter's `when_to_use:` line, or null. */
export function whenToUse(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end < 0) return null;
  const line = lines.slice(1, end).find((l) => l.startsWith('when_to_use:'));
  return line === undefined ? null : line.slice('when_to_use:'.length).trim();
}

export function phrasingsOf(value) {
  if (value === null || value === undefined) return [];
  return [...value.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

/** @returns {{ command: string, whenToUse: string|null, phrasings: string[] }[]} */
export function commandsIn(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const value = whenToUse(readFileSync(path.join(dir, f), 'utf8'));
      return { command: f.slice(0, -3), whenToUse: value, phrasings: phrasingsOf(value) };
    });
}

export function problems(commands) {
  const out = [];
  for (const c of commands) {
    if (c.command in NOT_PROBED) continue;
    if (c.whenToUse === null || c.phrasings.length < 2) {
      out.push(`trigger-probe: commands/${c.command}.md lists ${c.phrasings.length} phrasings in when_to_use; a command the developer asks for lists at least two, or is named in NOT_PROBED with why.`);
    }
  }
  for (const c of commands) {
    const v = c.whenToUse;
    if (v !== null && (v.startsWith('"') || v.startsWith('\'') || v.includes(': ') || v.includes(' #'))) {
      out.push(`trigger-probe: commands/${c.command}.md has a when_to_use that is not a plain one-line YAML value; drop the outer quotes, ": " and " #".`);
    }
  }
  const names = new Set(commands.map((c) => c.command));
  for (const name of Object.keys(NOT_PROBED)) {
    if (!names.has(name)) out.push(`trigger-probe: NOT_PROBED names ${name}, which is not a command.`);
  }
  return out;
}

/**
 * The command the agent started: the first Skill or SlashCommand tool call in the first
 * assistant message of a stream-json transcript that holds one, without a leading `/`.
 */
export function startedCommand(stream) {
  for (const line of String(stream).split('\n')) {
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    if (!obj || obj.type !== 'assistant') continue;
    const content = obj.message?.content;
    if (!Array.isArray(content)) continue;
    const call = content.find((c) => c && c.type === 'tool_use'
      && (c.name === 'Skill' || c.name === 'SlashCommand'));
    if (!call) continue;
    const raw = call.name === 'Skill'
      ? call.input?.skill
      : String(call.input?.command ?? '').trim().split(/\s+/)[0];
    if (typeof raw !== 'string' || raw === '') return null;
    return raw.startsWith('/') ? raw.slice(1) : raw;
  }
  return null;
}

const probed = (commands) => commands.filter((c) => !(c.command in NOT_PROBED));

function cmdCheck(dir) {
  const commands = commandsIn(dir ?? path.join(ROOT, 'commands'));
  const found = problems(commands);
  if (found.length) {
    for (const p of found) console.log(p);
    process.exit(1);
  }
  const p = probed(commands).reduce((n, c) => n + c.phrasings.length, 0);
  console.log(`trigger-probe: ${commands.length} commands, ${p} phrasings, no problems`);
  process.exit(0);
}

function firstLine(text) {
  return String(text ?? '').split('\n').map((l) => l.trim()).find((l) => l !== '');
}

function cmdRun(args) {
  let only = null;
  let claude = 'claude';
  let record = path.join(ROOT, 'docs/trigger-probes.md');
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--only' && i + 1 < args.length) only = args[++i];
    else if (a === '--claude' && i + 1 < args.length) claude = args[++i];
    else if (a === '--record' && i + 1 < args.length) record = args[++i];
    else { console.log(USAGE); process.exit(1); }
  }

  const commands = commandsIn(path.join(ROOT, 'commands'));
  const found = problems(commands);
  if (found.length) {
    for (const p of found) console.log(p);
    process.exit(1);
  }
  let targets = probed(commands);
  if (only !== null) {
    targets = targets.filter((c) => c.command === only);
    if (!targets.length) {
      console.log(`trigger-probe: ${only} is not a command the developer asks for.`);
      process.exit(1);
    }
  }

  const version = spawnSync(claude, ['--version'], { encoding: 'utf8' });
  const tool = (String(version.stdout ?? '').split('\n')[0] ?? '').trim();
  const platform = `${os.type()} ${os.arch()}`;

  const scratch = mkdtempSync(path.join(os.tmpdir(), 'trigger-probe-'));
  const cleanup = () => rmSync(scratch, { recursive: true, force: true });
  spawnSync('git', ['init', '-q'], { cwd: scratch });
  const setup = spawnSync('bash', [path.join(ROOT, 'scripts/set-up-project.sh'), scratch, 'Probe'],
    { encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'] });
  if (setup.status !== 0) {
    console.log('trigger-probe: setting up the scratch project failed.');
    if (setup.stderr) console.log(setup.stderr.trimEnd());
    cleanup();
    process.exit(1);
  }

  let hits = 0;
  let total = 0;
  const misses = [];
  for (const c of targets) {
    for (const phrasing of c.phrasings) {
      const r = spawnSync(claude,
        ['-p', phrasing, '--output-format', 'stream-json', '--verbose', '--max-turns', '3'],
        { cwd: scratch, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
      const started = startedCommand(r.stdout ?? '');
      if (r.status !== 0 && started === null) {
        const why = firstLine(r.stderr) ?? firstLine(r.stdout) ?? 'no output';
        console.log(`trigger-probe: the agent did not run for "${phrasing}": ${why}`);
        cleanup();
        process.exit(2);
      }
      total += 1;
      if (started === c.command) {
        hits += 1;
        console.log(`  hit   /${c.command}  "${phrasing}"`);
      } else {
        const what = started ?? 'nothing';
        misses.push({ command: c.command, phrasing, started: what });
        console.log(`  MISS  /${c.command}  "${phrasing}"  started ${what}`);
      }
    }
  }
  console.log(`trigger-probe: ${hits} of ${total} phrasings started the command meant (${tool}, ${platform})`);

  const rev = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  const commit = rev.status === 0 && rev.stdout.trim() ? rev.stdout.trim() : 'unknown';
  const date = new Date().toISOString().slice(0, 10);
  const lines = [`## ${date} on ${commit}`, '', `- Ran on: ${tool}, ${platform}`];
  if (only !== null) lines.push(`- Only: /${only}`);
  lines.push(`- Started the command meant: ${hits} of ${total}`);
  if (misses.length === 0) lines.push('- Missed: none');
  for (const m of misses) lines.push(`- Missed: "${m.phrasing}" (/${m.command}, started ${m.started})`);
  appendFileSync(record, `\n${lines.join('\n')}\n`);

  cleanup();
  process.exit(misses.length ? 1 : 0);
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'check') cmdCheck(rest[0]);
  else if (cmd === 'run') cmdRun(rest);
  else { console.log(USAGE); process.exit(1); }
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) main();
