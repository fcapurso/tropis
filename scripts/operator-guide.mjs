// Shared machinery: no part of this file is project-owned.
/**
 * What the current operator guide says that this project's own, .tropis/README.md, does not,
 * section by section; writes the sections the developer takes, and records the ones they leave.
 *
 *   node .tropis/scripts/operator-guide.mjs                         the sections on offer, and how to offer them
 *   node .tropis/scripts/operator-guide.mjs show <section>          what is new in one, whole
 *   node .tropis/scripts/operator-guide.mjs write <section>...      puts them in the guide
 *   node .tropis/scripts/operator-guide.mjs leave <section>... [--always] [--why "<one line>"]
 *
 * A section is named by its `##` heading, or `opening` for the text before the first one.
 * Each takes `--releases <clone>`, a Tropis clone with its release tags. Text of the guide
 * that no release's template has in that section is the project's own; without a clone, all
 * text that is not the current template's counts as that. `write` keeps the project's own
 * text, and prints each paragraph it kept and each one it took out.
 *
 * The template is .tropis/templates/operator-guide.md. Texts are compared a paragraph at a
 * time, however their lines are wrapped, and a placeholder of the template matches whatever
 * the project has there. A section left is kept in .tropis/project.json as
 * `"operatorGuide": { "<section>": { "left": "<fingerprint of the template's section>" | "always", "on", "why" } }`,
 * and is offered again, with the reason it was left, once the template's section changes.
 *
 * Exit 0, or 1 with one `operator-guide:` line on stderr. take-version.mjs calls `offersIn`,
 * from a clone with no packages installed, so this file imports none.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprint } from './installed-files.js';
import { HOW_TO_PROPOSE, PROPOSING } from './propose-upstream.mjs';
import { projectToday } from './today.js';

export const GUIDE = '.tropis/README.md';
export const TEMPLATE = '.tropis/templates/operator-guide.md';
const SOURCE = 'templates/README.md';
const SETTINGS = '.tropis/project.json';
const RECORD = '.tropis/installed.json';
const COMMAND = 'node .tropis/scripts/operator-guide.mjs';
const OPENING = 'opening';
const SHOWN = 12;
/** A line that opens or closes a code fence; backticks later on it make it inline code. */
const FENCE = /^\s*(`{3,}(?=[^`\n]*$)|~{3,})/m;
const PLACEHOLDER = /\{\{[A-Z_]+\}\}/;

export class GuideError extends Error {}

/** A text's lines, each with whether it stands inside a code fence, its marks included. */
function linesOf(text) {
  let fence = null;
  return text.split(/\r?\n/).map((line) => {
    const mark = FENCE.exec(line)?.[1];
    if (fence === null) {
      if (mark) fence = mark;
      return { line, fenced: fence !== null };
    }
    if (mark?.startsWith(fence) && line.trim() === mark) fence = null;
    return { line, fenced: true };
  });
}

/** A text's paragraphs: what stands between blank lines, a code fence kept whole. */
export function paragraphs(text) {
  const out = [];
  let lines = [];
  const end = () => {
    if (lines.length) out.push(lines.join('\n'));
    lines = [];
  };
  for (const { line, fenced } of linesOf(text)) {
    if (!fenced && line.trim() === '') end();
    else if (!fenced && /^#{1,6} /.test(line)) {
      end();
      out.push(line);
    } else lines.push(line);
  }
  end();
  return out;
}

