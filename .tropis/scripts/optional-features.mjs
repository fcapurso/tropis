// Shared machinery: no part of this file is project-owned.
/**
 * Which optional features of Tropis this project has not decided on, and its choices.
 *
 *   node .tropis/scripts/optional-features.mjs                    the undecided ones, and how to offer them
 *   node .tropis/scripts/optional-features.mjs show <id>          one feature, decided or not
 *   node .tropis/scripts/optional-features.mjs record <id> <choice> [--why "<one line>"]
 *   node .tropis/scripts/optional-features.mjs forget <id>        drops the choice, and says what else still answers
 *
 * The features are listed in .tropis/templates/optional-features.yaml, whose head says
 * what each field means. A choice is kept in .tropis/project.json, as
 * `"optionalFeatures": { "<id>": { "choice", "on", "why" } }`.
 *
 * A feature is decided when it has a recorded choice, when a setting of
 * .tropis/project.json answers it (`settledBy`), or when the project uses it (`inUse`).
 * Use is read from the commit at HEAD, not from the working tree: during an update the
 * tree holds what the take has just written, which nobody chose. A feature whose `needs`
 * names one the project has not taken is not offered.
 *
 * The bare command prints the instructions with the list, because the update that brings a
 * release runs the command text of the release before it.
 *
 * Exit 0, or 1 with one `optional-features:` line on stderr.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { projectToday } from './today.js';

const LIST = '.tropis/templates/optional-features.yaml';
const SETTINGS = '.tropis/project.json';
const COMMAND = 'node .tropis/scripts/optional-features.mjs';
const SHOWN = 8;

/** Each choice, with what it means. Those in NEEDS_WHY are recorded with a reason. */
export const CHOICES = {
  adopted: 'taken as it ships',
  moved: "the project's own practice brought into it",
  hybrid: "part of it taken, part of the project's own practice kept",
  declined: 'not taken',
  proposed: "the project's own practice kept, and proposed to the framework",
};
const NEEDS_WHY = ['hybrid', 'declined', 'proposed'];
const TAKEN = ['adopted', 'moved', 'hybrid'];

/** Tropis's own files, and a plan's or a spec's: never a practice of the project's. */
const NOT_PRACTICE = /^(?:\.claude\/|\.tropis\/|docs\/superpowers\/|\.github\/workflows\/tropis-[^/]*$)/;

export class FeatureError extends Error {}

/**
 * A path pattern as a regular expression over a whole path: `**` with its slash is any
 * number of folders, `*` any characters but `/`, `?` one of them, `{a,b}` either.
 * @param {string} pattern
 * @param {string} [flags]
 */
export function patternRegex(pattern, flags = '') {
  let out = '';
  let depth = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (pattern.startsWith('**/', i)) { out += '(?:[^/]+/)*'; i += 2; }
    else if (pattern.startsWith('**', i)) { out += '.*'; i += 1; }
    else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === '{') { out += '(?:'; depth += 1; }
    else if (c === '}' && depth > 0) { out += ')'; depth -= 1; }
    else if (c === ',' && depth > 0) out += '|';
    else out += c.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  }
  return new RegExp(`^${out}$`, flags);
}

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The value at a dotted key of the settings, or undefined. */
const settingAt = (settings, key) => key.split('.')
  .reduce((v, part) => (isMap(v) && Object.hasOwn(v, part) ? v[part] : undefined), settings);

const isSet = (value) => value !== undefined && value !== null && value !== '';

function settles({ setting, equals, lists }, settings) {
  const value = settingAt(settings, setting);
  if (equals !== undefined) return value === equals;
  if (lists !== undefined) return Array.isArray(value) && value.includes(lists);
  return isSet(value);
}

/**
 * How one view of the project, `{ files, read }`, answers a feature's `inUse`: whether it
 * holds, the files and settings that make it hold, and the files that are there but still hold the template's own text (`lacks`).
 */
function useIn(feature, view, settings) {
  if (!feature.inUse) return { holds: false, at: [], unfilled: [] };
  let holds = true;
  const at = [];
  const unfilled = [];
  for (const condition of feature.inUse) {
    if (condition.setting !== undefined) {
      if (settles(condition, settings)) at.push(`"${condition.setting}" in ${SETTINGS}`);
      else holds = false;
      continue;
    }
    const pattern = patternRegex(condition.path);
    const matching = view.files.filter((f) => pattern.test(f));
    const untouched = matching.filter((f) => condition.lacks !== undefined
      && view.read(f).includes(condition.lacks));
    unfilled.push(...untouched);
    const passes = (f) => !untouched.includes(f)
      && (condition.contains === undefined || new RegExp(condition.contains, 'm').test(view.read(f)));
    const passing = matching.filter(passes);
    at.push(...passing);
    if (passing.length === 0) holds = false;
  }
  return { holds, at, unfilled };
}

