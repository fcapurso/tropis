// Shared machinery: no part of this file is project-owned.
/**
 * Searches what a pipeline stage left behind, its evidence folder and its coverage
 * report, before the workflow uploads it, and leaves in place only what may be uploaded.
 * `pipeline.mjs run <stage>` calls `checkStage` once the stage's script has ended. Node.js
 * alone, and starts nothing.
 *
 * The rule: apart from pictures, videos and PDFs, only files this check has read and found
 * free of passwords, codes, tokens, cookies and sign-in headers stay. A compressed file
 * counts as read only when everything in it was read. A file that cannot be read is left
 * out and named, and so is a recording (a trace, a HAR file, an HTML report with one
 * inside, saved sign-ins) unless the project's settings allow recordings, which are then
 * searched like any other file. A secret found in any other file, or a check that fails,
 * leaves nothing in place, and the stage fails.
 *
 * Each folder is moved aside, to a hidden name beside it, before it is read, and comes
 * back as copies of the bytes that were searched. So a check stopped halfway leaves
 * nothing where an upload looks. Outside CI nothing is moved or removed: the check says
 * what a run would do.
 *
 * No message quotes what was found. A crash is told by its type and place in this file or
 * its two libraries, because an error's own message can quote what was searched for.
 */
import {
  closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, readSync, realpathSync, renameSync, rmSync, statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { createSearch, typedValues, unwrapped } from './find-secrets.mjs';
import { allowedKeys } from './known-keys.mjs';
import { Unreadable, openArchive } from './read-archive.mjs';

const SETTINGS = '.tropis/project.json';
const MOST_BYTES = 400 * 1024 * 1024;
const MOST_UNPACKED = 1024 * 1024 * 1024;
const DEEPEST = 8;
const MOST_IN_SUMMARY = 100;

/** The names setup marks as not a password, and an update once: normal in a report. */
export const FIRST_NOT_PASSWORDS = Object.freeze(['*_EMAIL', '*_USER', '*_HOST']);

const TRACE = 'a trace';
const HAR = 'a network recording';
const SIGN_INS = 'saved sign-ins';
const REPORT = 'an HTML report with a recording inside';

/** What a settings file holds that this check cannot use. The message quotes no value. */
class SettingsError extends Error {}

/**
 * `evidence` in .tropis/project.json: `recordings`, true when the project cleans its own
 * and wants them kept, and `notPasswords`, the names of secrets that are no password. With
 * them, as `allowed`, the entries of `allowedKeys`: keys the project declared made up or replaced.
 * @param {string} root
 * @returns {{ recordings: boolean, notPasswords: string[], allowed: { kind: string, sha256: string }[] }}
 */
export function evidenceSettings(root) {
  const path = join(root, SETTINGS);
  if (!existsSync(path)) return { recordings: false, notPasswords: [], allowed: [] };
  const text = readFileSync(path, 'utf8');
  let settings;
  try {
    settings = JSON.parse(text);
  } catch {
    throw new SettingsError(`${SETTINGS} is not valid JSON`);
  }
  const given = settings?.evidence ?? {};
  const { recordings = false, notPasswords = [], ...others } = given;
  if (typeof given !== 'object' || Array.isArray(given) || Object.keys(others).length > 0) {
    throw new SettingsError(`"evidence" in ${SETTINGS} takes "recordings" and "notPasswords", and nothing else`);
  }
  if (typeof recordings !== 'boolean') throw new SettingsError(`"recordings" under "evidence" in ${SETTINGS} must be true or false`);
  if (!Array.isArray(notPasswords) || notPasswords.some((name) => typeof name !== 'string' || !/^\*?[A-Za-z0-9_]+$/.test(name))) {
    throw new SettingsError(`"notPasswords" under "evidence" in ${SETTINGS} must be a list of secrets' names, each whole or as an ending such as "*_EMAIL"`);
  }
  // What is wrong with that list, the framework stage says.
  return { recordings, notPasswords, allowed: allowedKeys(text).allowed };
}

const startsWith = (data, bytes, at = 0) => data.length >= at + bytes.length && bytes.every((byte, i) => data[at + i] === byte);
const ascii = (text) => [...Buffer.from(text, 'latin1')];

/** What a file shows a person and no search can read, by its first bytes, or null. */
function pictureKind(data) {
  if (startsWith(data, [0x89, ...ascii('PNG\r\n'), 0x1a, 0x0a])
    || startsWith(data, [0xff, 0xd8, 0xff])
    || startsWith(data, ascii('GIF87a')) || startsWith(data, ascii('GIF89a'))
    || (startsWith(data, ascii('RIFF')) && startsWith(data, ascii('WEBP'), 8))
    || (startsWith(data, ascii('ftyp'), 4) && /^(?:avif|avis|heic|heix|mif1)/.test(data.toString('latin1', 8, 12)))) return 'a picture';
  if (startsWith(data, [0x1a, 0x45, 0xdf, 0xa3]) || startsWith(data, ascii('ftyp'), 4)) return 'a video';
  if (startsWith(data, ascii('%PDF-'))) return 'a PDF';
  return null;
}

/** A file's text, or null when it is not text. */
function textOf(data) {
  if (startsWith(data, [0xff, 0xfe])) return data.toString('utf16le', 2);
  if (startsWith(data, [0xfe, 0xff])) return Buffer.from(data.subarray(2, data.length - (data.length % 2))).swap16().toString('utf16le');
  if (data.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    // Older single-byte text has no control characters; compressed data has them at once.
    return data.some((byte) => byte < 9 || (byte > 13 && byte < 32 && byte !== 27)) ? null : data.toString('latin1');
  }
}

function parsed(text) {
  if (!/^\s*[[{]/.test(text)) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const isCookie = (item) => item !== null && typeof item === 'object' && 'name' in item && 'value' in item && ('domain' in item || 'path' in item);

/** The kind of recording a text is, or null. */
function recordingIn(text) {
  if (/^# (?:Netscape )?HTTP Cookie File/im.test(text.slice(0, 500))) return SIGN_INS;
  const firstLine = parsed(text.slice(0, 200000).trimStart().split('\n', 1)[0]);
  if (firstLine?.type === 'context-options' || firstLine?.type === 'resource-snapshot') return TRACE;
  const whole = parsed(text);
  if (Array.isArray(whole?.log?.entries)) return HAR;
  if (Array.isArray(whole?.cookies) && (Array.isArray(whole.origins) || whole.cookies.some(isCookie))) return SIGN_INS;
  if (Array.isArray(whole) && whole.some((item) => isCookie(item) && ('httpOnly' in item || 'sameSite' in item))) return SIGN_INS;
  return null;
}

/** Whether data starts as an archive does, one the check can open or another. */
const isPacked = (data) => [
  'PK\x03\x04', '\x1f\x8b\x08', 'BZh', '\xfd7zXZ\0', '7z\xbc\xaf\x27\x1c', 'Rar!\x1a\x07', '\x28\xb5\x2f\xfd',
].some((magic) => startsWith(data, ascii(magic))) || startsWith(data, ascii('ustar'), 257);

/** Whether every byte is one a text has. */
const isPlainText = (data) => data.every((byte) => byte > 8 && byte !== 11 && byte !== 12 && (byte < 14 || byte > 31) && byte !== 127)
  && !(textOf(data) ?? '\ufffd').includes('\ufffd');

/** Text in base64 inside a text: a report's packed data, an attachment, an inline file. */
const PACKED = /(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/_-]{40,}={0,2}/g;

/**
 * Hands `visit` each part of a file: `{ text }` to search, `{ data }` of a picture to search
 * as bytes, `{ recording }` for a kind of recording it is or holds. Throws `Unreadable` for
 * whatever it cannot read whole.
 */
function eachPart(data, visit, budget, depth = 0) {
  if (data.length === 0) return;
  if (depth > DEEPEST) throw new Unreadable('it is packed too many times over');
  const picture = pictureKind(data);
  if (picture !== null) {
    visit({ picture, data });
    return;
  }
  const archive = openArchive(data, budget);
  if (archive !== null) {
    visit({ data });
    visit({ text: archive.text });
    if (archive.entries.some(({ name }) => /\.(?:trace|network)$/.test(name))) visit({ recording: TRACE });
    if (archive.entries.some(({ name }) => /\.har$/i.test(name))) visit({ recording: HAR });
    for (const entry of archive.entries) eachPart(entry.read(), visit, budget, depth + 1);
    return;
  }
  const text = textOf(data);
  if (text === null) throw new Unreadable(depth === 0 ? 'it is not text, nor a kind of file the check can open' : 'it holds a file that is not text, nor a kind the check can open');
  const recording = recordingIn(text);
  if (recording !== null) visit({ recording });
  visit({ text });
  for (const [packed] of unwrapped(text).matchAll(PACKED)) {
    const inner = Buffer.from(packed, 'base64');
    // Most such runs are no base64, or a hash or a font: only what is plainly a file is opened.
    if (pictureKind(inner) !== null || isPacked(inner) || isPlainText(inner)) eachPart(inner, visit, budget, depth + 1);
  }
}

/** Every file under a folder, following links as an upload does, except back into a folder it is in. */
function filesOf(folder) {
  const files = [];
  const enter = (path, name, above) => {
    const real = realpathSync(path);
    if (above.includes(real)) return;
    for (const entry of readdirSync(path).sort()) {
      const inner = join(path, entry);
      const innerName = name === '' ? entry : `${name}/${entry}`;
      let stat;
      try {
        stat = statSync(inner);
      } catch {
        // A broken link, or one that leads to itself: named as unreadable.
      }
      if (stat?.isDirectory()) enter(inner, innerName, [...above, real]);
      else files.push({ path: inner, name: innerName, readable: stat?.isFile() === true, size: stat?.size ?? 0 });
    }
  };
  enter(folder, '', []);
  return files;
}

function readWhole({ path, readable, size }) {
  if (!readable) throw new Unreadable('it is a broken link, or not a file');
  if (size > MOST_BYTES) throw new Unreadable('it is too large to search');
  let descriptor;
  try {
    descriptor = openSync(path, 'r');
  } catch {
    throw new Unreadable('it cannot be opened');
  }
  try {
    const data = Buffer.alloc(size);
    let at = 0;
    while (at < size) {
      const got = readSync(descriptor, data, at, size - at, null);
      if (got === 0) break;
      at += got;
    }
    return data.subarray(0, at);
  } finally {
    closeSync(descriptor);
  }
}

/** What the tests typed into password and code fields, from every file that opens at all. */
function typedIn(files) {
  const typed = new Set();
  for (const file of files) {
    try {
      eachPart(readWhole(file), ({ text }) => {
        if (text !== undefined) for (const value of typedValues(text)) typed.add(value);
      }, { left: MOST_UNPACKED });
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
    }
  }
  return typed;
}

/** The HTML reports among the files, each as its folder, with a slash unless it is the top one. */
const reportsAmong = (names) => names.filter((name) => basename(name) === 'index.html')
  .map((name) => (dirname(name) === '.' ? '' : `${dirname(name)}/`));

/**
 * Judges each file of one folder. `keep(name, data)` gets each file that may stay, as the
 * bytes that were searched.
 * @returns {{ searched: number, pictures: string[], leftOut: { name: string, why: string, recording: boolean }[], hits: { name: string, kinds: string[] }[] }}
 */
function judge(files, { search, coverage, recordings, keep }) {
  const look = coverage ? search.inCoverage : search.inText;
  const said = { searched: 0, pictures: [], leftOut: [], hits: [] };
  const judged = [];
  for (const file of files) {
    // First, so that no later message can show a name that holds a secret.
    const named = search.inText(file.name);
    if (named.length > 0) {
      said.hits.push({ name: null, kinds: named });
      continue;
    }
    const kinds = new Set();
    let recording = null;
    let picture = null;
    let packedPicture = false;
    let unreadable = null;
    let data = null;
    try {
      data = readWhole(file);
      picture = pictureKind(data);
      eachPart(data, (part) => {
        if (part.recording) recording ??= part.recording;
        // It is left out whatever else it holds.
        if (recording !== null && !recordings) throw new Unreadable('it is a recording');
        if (part.picture && picture === null) packedPicture = true;
        for (const kind of part.text === undefined ? [] : look(part.text)) kinds.add(kind);
        for (const kind of part.data === undefined ? [] : search.inBytes(part.data)) kinds.add(kind);
      }, { left: MOST_UNPACKED });
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      unreadable = error.message;
    }
    judged.push({ name: file.name, recording, kinds: [...kinds], unreadable, picture, packedPicture });
    if (!(recording !== null && !recordings) && kinds.size === 0 && unreadable === null) keep(file.name, data);
  }
  if (!recordings) {
    // A report shows its recordings through its own page and viewer, so these go with them.
    for (const folder of reportsAmong(judged.map(({ name }) => name))) {
      const page = judged.find(({ name }) => name === `${folder}index.html`);
      const inside = (name) => name.startsWith(`${folder}data/`);
      if (page.recording === null && !judged.some(({ name, recording }) => inside(name) && recording !== null)) continue;
      page.recording = REPORT;
      const viewer = judged.filter(({ name }) => name.startsWith(`${folder}trace/`));
      for (const file of viewer) file.recording = REPORT;
      if (viewer.length > 0) viewer[0].speaksFor = `${folder}trace/`;
      for (const file of viewer.slice(1)) file.speaksFor = null;
    }
  }
  for (const { name, recording, kinds, unreadable, picture, packedPicture, speaksFor } of judged) {
    if (recording !== null && !recordings) said.leftOut.push({ name, why: recording, recording: true, shownAs: speaksFor });
    else if (kinds.length > 0) said.hits.push({ name, kinds });
    else if (unreadable !== null) said.leftOut.push({ name, why: unreadable, recording: false });
    else {
      said.searched += picture === null ? 1 : 0;
      if (picture !== null) said.pictures.push(name);
      else if (packedPicture) said.pictures.push(`those inside ${name}`);
    }
  }
  return said;
}

/** A file's name as a message shows it: one line, whatever characters it has. */
// eslint-disable-next-line no-control-regex
const shown = (name) => name.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029`]/g, '?');

/** The type of an error and its place in these scripts, and nothing it says. */
function placeOf(error) {
  const type = /^[A-Z]\w{0,40}$/.exec(error?.constructor?.name ?? '')?.[0] ?? 'Error';
  const code = /^[A-Z][A-Z0-9_]{1,40}$/.exec(typeof error?.code === 'string' ? error.code : '')?.[0];
  const place = /\n\s+at [^\n]*?\b((?:evidence-check|find-secrets|read-archive|known-keys)\.mjs:\d+)/.exec(String(error?.stack ?? ''))?.[1];
  return `${type}${code ? ` ${code}` : ''}${place ? ` at ${place}` : ''}`;
}

/** What a finished check says when it stopped nothing: the log's lines and the summary's. */
function report(results, tooShort, enforce) {
  const lines = [];
  const add = (label, items) => {
    if (items.length === 0) return;
    lines.push({ label, items });
  };
  const each = (pick) => results.flatMap(({ folder, said }) => pick(said).map((item) => ({ folder, ...item })));
  const at = ({ folder, name }) => (name.startsWith('those inside ')
    ? `those inside ${folder}/${shown(name.slice('those inside '.length))}` : `${folder}/${shown(name)}`);
  add('Kept and not searched, because a check cannot read a picture, a video or a PDF', each(({ pictures }) => pictures.map((name) => ({ name }))).map(at));
  // The many files of a report's viewer are told as the one folder they are in.
  const leftOut = each((said) => said.leftOut.filter(({ shownAs }) => shownAs !== null)
    .map((item) => ({ ...item, name: item.shownAs ?? item.name })));
  const verb = enforce ? 'Left out' : 'A run would leave out';
  add(`${verb}, a kind of recording that is not uploaded unless the project allows it ("recordings" under "evidence" in ${SETTINGS})`,
    leftOut.filter(({ recording }) => recording).map((item) => `${at(item)}: ${item.why}`));
  add(`${verb}, because the check cannot read it whole`, leftOut.filter(({ recording }) => !recording).map((item) => `${at(item)}: ${item.why}`));
  add('Secrets not searched for, because the value is too short to search for safely', tooShort);
  return lines;
}

function writeReport(lines, results, { log, summarise }) {
  const count = results.reduce((total, { said }) => total + said.searched, 0);
  log(`evidence: searched ${count} ${count === 1 ? 'file' : 'files'} of ${results.map(({ folder }) => `${folder}/`).join(' and ')} for secrets and found none\n`);
  for (const { label, items } of lines) log(`evidence: ${label}:\n${items.map((item) => `  ${item}\n`).join('')}`);
  if (lines.length === 0) return;
  summarise(lines.map(({ label, items }) => {
    const more = items.length - MOST_IN_SUMMARY;
    return `**Test evidence.** ${label}:\n\n${items.slice(0, MOST_IN_SUMMARY).map((item) => `- \`${item}\`\n`).join('')}${more > 0 ? `- and ${more} more, named in the job's log\n` : ''}\n`;
  }).join(''));
}

/**
 * Checks what a stage left.
 * @param {string} root
 * @param {string} stage
 * @param {{ folders: string[], secrets: Record<string, unknown> | undefined, enforce: boolean, log: (text: string) => void, fail: (text: string) => void, summarise: (text: string) => void }} options
 *   `folders`: those of the stage that exist, by their path from the root.
 *   `secrets`: the job's by name; undefined when the step was given none to search for.
 *   `enforce`: move, copy back and remove, as in CI; without it only say what would happen.
 *   `log` gets what a finished check says, `fail` why the stage fails, `summarise` Markdown.
 * @returns {boolean} whether the check finished and found nothing that stops the upload
 */
export function checkStage(root, stage, { folders, secrets, enforce, log, fail, summarise }) {
  const beside = (path, what) => join(dirname(path), `.tropis-${what}-${basename(path)}`);
  const places = folders.map((folder) => {
    const path = join(root, folder);
    return {
      folder, path, coverage: folder.startsWith('coverage/'), aside: enforce ? beside(path, 'unsearched') : path, kept: beside(path, 'searched'),
    };
  });
  const remove = (path) => rmSync(path, { recursive: true, force: true });
  const clear = () => {
    if (enforce) for (const { path, aside, kept } of places) [path, aside, kept].forEach(remove);
  };
  try {
    if (enforce) {
      for (const { path, aside, kept } of places) {
        remove(aside);
        remove(kept);
        renameSync(path, aside);
      }
    }
    const { recordings, notPasswords, allowed } = evidenceSettings(root);
    const typed = typedIn(places.filter(({ coverage }) => !coverage).flatMap(({ aside }) => filesOf(aside)));
    const search = createSearch({ secrets, notPasswords, typed, allowedKeys: allowed });
    const results = places.map(({ folder, aside, kept, coverage }) => {
      const keep = (name, data) => {
        if (!enforce) return;
        mkdirSync(dirname(join(kept, name)), { recursive: true });
        writeFileSync(join(kept, name), data);
      };
      const said = judge(filesOf(aside), { search, coverage, recordings, keep });
      if (enforce) for (const { name } of said.leftOut) rmSync(join(kept, name), { force: true });
      return { folder, said };
    });
    const hits = results.flatMap(({ folder, said }) => said.hits.map((hit) => ({ folder, ...hit })));
    if (hits.length > 0) {
      clear();
      const lines = hits.map(({ folder, name, kinds }) => (name === null
        ? `the name of a file in ${folder}/ holds ${kinds.join(', ')}`
        : `${folder}/${shown(name)} holds ${kinds.join(', ')}`));
      fail(`${lines.map((line) => `evidence: ${line}\n`).join('')}evidence: nothing ${stage} left is uploaded, and the stage fails. Keep the secret out of these files; the pipeline section of the operator guide says how, and how to mark a secret's name as not a password\n`);
      summarise(`**Test evidence was not uploaded**, because it holds a secret:\n\n${lines.map((line) => `- \`${line}\`\n`).join('')}\n`);
      return false;
    }
    if (enforce) {
      for (const { path, aside, kept } of places) {
        remove(aside);
        remove(path);
        if (existsSync(kept)) renameSync(kept, path);
      }
    }
    if (secrets === undefined) log('evidence: the step has no TROPIS_SECRETS, so the values of secrets were not searched for\n');
    writeReport(report(results, search.tooShort, enforce), results, { log, summarise });
    return true;
  } catch (error) {
    let left = '';
    try {
      clear();
    } catch {
      left = ', and its files could not be removed';
    }
    const why = error instanceof SettingsError ? error.message : `the check itself failed: ${placeOf(error)}`;
    fail(`evidence: ${why}\nevidence: nothing ${stage} left is uploaded, and the stage fails${left}\n`);
    return false;
  }
}
