#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Whether a pull request adds the value of one of the project's saved secrets
 * (framework/DECISIONS.md, FW-163). The workflow tropis-saved-secrets.yml runs it from the
 * default branch, on GitHub, one step for each command:
 *
 *   saved-secrets.mjs prepare
 *       Reads the event, sets the result to pending, and says whether to compare: not for a
 *       fork's pull request, nor in a public repository. Fetches what the checkout lacks.
 *       Needs GH_TOKEN. Writes `compare` and `said` as step outputs.
 *   saved-secrets.mjs compare
 *       The only step that is given the values, as JSON in TROPIS_SECRETS. Exit 1 on a hit
 *       or when it could not finish. Writes `said`.
 *   saved-secrets.mjs report
 *       Sets the result, the commit status `saved secrets` on the pull request's head, from
 *       TROPIS_PREPARED and TROPIS_COMPARED (the steps' outcomes), TROPIS_COMPARE and
 *       TROPIS_SAID (their outputs). Needs GH_TOKEN. A status it cannot set only warns: a
 *       required check that is missing holds the merge.
 *   saved-secrets.mjs record
 *       Adds this workflow's entry to .github/workflow-triggers.yaml, for setup. Exit 1 when the
 *       file has a shape it cannot add to.
 *   saved-secrets.mjs remove
 *       Deletes this workflow and its entry, for a public repository, where GitHub blocks the
 *       event that starts it, and for a project that does without the check. Exit 1 when the
 *       entry is left to take out by hand.
 *
 * No output holds a value, the text of a line or an error's own message: `JSON.parse` for
 * one quotes what it was given. Exit 2 on a wrong argument. Node.js alone, and starts only
 * git, once the values have left the environment.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsError, evidenceSettings } from './evidence-check.mjs';
import { createSearch } from './find-secrets.mjs';
import { MESSAGE, Unread, eventCommits, readAdded } from './known-keys.mjs';
import { RUN_TOKEN, SECRETS_LIST, SecretsError, readSecrets } from './stage-secrets.mjs';

const LINE = 'saved-secrets:';
/** The commit status a project makes required. Renaming it leaves every such project waiting for the old one. */
export const STATUS = 'saved secrets';
export const WORKFLOW = 'tropis-saved-secrets.yml';
const RECORD = '.github/workflow-triggers.yaml';
const MOST_IN_SUMMARY = 100;
const USAGE = 'usage: node .tropis/scripts/saved-secrets.mjs prepare | compare | report | record | remove\n';

/** Why a pull request is not compared at all, or null. */
export function leftAlone(event) {
  const from = event.pull_request?.head?.repo?.full_name;
  if (event.repository?.private !== true) return 'in a public repository the result would tell anyone which guess at a secret was right';
  if (!from || from !== event.repository.full_name) return 'the pull request comes from a fork, and the result would tell an outsider which guess at a secret was right';
  return null;
}