/**
 * Where each feature stands.
 * @param {object[]} features the list's entries
 * @param {{
 *   settings: object,
 *   committed: { files: string[], read: (path: string) => string },
 *   working: { files: string[], read: (path: string) => string },
 *   before: string[] | null,
 * }} project `committed` is HEAD and `working` the tree as it stands. `before` holds the
 *   feature ids the list at HEAD had, null when HEAD has no list.
 * @returns {{ feature: object, state: 'recorded'|'settled'|'in use'|'waiting'|'undecided',
 *   record?: object, setting?: object, waits?: boolean, usedAt?: string[], isNew?: boolean, written?: boolean,
 *   unfilled?: string[], candidates?: string[] }[]}
 */
export function standing(features, { settings, committed, working, before }) {
  const records = settings.optionalFeatures ?? {};
  // A project with no install at HEAD is being set up: nothing is new to it.
  const installed = committed.files.includes('.tropis/installed.json');
  const have = new Set(committed.files);
  const looked = features.map((feature) => {
    const record = Object.hasOwn(records, feature.id) ? records[feature.id] : undefined;
    const settled = (feature.settledBy ?? []).find((s) => settles(s, settings));
    const now = useIn(feature, committed, settings);
    const here = useIn(feature, working, settings);
    return { feature, record, settled, now, here };
  });
  const taken = (id) => {
    const it = looked.find((l) => l.feature.id === id);
    if (it.record) return TAKEN.includes(it.record.choice);
    return !it.settled && (it.now.holds || it.here.holds);
  };
  return looked.map(({ feature, record, settled, now, here }) => {
    // What answers besides the record: dropping or changing the record alone leaves it.
    const waits = feature.needs !== undefined && !taken(feature.needs);
    const usedAt = now.holds ? now.at : undefined;
    if (record) return { feature, state: 'recorded', record, setting: settled, usedAt };
    if (settled) return { feature, state: 'settled', setting: settled, waits };
    if (now.holds) return { feature, state: 'in use', usedAt };
    const arrived = feature.broughtBy !== undefined
      ? !have.has(feature.broughtBy)
      : before !== null && !before.includes(feature.id);
    const unfilled = [...new Set([...now.unfilled, ...here.unfilled])];
    const [but, wanted] = [true, false].map((not) => feature.candidates
      .filter((p) => p.startsWith('!') === not)
      .map((p) => patternRegex(p.replace(/^!/, ''), 'i')));
    return {
      feature,
      state: waits ? 'waiting' : 'undecided',
      isNew: installed && arrived,
      written: here.holds,
      unfilled,
      candidates: committed.files.filter((f) => !NOT_PRACTICE.test(f)
        && !unfilled.includes(f)
        && wanted.some((r) => r.test(f)) && !but.some((r) => r.test(f))),
    };
  });
}

/** The settings file as an object, `{}` when absent; throws where its choices cannot be read. */
export function settingsFrom(text) {
  if (text === null) return {};
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new FeatureError(`${SETTINGS} is not valid JSON.`);
  }
  if (!isMap(doc)) throw new FeatureError(`${SETTINGS} must hold a JSON object.`);
  const records = doc.optionalFeatures;
  if (records === undefined) return doc;
  if (!isMap(records)) throw new FeatureError(`"optionalFeatures" in ${SETTINGS} must be an object of feature ids.`);
  for (const [id, record] of Object.entries(records)) {
    if (!isMap(record) || !Object.hasOwn(CHOICES, record.choice)) {
      throw new FeatureError(`"optionalFeatures.${id}" in ${SETTINGS} must hold a "choice", one of: ${Object.keys(CHOICES).join(', ')}.`);
    }
  }
  return doc;
}

const listed = (paths) => {
  const more = paths.length - SHOWN;
  return `${paths.slice(0, SHOWN).join(', ')}${more > 0 ? `, and ${more} more` : ''}`;
};

/**
 * How to undo the setting that says no to a feature; null where the setting is a fact about
 * the project (`equals`), which nobody may change to be offered one.
 */
function undo({ setting, equals, lists, undoing }) {
  if (equals !== undefined) return null;
  const how = lists === undefined
    ? `remove "${setting}" from ${SETTINGS}`
    : `take "${lists}" out of "${setting}" in ${SETTINGS}`;
  return `${how}${undoing ? ` (${undoing})` : ''}`;
}

const noFor = ({ setting, equals }) => `it does not apply to a project whose ${SETTINGS} says "${setting}": ${equals}`;