const oneLine = (p) => p.replace(/\s+/g, ' ').trim();
const isCode = (p) => FENCE.test(p) || /\n\s*(?:`{3,}|~{3,})/.test(p) || p.split('\n').every((l) => /^(?: {4}|\t)/.test(l));
/** Whether a paragraph ends in a colon, bold or not: it introduces what follows it. */
const leadsIn = (p) => !/^#{1,6} /.test(p) && /:[*_]*\s*$/.test(p);

/**
 * A text's paragraphs, where one that ends in a colon and the code blocks right after it are
 * one: apart, the instruction would name another command, or none.
 */
export function units(text) {
  const out = [];
  let led = false;
  for (const p of paragraphs(text)) {
    if (led && isCode(p)) out.push(`${out.pop()}\n\n${p}`);
    else {
      out.push(p);
      led = leadsIn(p) && !isCode(p);
    }
  }
  return out;
}

/** A unit as it is compared: its line wrapping left out, except in code. */
const flat = (unit) => paragraphs(unit).map((p) => (isCode(p) ? p.replace(/[ \t]+$/gm, '') : oneLine(p))).join('\n\n');

/**
 * The guide's sections in order, each with its `raw` text, its `heading` line, the
 * opening's being the `#` line or null, and its `body`, the units under it.
 */
export function sections(text) {
  const out = [{ name: OPENING, lines: [] }];
  for (const { line, fenced } of linesOf(text)) {
    const name = fenced ? undefined : /^## +(.+?)\s*$/.exec(line)?.[1];
    if (name !== undefined) out.push({ name, lines: [] });
    out.at(-1).lines.push(line);
  }
  return out.map(({ name, lines }) => {
    const raw = lines.join('\n');
    const all = units(raw);
    const titled = /^##? /.test(all[0] ?? '');
    return { name, raw, heading: titled ? all[0] : null, body: titled ? all.slice(1) : all };
  });
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const named = (list, name) => list.find((s) => same(s.name, name));

/** Tells whether a paragraph is one of `texts`, whose placeholders match anything. */
function oneOf(texts) {
  const plain = new Set();
  const open = [];
  for (const text of texts.map(flat)) {
    if (PLACEHOLDER.test(text)) {
      open.push(new RegExp(`^${text.split(new RegExp(PLACEHOLDER, 'g')).map((s) => s.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('.+?')}$`));
    } else plain.add(text);
  }
  return (p) => plain.has(flat(p)) || open.some((r) => r.test(flat(p)));
}

const fingerprintOf = (section) => fingerprint(section.body.map(flat).join('\n\n'));

/**
 * Tells whether a unit of the guide holds the template's `unit` with words of the project's
 * around it: a sentence before a command Tropis gives without one, or more commands beside
 * Tropis's under its own sentence.
 */
function around(unit) {
  const theirs = paragraphs(unit);
  const each = theirs.map((t) => oneOf([t]));
  if (theirs.length === 1 && !isCode(unit)) return () => false;
  return (p) => {
    const mine = paragraphs(p);
    if (mine.length <= theirs.length) return false;
    if (theirs.length === 1) return each[0](mine.at(-1));
    let found = 0;
    for (const m of mine) if (found < each.length && each[found](m)) found += 1;
    return found === each.length && each[0](mine[0]);
  };
}

/** The longest run of pairs `[a, b]`, rising in both, for which `match(a, b)` holds. */
function aligned(rows, columns, match) {
  const best = Array.from({ length: rows + 1 }, () => new Array(columns + 1).fill(0));
  for (let a = rows - 1; a >= 0; a -= 1) {
    for (let b = columns - 1; b >= 0; b -= 1) {
      best[a][b] = Math.max(best[a + 1][b], best[a][b + 1], match(a, b) ? best[a + 1][b + 1] + 1 : 0);
    }
  }
  const pairs = [];
  for (let a = 0, b = 0; a < rows && b < columns;) {
    if (match(a, b) && best[a][b] === best[a + 1][b + 1] + 1) pairs.push([a++, b++]);
    else if (best[a + 1][b] >= best[a][b + 1]) a += 1;
    else b += 1;
  }
  return pairs;
}

/**
 * Each unit of the guide's section `here`. `at` is its place in the template's `section`,
 * each place taken once; `fixed` says that the two orders agree there, which is not so for
 * one the project moved; `mixed` that words of the project's are around Tropis's. `old` is
 * text of that same section in an earlier release. With none of these it is the project's
 * own, as is text Tropis ships in another section, and a second copy.
 */
function sorted(here, section, earlier) {
  const body = here?.body ?? [];
  const old = oneOf(earlier.flatMap((t) => named(sections(t), section.name)?.body ?? []));
  const places = section.body.map((p) => ({ is: oneOf([p]), mixed: around(p) }));
  const fits = body.map((p) => {
    const was = old(p);
    return places.map(({ is, mixed }) => (is(p) ? 'whole' : !was && mixed(p) ? 'mixed' : null));
  });
  const pairs = aligned(body.length, places.length, (a, b) => fits[a][b] !== null);
  const parts = body.map((p, i) => {
    const pair = pairs.find(([a]) => a === i);
    if (pair) return { p, at: pair[1], fixed: true, mixed: fits[i][pair[1]] === 'mixed' };
    return { p, old: !fits[i].includes('whole') && old(p) };
  });
  parts.forEach((part, i) => {
    if (part.at !== undefined || part.old) return;
    const free = fits[i].findIndex((fit, b) => fit === 'whole' && !parts.some((other) => other.at === b));
    if (free >= 0) part.at = free;
  });
  return parts;
}

/**
 * Where the guide stands against the template.
 * @param {{ guide: string, template: string, earlier?: string[], left?: object }} texts
 *   `earlier` holds the templates of earlier releases, `left` the settings' `operatorGuide`.
 * @returns {{ name: string, state: 'missing'|'behind'|'current', left: null|'always'|'as it is',
 *   before?: string, news: string[], gone: string[], own: string[] }[]} one entry per section of
 *   the template, in its order. `before` is the reason recorded when the section was left,
 *   `news` are the template's paragraphs the guide's section lacks, `gone` the guide's that only
 *   an earlier release has, `own` the project's.
 */
export function standing({ guide, template, earlier = [], left = {} }) {
  const mine = sections(guide);
  return sections(template).map((section) => {
    const here = named(mine, section.name);
    const parts = sorted(here, section, earlier);
    const news = section.body.filter((p, i) => !parts.some((it) => it.at === i));
    const gone = parts.filter((it) => it.old).map((it) => it.p);
    const record = Object.entries(left).find(([name]) => same(name, section.name))?.[1];
    return {
      name: section.name,
      state: !here ? 'missing' : news.length || gone.length ? 'behind' : 'current',
      left: record?.left === 'always' ? 'always' : record?.left === fingerprintOf(section) ? 'as it is' : null,
      before: record?.why,
      news,
      gone,
      own: parts.filter((it) => it.mixed || (it.at === undefined && !it.old)).map((it) => it.p),
    };
  });
}

export const onOffer = (all) => all.filter((s) => s.state !== 'current' && s.left === null);

/**
 * The guide with the template's section `name` in it: added before the first later section
 * the guide has, or in place of the guide's own. There, between two paragraphs both have,
 * new text takes the place of an earlier release's, and the project's own stays before or
 * after it as it stood. Where there was no earlier text, new text follows the project's,
 * unless that opens with a heading, under which Tropis's text would read as the project's,
 * or ends in a paragraph that introduces the next one.
 * Every other section stays as it is, but for the blank lines at its end.
 * @param {{ guide: string, template: string, earlier?: string[], fill: (p: string) => string }} texts
 */
export function written({ guide, template, earlier = [], fill }, name) {
  const mine = sections(guide);
  const theirs = sections(template);
  const at = theirs.findIndex((s) => same(s.name, name));
  const section = theirs[at];
  const here = named(mine, name);
  const parts = sorted(here, section, earlier);
  const body = [];
  let [from, next] = [0, 0];
  const between = (toPart, toPlace) => {
    const stretch = parts.slice(from, toPart);
    const news = section.body.slice(next, toPlace).filter((_, i) => !parts.some((it) => it.at === next + i)).map(fill);
    let split = stretch.findIndex((it) => it.old);
    if (split < 0) split = stretch.findIndex((it) => /^#{3,6} /.test(it.p));
    if (split < 0) split = stretch.length - (stretch.length > 0 && leadsIn(stretch.at(-1).p) ? 1 : 0);
    const kept = (some) => some.filter((it) => !it.old).map((it) => it.p);
    body.push(...kept(stretch.slice(0, split)), ...news, ...kept(stretch.slice(split)));
  };
  parts.forEach((part, i) => {
    if (!part.fixed) return;
    between(i, part.at);
    body.push(part.p);
    [from, next] = [i + 1, part.at + 1];
  });
  between(parts.length, section.body.length);
  // A guide whose title is not its first line keeps it as its own text.
  const heading = here ? here.heading : fill(section.heading);
  const whole = { name: section.name, raw: `${[...(heading ? [heading] : []), ...body].join('\n\n')}\n` };
  if (here) mine[mine.indexOf(here)] = whole;
  else {
    const later = theirs.slice(at + 1).map((s) => named(mine, s.name)).find(Boolean);
    mine.splice(later ? mine.indexOf(later) : mine.length, 0, whole);
  }
  const text = mine.map((s) => s.raw.replace(/\n*$/, '')).filter(Boolean).join('\n\n');
  return `${text}\n`.replace(/\n/g, guide.includes('\r\n') ? '\r\n' : '\n');
}

const readOr = (path, other) => (existsSync(path) ? readFileSync(path, 'utf8') : other);

function gitIn(root, ...args) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout : null;
}

/** The operator guide's template at each release tag of the Tropis clone at `clone`. */
function templatesOf(clone) {
  const tags = gitIn(clone, 'tag', '--list', 'v*');
  if (tags === null) throw new GuideError(`${clone} is not a git checkout of Tropis.`);
  const texts = tags.split('\n').filter(Boolean).map((tag) => gitIn(clone, 'show', `${tag}:${SOURCE}`)).filter((t) => t !== null);
  if (texts.length === 0) throw new GuideError(`${clone} has no release tag that holds ${SOURCE}.`);
  return [...new Set(texts)];
}

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function settingsAt(root) {
  let settings;
  try {
    settings = JSON.parse(readOr(join(root, SETTINGS), '{}'));
  } catch {
    throw new GuideError(`${SETTINGS} is not valid JSON.`);
  }
  if (!isMap(settings)) throw new GuideError(`${SETTINGS} must hold a JSON object.`);
  const left = settings.operatorGuide ?? {};
  if (!isMap(left) || !Object.values(left).every((r) => isMap(r) && typeof r.left === 'string')) {
    throw new GuideError(`"operatorGuide" in ${SETTINGS} must hold, by section, an object with a "left".`);
  }
  return settings;
}

function projectAt(root, clone) {
  const guide = readOr(join(root, GUIDE), null);
  if (guide === null) return { guide };
  const template = readOr(join(root, TEMPLATE), null);
  if (template === null) throw new GuideError(`${TEMPLATE} is missing.`);
  const settings = settingsAt(root);
  return {
    guide, template, settings, left: settings.operatorGuide ?? {}, earlier: clone === null ? [] : templatesOf(clone),
  };
}

/** The sections on offer in the project at `root`, against the Tropis clone at `clone`; none for a project without a guide. */
export function offersIn(root, clone) {
  const project = projectAt(root, clone);
  return project.guide === null ? [] : onOffer(standing(project));
}

/** Fills the template's placeholders: the project's name from its settings or the guide's own title, and the address its framework came from. */
function filler(root, { guide, settings }) {
  const title = /^# (.+?) — /m.exec(guide)?.[1];
  let source;
  try {
    source = JSON.parse(readOr(join(root, RECORD), '{}')).source;
  } catch {
    source = undefined;
  }
  const values = { PROJECT_NAME: settings.name ?? title, BLUEPRINT_URL: source };
  return (p) => p.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => values[key] ?? whole);
}

const start = (p) => {
  const cut = (text, most) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);
  const [first, ...code] = paragraphs(p);
  return [cut(oneLine(first), 110), ...code.map((c) => cut(oneLine(c), 60))].join(' | ');
};
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