/** A path as one line that cannot end a code span. */
// eslint-disable-next-line no-control-regex
const shown = (path) => path.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029`]/g, '?');

/** The ways added text can read, from one character for each byte, as git's output is held. */
function readings(bytes) {
  const plain = bytes.replaceAll('\0', '');
  const text = Buffer.from(plain, 'latin1').toString('utf8');
  const all = text.includes('\ufffd') ? [text, plain] : [text];
  return all.flatMap((one) => (one.includes('\r\n') ? [one, one.replaceAll('\r\n', '\n')] : [one]));
}

/** The added lines of one hunk, those next to each other as one text. */
function* runsOf(lines) {
  let run = [];
  for (const { text, added } of lines) {
    if (added !== false) run.push(text);
    else if (run.length > 0) {
      yield run.join('\n');
      run = [];
    }
  }
  if (run.length > 0) yield run.join('\n');
}

/**
 * Compares what the commits add with the values.
 * @param {string} root
 * @param {string[]} revisions as `git log` takes them
 * @param {{ inValues: (text: string) => string[] }} search from `createSearch`
 * @returns {Promise<{ file: string | null, kinds: string[] }[]>} each file once, null for
 *   those whose own name holds a value
 */
export async function compareCommits(root, revisions, search) {
  const found = new Map();
  const names = new Map();
  await readAdded(root, revisions, ({ file, lines }) => {
    if (!names.has(file)) names.set(file, file === MESSAGE ? [] : search.inValues(file));
    const inName = names.get(file);
    const kinds = new Set(inName);
    for (const run of runsOf(lines)) for (const text of readings(run)) for (const kind of search.inValues(text)) kinds.add(kind);
    if (kinds.size === 0) return;
    const key = inName.length > 0 ? null : file;
    found.set(key, new Set([...(found.get(key) ?? []), ...kinds]));
  });
  return [...found].map(([file, kinds]) => ({ file, kinds: [...kinds] }));
}

/** The names `pipeline/secrets.txt` holds that GitHub did not give; none when the list cannot be read, which the framework checks say. */
function notGiven(root, secrets) {
  let list;
  try {
    list = readSecrets(root);
  } catch (error) {
    if (error instanceof SecretsError) return [];
    throw error;
  }
  if (list === null) return [];
  const given = new Set(Object.keys(secrets).map((name) => name.toUpperCase()));
  return [...new Set([...Object.values(list.jobs).flat(), ...list.productionOnly])]
    .filter((name) => name !== RUN_TOKEN && !given.has(name.toUpperCase())).sort();
}

/**
 * The comparison for one event.
 * @param {string} root the default branch's checkout
 * @param {object} event the pull request event
 * @param {Record<string, unknown>} given the secrets by name, as `toJSON(secrets)` gives them
 * @returns {Promise<{ exit: number, said: string, lines: string[] }>} `said` is short, and the same for every value
 */
export async function compareEvent(root, event, given) {
  const why = leftAlone(event);
  if (why !== null) return { exit: 0, said: 'Not compared: a fork or a public repository', lines: [`not compared: ${why}`] };
  // The run's own token is made for the run, so no commit can hold it.
  const secrets = Object.fromEntries(Object.entries(given).filter(([name, value]) => name.toLowerCase() !== RUN_TOKEN && value));
  const { notPasswords } = evidenceSettings(root);
  const search = createSearch({ secrets, notPasswords });
  const missing = notGiven(root, secrets);
  const left = [];
  const add = (label, names) => {
    if (names.length > 0) left.push(`left out, ${label}: ${names.join(', ')}`);
  };
  add('marked as not a password in .tropis/project.json', search.unsearched);
  add('too short to search for safely', search.tooShort);
  add(`named in ${SECRETS_LIST} and not given to this run, because only a GitHub environment holds them or they are not set`, missing);
  if (Object.keys(secrets).length === 0) {
    return {
      exit: 0,
      said: 'Not compared: GitHub gave this run no secrets',
      lines: ['not compared: GitHub gave this run no secrets, because the repository has none or, as for some of Dependabot\'s pull requests, it withholds them', ...left],
    };
  }
  if (search.searched === 0) {
    return { exit: 0, said: 'Not compared: no secret here can be searched for', lines: ['not compared: every secret given is left out', ...left] };
  }
  const { revisions } = eventCommits(root, 'pull_request_target', event);
  const hits = await compareCommits(root, revisions, search);
  const count = `${search.searched} saved ${search.searched === 1 ? 'secret' : 'secrets'}`;
  if (hits.length === 0) {
    return { exit: 0, said: `Compared with ${count}: none found`, lines: [`compared this pull request's commits with ${count} and found none`, ...left] };
  }
  return {
    exit: 1,
    said: 'A saved secret is in this pull request: replace it',
    lines: [
      ...hits.map(({ file, kinds }) => `${file === null ? 'a file whose name is not shown, because it holds one,' : shown(file)} holds ${kinds.join(', ')}`),
      'replace the secret where it was issued, and save the new value on GitHub: once pushed, the old one stays in the history, and taking it out in a later commit does not remove it. '
        + 'Then run this check again: it compares with the new value. A secret that is no password can be marked so, under "evidence" in .tropis/project.json on the main branch',
      ...left,
    ],
  };
}