/** What a feature a setting answers needs before it is offered. */
const toBeOffered = ({ feature, setting, waits }) => (undo(setting) === null
  ? noFor(setting)
  : `to be offered it, ${undo(setting)}${waits ? `, and take ${feature.needs} first` : ''}`);

/** One feature's paragraph: what it is, what was found, and how to act on each answer. */
function described({ feature, setting, record, usedAt, isNew, written, unfilled = [], candidates }) {
  const lines = [`${feature.id} — ${feature.title}${isNew ? ' (new in this update)' : ''}`];
  const say = (label, text) => { if (text) lines.push(`  ${label}: ${text.trim()}`); };
  say('What it gives', feature.gives);
  say('Only when', feature.onlyWhen);
  say('Whether it is already in use', feature.seenBy);
  if (written) lines.push('  Written here but not committed: record the choice that wrote it.');
  else if (unfilled.length) lines.push(`  Here, but never filled in: ${listed(unfilled)}`);
  if (candidates && feature.candidates.length) {
    lines.push(candidates.length
      ? `  May already do this job here: ${listed(candidates)}`
      : '  May already do this job here: no file matches where such practices usually are.');
  }
  say('Look also for', feature.lookFor);
  if (setting && undo(setting) === null) lines.push(`  Not for this project: ${noFor(setting)}.`);
  else if (setting) {
    lines.push(`  ${TAKEN.includes(record?.choice) ? 'At odds with the choice, a setting says no to it' : 'Before taking it'}: ${undo(setting)}.`);
  }
  if (usedAt) lines.push(`  The project also answers it in: ${listed(usedAt)}`);
  say('To adopt it', feature.adopt);
  say("To move the project's practice into it", feature.move);
  say('To decline it', feature.decline ?? 'Only record it.');
  return lines.join('\n');
}

const HOW = `How to offer them:

1. For each feature, read the files it names as possibly doing the job, look where it says
   to look also, and settle its "Only when" and "Whether it is already in use". Leave out
   one that does not fit this project, saying so in a line and recording nothing. Record
   one already in use as adopted, without asking.
2. Tell the developer, feature by feature, what it gives, what you found here that does the
   same job, or that you found nothing, and which of these you recommend and why. Say which
   features are new in this update. Put them all in one message.
     adopted    take it as it ships
     moved      bring the project's own practice into it
     hybrid     take part of it and keep part of the project's practice
     declined   do not take it
     proposed   keep the project's practice and propose it to the framework, because it
                does the job better or does not fit the feature
3. Do what they chose, as the feature says. Where it has the developer confirm a page and
   they cannot yet, do not write the page and leave the feature open. For hybrid, agree
   first which part is kept. For proposed, add an entry to docs/BLUEPRINT-UPSTREAM.md, in
   the form .claude/commands/capture-learning.md gives, creating the file where it is
   missing: what the practice does, what the feature cannot hold of it, and nothing that
   names this project. /flush-upstream sends it.
4. Record each choice as it is made; hybrid, declined and proposed need the reason:
     ${COMMAND} record <id> <choice> --why "<one line>"
   Record too an answer they give now on a feature listed as not offered yet. Record no
   other choice the developer did not make. One they leave open is offered again
   on the next update.
5. Run this command again: taking a feature can open one that needs it.
6. Commit ${SETTINGS} with the rest, and tell the developer that no choice is final:
     ${COMMAND} show <id>      says what a feature offers, and its choice
     ${COMMAND} forget <id>    drops the choice, so it is offered again, and says
                                                                 what else must go for that`;

/** The bare command's text. */
export function report(all) {
  const of = (state) => all.filter((s) => s.state === state);
  const open = of('undecided');
  const lines = [];
  if (open.length === 0) {
    lines.push('Every optional feature this project can take is decided.');
  } else {
    const fresh = open.filter((s) => s.isNew).length;
    lines.push(
      `Optional features with no recorded choice: ${open.length}${fresh ? `, ${fresh} new in this update` : ''}.`,
      '', HOW, '', ...open.flatMap((s) => [described(s), '']),
    );
    lines.pop();
  }
  const names = (state, note) => of(state).map((s) => `${s.feature.id}${note(s)}`).join(', ');
  const tail = [
    ['Already in use', names('in use', () => '')],
    [`Chosen, in ${SETTINGS}`, names('recorded', (s) => ` (${s.record.choice})`)],
    [`Answered by a setting in ${SETTINGS}`, names('settled', (s) => ` (${s.setting.setting})`)],
    ['Not offered until the feature it needs is taken', names('waiting', (s) => ` (needs ${s.feature.needs})`)],
  ].filter(([, text]) => text);
  if (tail.length) lines.push('', ...tail.map(([label, text]) => `${label}: ${text}.`));
  return `${lines.join('\n')}\n`;
}