function line({ name, state, news, gone, own, before }) {
  const what = state === 'missing'
    ? `not in the guide, ${count(news.length, 'paragraph')}`
    : [
      ...(news.length ? [`${count(news.length, 'paragraph')} new or reworded`] : []),
      ...(gone.length ? [`${count(gone.length, 'paragraph')} of an earlier release to take out`] : []),
    ].join(', ');
  return [
    `${name} — ${what}`,
    ...(before ? [`  left before, because: ${before}`] : []),
    ...news.slice(0, SHOWN).map((p) => `  + ${start(p)}`),
    ...(news.length > SHOWN ? [`  and ${news.length - SHOWN} more`] : []),
    ...(own.length ? [`  the project's own text there, kept by write: ${count(own.length, 'paragraph')}`, ...own.map((p) => `    ${start(p)}`)] : []),
  ].join('\n');
}

const how = (releases) => `How to offer them:

1. Tell the developer, in one message, what each section below would add, in a sentence or
   two each, and which you recommend. Recommend taking a section unless the project does not
   use what it describes, or its guide says the same in its own words. show prints what is
   new in one, whole:
     ${COMMAND} show "<section>"${releases}
2. For each section they take:
     ${COMMAND} write "<section>"${releases}
   It takes out only text an earlier release shipped in that section, keeps the project's
   own, and prints both. Read each kept paragraph where it now stands: move it if it belongs
   elsewhere, and where it repeats or contradicts the new text, propose what to do and ask.
   Put back a paragraph taken out that the project's own text still needs.
   Where the section ends up with the project's wording in place of a paragraph of Tropis's,
   such as a table with a row of its own, record it as in 3, with that as the reason, or the
   next update offers the same paragraph again. Where that wording is better than
   Tropis's, see *${PROPOSING}* below.
3. For each section they do not want:
     ${COMMAND} leave "<section>" --why "<one line>"
   It is offered again when Tropis changes that section. Where the project writes the
   section itself, add --always, and it is not offered again. Record nothing for one the
   developer leaves open: the next update offers it again.
   Where they keep the project's own text because it is better, see
   *${PROPOSING}* below first, and say in the reason
   whether it is queued for Tropis, or why not. A section offered again shows that reason:
   do not ask the same about the same text twice.
4. Commit ${GUIDE}, ${SETTINGS} and the queue with the rest.

${HOW_TO_PROPOSE}`;