/** The type of an error, and nothing it says. */
const typeOf = (error) => /^[A-Z]\w{0,40}$/.exec(error?.constructor?.name ?? '')?.[0] ?? 'Error';

/** Why a command could not finish, in words that are safe to print. */
const whyNot = (error) => (error instanceof Unread || error instanceof SettingsError ? error.message : `${typeOf(error)}, whose own message is not shown`);

function readEvent(env) {
  try {
    return JSON.parse(readFileSync(env.GITHUB_EVENT_PATH ?? '', 'utf8'));
  } catch {
    throw new Unread('the event file, GITHUB_EVENT_PATH, could not be read');
  }
}

function output(env, name, value) {
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function say(env, lines, stream = process.stdout) {
  stream.write(lines.map((line) => `${LINE} ${line}\n`).join(''));
  if (!env.GITHUB_STEP_SUMMARY) return;
  const more = lines.length - MOST_IN_SUMMARY;
  appendFileSync(env.GITHUB_STEP_SUMMARY, `**Saved secrets.**\n\n${lines.slice(0, MOST_IN_SUMMARY).map((line) => `- ${line.replace(/[<>|*_[\]\\]/g, '\\$&')}\n`).join('')}${more > 0 ? `- and ${more} more, in the job's log\n` : ''}\n`);
}

/** Sets the commit status. Returns whether GitHub took it. */
async function setStatus(env, event, state, description) {
  const sha = event.pull_request?.head?.sha;
  const repository = event.repository?.full_name;
  try {
    const answer = await fetch(`${env.GITHUB_API_URL}/repos/${repository}/statuses/${sha}`, {
      method: 'POST',
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${env.GH_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        state, context: STATUS, description: description.slice(0, 140), target_url: `${env.GITHUB_SERVER_URL}/${repository}/actions/runs/${env.GITHUB_RUN_ID}`,
      }),
    });
    if (answer.ok) return true;
    process.stdout.write(`::warning::The result "${STATUS}" could not be set: GitHub answered ${answer.status}. Where it is required, the merge waits.\n`);
  } catch (error) {
    process.stdout.write(`::warning::The result "${STATUS}" could not be set: ${typeOf(error)}. Where it is required, the merge waits.\n`);
  }
  return false;
}

async function prepare(root, env) {
  const event = readEvent(env);
  await setStatus(env, event, 'pending', 'Comparing with the saved secrets');
  const why = leftAlone(event);
  if (why !== null) {
    say(env, [`not compared: ${why}`]);
    output(env, 'said', 'Not compared: a fork or a public repository');
    output(env, 'compare', 'no');
    return 0;
  }
  // The checkout kept no token: only the fetches of this step get one.
  Object.assign(process.env, {
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: `http.${env.GITHUB_SERVER_URL}/.extraheader`,
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${env.GH_TOKEN}`).toString('base64')}`,
  });
  eventCommits(root, 'pull_request_target', event);
  output(env, 'compare', 'yes');
  return 0;
}

async function compare(root, env) {
  const held = env.TROPIS_SECRETS;
  // Before git starts: a program this one starts must not inherit the values.
  delete env.TROPIS_SECRETS;
  if (held === undefined) throw new Unread('the step has no TROPIS_SECRETS');
  const { exit, said, lines } = await compareEvent(root, readEvent(env), JSON.parse(held));
  say(env, lines, exit === 0 ? process.stdout : process.stderr);
  output(env, 'said', said);
  return exit;
}

/** The status for what the steps did. Anything but a finished comparison, or a reason for none, is an error. */
export function resultOf({ prepared, compare: asked, compared, said }) {
  if (prepared === 'success' && asked === 'no') return { state: 'success', description: said };
  if (prepared === 'success' && asked === 'yes' && said && compared === 'success') return { state: 'success', description: said };
  if (prepared === 'success' && asked === 'yes' && said && compared === 'failure') return { state: 'failure', description: said };
  return { state: 'error', description: 'The comparison did not finish: see its run' };
}

async function report(env) {
  const { state, description } = resultOf({
    prepared: env.TROPIS_PREPARED, compare: env.TROPIS_COMPARE, compared: env.TROPIS_COMPARED, said: env.TROPIS_SAID,
  });
  if (await setStatus(env, readEvent(env), state, description)) process.stdout.write(`${LINE} ${STATUS}: ${state}\n`);
  return 0;
}

const ENTRY = `  - workflow: ${WORKFLOW}\n`;

/** This workflow's entry as the shipped template holds it: the last one. */
export const entryIn = (template) => template.slice(template.indexOf(ENTRY));

/** A line that names this workflow as an entry's `workflow`, in any quotes, or in a flow map of one line. */
const NAMED = new RegExp(`^\\s*(?:- *)?(?:\\{(?:[^}#]*,)? *)?["']?workflow["']?:\\s*["']?${WORKFLOW.replaceAll('.', '\\.')}["']?\\s*(?:[,}#]|$)`, 'm');

/**
 * A project's record of triggers with this workflow's entry.
 * @param {string | null} text the record, or null for none
 * @param {string} template the shipped workflow-triggers.yaml
 * @returns {string | null} the same text when the entry is there, null when it cannot be
 *   added safely
 */
export function withEntry(text, template) {
  const entry = entryIn(template);
  if (text === null) return `${template.slice(0, template.indexOf('\ntriggers:\n'))}\ntriggers:\n${entry}`;
  if (NAMED.test(text)) return text;
  const end = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  while (lines.length > 0 && lines.at(-1).trim() === '') lines.pop();
  const at = lines.findIndex((line) => /^triggers:\s*(?:\[\s*\]\s*)?(?:#.*)?$/.test(line));
  if (at < 0) return null;
  const after = lines.slice(at + 1);
  // Another key, or the end of the document, after the list: the end of the file is not its end.
  if (after.some((line) => /^(?:[^\s#-]|---|\.\.\.)/.test(line))) return null;
  const item = after.find((line) => line.trim() !== '' && !/^\s*#/.test(line));
  const indent = /^( *)- /.exec(item ?? '  - ')?.[1];
  if (indent === undefined || (item !== undefined && /\[/.test(lines[at].replace(/#.*/, '')))) return null;
  lines[at] = lines[at].replace(/\[\s*\]\s*/, '').trimEnd();
  const added = entry.trimEnd().split('\n').map((line) => `${indent}${line.slice(2)}`);
  return [...lines, ...added, ''].join(end);
}

/**
 * Records the trigger in a project that has the workflow.
 * @returns {'none' | 'there' | 'added' | 'cannot'} `none`: the project has no such workflow
 */
export function recordTrigger(root, template) {
  if (!existsSync(join(root, '.github/workflows', WORKFLOW))) return 'none';
  const path = join(root, RECORD);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const after = withEntry(before, template);
  if (after === null) return 'cannot';
  if (after === before) return 'there';
  writeFileSync(path, after);
  return 'added';
}

/**
 * A project's record of triggers without this workflow's entry. Every other line stays.
 * @param {string} text the record
 * @returns {string | null} the same text when no entry is there, null when it cannot be
 *   taken out safely
 */
export function withoutEntry(text) {
  const lines = text.split('\n');
  // A list written on the key's own line is not one this edits.
  if (lines.some((line) => /^triggers:\s*\[/.test(line) && line.replace(/#.*/, '').includes(WORKFLOW))) return null;
  if (!NAMED.test(text)) return text;
  const at = lines.findIndex((line) => /^triggers:\s*(?:#[^]*)?$/.test(line));
  if (at < 0) return null;
  const first = lines.slice(at + 1).find((line) => line.trim() !== '' && !/^\s*#/.test(line));
  const indent = /^( *)- /.exec(first ?? '')?.[1].length;
  if (indent === undefined) return null;
  const depth = (line) => line.search(/\S/);
  const startsItem = (line) => depth(line) === indent && /^ *-(?:\s|$)/.test(line);
  const gone = new Set();
  let left = 0;
  for (let n = at + 1; n < lines.length; n += 1) {
    const line = lines[n];
    if (startsItem(line)) {
      // A blank line, or a comment further left, is the item's own only when more of the item
      // follows it. After such a comment another comment is no sign of more: it may be the next item's.
      let end = n + 1;
      let commented = false;
      for (let i = end; i < lines.length; i += 1) {
        const comment = /^\s*#/.test(lines[i]);
        if (depth(lines[i]) > indent && !(comment && commented)) {
          end = i + 1;
          commented = false;
        } else if (comment) commented = true;
        else if (depth(lines[i]) >= 0) {
          // The end of a flow map or list that the item opened further up.
          if (/^\s*[}\]]/.test(lines[i])) return null;
          break;
        }
      }
      // The item's own keys stand in one column; deeper lines are a value's text.
      const column = /^ *- */.exec(line)[0].length;
      const own = lines.slice(n, end).filter((one, i) => i === 0 || depth(one) === column);
      if (own.some((one) => NAMED.test(one))) for (let i = n; i < end; i += 1) gone.add(i);
      else left += 1;
      n = end - 1;
    } else if (depth(line) >= 0 && !/^\s*#/.test(line)) break; // the list has ended
  }
  if (gone.size === 0) return null;
  if (left === 0) lines[at] = lines[at].replace('triggers:', 'triggers: []');
  const kept = lines.filter((_, n) => !gone.has(n)).join('\n');
  // Where the file ended without a newline, the last line kept still has half of its own.
  return text.endsWith('\n') ? kept : kept.replace(/\r$/, '');
}

/**
 * Takes the check out of a project: its workflow, and the entry that records it.
 * @returns {{ workflow: boolean, entry: 'none' | 'removed' | 'cannot' }} whether there was a
 *   workflow to delete, and what became of the entry
 */
export function removeCheck(root) {
  const workflow = join(root, '.github/workflows', WORKFLOW);
  const there = existsSync(workflow);
  if (there) rmSync(workflow);
  const path = join(root, RECORD);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const after = before === null ? null : withoutEntry(before);
  if (after === before) return { workflow: there, entry: 'none' };
  if (after === null) return { workflow: there, entry: 'cannot' };
  writeFileSync(path, after);
  return { workflow: there, entry: 'removed' };
}

/** What a project that loses the check has to do on GitHub, where no file shows it. */
export const NOT_REQUIRED = `If your main branch requires the status "${STATUS}", take it out of the required checks: nothing sets it now, and it would hold every merge`;
/** What is left to a person when the entry could not be taken out. */
export const BY_HAND = `${RECORD} has a shape this cannot edit, and the framework checks fail until the entry of ${WORKFLOW} is taken out of its list by hand`;

function remove(root) {
  const { workflow, entry } = removeCheck(root);
  const done = [...(workflow ? [`.github/workflows/${WORKFLOW}`] : []), ...(entry === 'removed' ? [`its entry in ${RECORD}`] : [])];
  process.stdout.write(done.length > 0
    ? `${LINE} removed ${done.join(' and ')}.\n${LINE} ${NOT_REQUIRED}.\n`
    : `${LINE} nothing to remove.\n`);
  if (entry !== 'cannot') return 0;
  process.stderr.write(`${LINE} ${BY_HAND}.\n`);
  return 1;
}

function record(root) {
  const template = readFileSync(join(root, '.tropis/templates/workflow-triggers.yaml'), 'utf8');
  if (recordTrigger(root, template) !== 'cannot') return 0;
  process.stderr.write(`${LINE} ${RECORD} has a shape this cannot add to. Add this entry to its list by hand:\n${entryIn(template)}`);
  return 1;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) (async () => {
  const [command, ...rest] = process.argv.slice(2);
  const commands = { prepare, compare, report: (root, env) => report(env), record, remove };
  if (!Object.hasOwn(commands, command ?? '') || rest.length > 0) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
    return;
  }
  try {
    const { TROPIS_SECRETS: _values, ...clean } = process.env;
    const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', env: clean });
    const root = top.status === 0 ? top.stdout.trim() : resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    process.exitCode = await commands[command](root, process.env);
  } catch (error) {
    say(process.env, [`the ${command} step did not finish: ${whyNot(error)}`], process.stderr);
    process.exitCode = 1;
  }
})();