function shown(it) {
  const { feature, state, record, setting } = it;
  const stands = {
    recorded: () => `Chosen: ${record.choice} (${CHOICES[record.choice]})${record.on ? `, on ${record.on}` : ''}${record.why ? `, because: ${record.why}` : ''}\nTo change it, carry out the new choice, then record that one.`,
    settled: () => `Answered by "${setting.setting}" in ${SETTINGS}: ${toBeOffered(it)}.`,
    'in use': () => `Already in use, or answered, in: ${listed(it.usedAt)}.`,
    waiting: () => `Not offered until ${feature.needs} is taken.`,
    undecided: () => 'Not decided.',
  }[state]();
  return `${described(it)}\n\n${stands}\n`;
}

function gitIn(root, ...args) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout : null;
}

const paths = (out) => (out ?? '').split('\0').filter(Boolean);

const readOr = (path, other) => (existsSync(path) ? readFileSync(path, 'utf8') : other);

function projectAt(root) {
  const working = paths(gitIn(root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'))
    .filter((f) => existsSync(join(root, f)));
  const parse = (text) => YAML.parse(text).features;
  const listAtHead = gitIn(root, 'show', `HEAD:${LIST}`);
  return {
    features: parse(readFileSync(join(root, LIST), 'utf8')),
    settings: settingsFrom(readOr(join(root, SETTINGS), null)),
    committed: {
      files: paths(gitIn(root, 'ls-tree', '-r', '-z', '--name-only', 'HEAD')),
      read: (path) => gitIn(root, 'show', `HEAD:${path}`) ?? '',
    },
    working: { files: working, read: (path) => readFileSync(join(root, path), 'utf8') },
    before: listAtHead === null ? null : parse(listAtHead).map((f) => f.id),
  };
}

function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const usage = `usage: ${COMMAND} [show <id> | record <id> <choice> [--why "<one line>"] | forget <id>]`;
  const [command, id, ...rest] = argv;
  const project = projectAt(root);
  const all = () => standing(project.features, project);
  if (command === undefined) return report(all());
  if (!['show', 'record', 'forget'].includes(command) || id === undefined) throw new FeatureError(usage);
  if (!project.features.some((f) => f.id === id)) {
    throw new FeatureError(`no optional feature ${id}. The features are: ${project.features.map((f) => f.id).join(', ')}.`);
  }
  if (command === 'show') {
    if (rest.length) throw new FeatureError(usage);
    return shown(all().find((s) => s.feature.id === id));
  }

  const { settings } = project;
  const records = { ...settings.optionalFeatures };
  const save = () => writeFileSync(
    join(root, SETTINGS),
    `${JSON.stringify({ ...settings, optionalFeatures: records }, null, 2)}\n`,
  );
  if (command === 'forget') {
    if (rest.length) throw new FeatureError(usage);
    if (!Object.hasOwn(records, id)) throw new FeatureError(`${id} has no recorded choice.`);
    delete records[id];
    save();
    const left = standing(project.features, { ...project, settings: { ...settings, optionalFeatures: records } })
      .find((s) => s.feature.id === id);
    const next = {
      settled: () => (undo(left.setting) === null
        ? `${noFor(left.setting)}.`
        : `it is not offered while a setting answers it: ${toBeOffered(left)}.`),
      'in use': () => `it is not offered while the project answers it in: ${listed(left.usedAt)}.`,
      waiting: () => `it is offered again once ${left.feature.needs} is taken.`,
      undecided: () => 'the next update offers it again.',
    }[left.state]();
    return `Forgot the choice on ${id}: ${next}\n`;
  }
  const [choice, flag, why, ...extra] = rest;
  if (!Object.hasOwn(CHOICES, choice ?? '')) {
    throw new FeatureError(`the choice must be one of: ${Object.keys(CHOICES).join(', ')}.`);
  }
  if (extra.length || (flag !== undefined && (flag !== '--why' || !why?.trim()))) throw new FeatureError(usage);
  if (NEEDS_WHY.includes(choice) && why === undefined) {
    throw new FeatureError(`${choice} needs a reason: --why "<one line>".`);
  }
  records[id] = { choice, on: projectToday(root), ...(why === undefined ? {} : { why: why.trim() }) };
  save();
  return `Recorded in ${SETTINGS}: ${id}, ${choice}.\n`;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  try {
    process.stdout.write(main(process.argv.slice(2)));
  } catch (e) {
    process.stderr.write(`optional-features: ${e.message}\n`);
    process.exitCode = 1;
  }
}