function report(all, clone) {
  const open = onOffer(all);
  const lines = [];
  if (open.length === 0) lines.push(`${GUIDE} has every section and paragraph of the current operator guide, or the developer left it out.`);
  else {
    lines.push(`Sections of the operator guide with something ${GUIDE} does not say: ${open.length}.`);
    if (clone === null) {
      lines.push('No Tropis clone was named, so text an earlier release shipped is counted as the project\'s own.', '--releases <clone> tells them apart.');
    }
    lines.push('', how(clone === null ? '' : ` --releases ${/^[\w./-]+$/.test(clone) ? clone : JSON.stringify(clone)}`), '', ...open.flatMap((s) => [line(s), '']));
    lines.pop();
  }
  const tail = (label, names) => { if (names.length) lines.push('', `${label}: ${names.join(', ')}.`); };
  const leftOut = all.filter((s) => s.state !== 'current' && s.left !== null);
  tail('Left until Tropis changes them', leftOut.filter((s) => s.left === 'as it is').map((s) => s.name));
  tail('Written by the project itself', leftOut.filter((s) => s.left === 'always').map((s) => s.name));
  return `${lines.join('\n')}\n`;
}

const USAGE = `usage: ${COMMAND} [show <section> | write <section>... | leave <section>... [--always] [--why "<one line>"]] [--releases <clone>]`;

function parse(argv) {
  const it = { words: [], releases: null, why: null, always: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--always') it.always = true;
    else if (arg === '--why' || arg === '--releases') {
      const value = argv[i += 1];
      if (!value?.trim()) throw new GuideError(USAGE);
      it[arg.slice(2)] = value;
    } else if (arg.startsWith('--')) throw new GuideError(USAGE);
    else it.words.push(arg);
  }
  const [command, ...names] = it.words;
  const wants = { show: names.length === 1, write: names.length > 0, leave: names.length > 0 };
  if (command !== undefined && !(Object.hasOwn(wants, command) && wants[command])) throw new GuideError(USAGE);
  if (command !== 'leave' && (it.always || it.why !== null)) throw new GuideError(USAGE);
  return { command, names, ...it };
}

function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const { command, names, releases, why, always } = parse(argv);
  const project = projectAt(root, releases === null ? null : resolve(releases));
  if (project.guide === null) return `This project has no ${GUIDE}, so there is nothing to compare.\n`;
  const all = standing(project);
  if (command === undefined) return report(all, releases);

  const chosen = names.map((name) => {
    const found = named(all, name);
    if (!found) throw new GuideError(`no section "${name}". The sections are: ${all.map((s) => s.name).join('; ')}.`);
    return found;
  });
  if (command === 'show') {
    const [s] = chosen;
    const parts = [`${s.name}: ${{ missing: 'not in the guide', behind: 'behind', current: 'nothing new' }[s.state]}.`];
    if (s.news.length) parts.push('New or reworded:', ...s.news);
    if (s.gone.length) parts.push('Of an earlier release, taken out by write:', ...s.gone);
    if (s.own.length) parts.push("The project's own text there:", ...s.own);
    return `${parts.join('\n\n')}\n`;
  }

  const { settings } = project;
  const records = Object.fromEntries(Object.entries(project.left)
    .filter(([name]) => !chosen.some((s) => same(s.name, name))));
  const save = () => {
    const { operatorGuide: _old, ...rest } = settings;
    const next = Object.keys(records).length ? { ...rest, operatorGuide: records } : rest;
    writeFileSync(join(root, SETTINGS), `${JSON.stringify(next, null, 2)}\n`);
  };
  if (command === 'leave') {
    for (const s of chosen) {
      records[s.name] = {
        left: always ? 'always' : fingerprintOf(named(sections(project.template), s.name)),
        on: projectToday(root),
        ...(why === null ? {} : { why: why.trim() }),
      };
    }
    save();
    return `Recorded in ${SETTINGS}: ${chosen.map((s) => s.name).join(', ')}, ${always ? 'written by the project itself' : 'left until Tropis changes it'}.\n`;
  }

  const fill = filler(root, project);
  let { guide } = project;
  for (const s of chosen) guide = written({ ...project, guide, fill }, s.name);
  writeFileSync(join(root, GUIDE), guide);
  if (Object.keys(records).length !== Object.keys(project.left).length) save();
  const said = [`Wrote in ${GUIDE}: ${chosen.map((s) => s.name).join(', ')}.`];
  for (const s of chosen.filter((c) => c.own.length)) {
    said.push('', `Kept as the project's own in ${s.name}; read each where it now stands:`, ...s.own.map((p) => `  ${start(p)}`));
  }
  for (const s of chosen.filter((c) => c.gone.length)) {
    said.push('', `Taken out of ${s.name}, as text of an earlier release:`, ...s.gone.map((p) => `  ${start(p)}`));
  }
  const unfilled = [...new Set(guide.match(new RegExp(PLACEHOLDER, 'g')) ?? [])];
  if (unfilled.length) said.push('', `Still to fill in by hand: ${unfilled.join(', ')}.`);
  return `${said.join('\n')}\n`;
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
    process.stderr.write(`operator-guide: ${e.message}\n`);
    process.exitCode = 1;
  }
}
