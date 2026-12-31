// Shared machinery: no part of this file is project-owned.
/**
 * Searches what a pipeline stage left behind, its evidence folder and its coverage
 * report, before the workflow uploads it, and leaves in place only what may be uploaded.
 * `pipeline.mjs run <stage>` calls `checkStage` once the stage's script has ended, and
 * `run-own` once a command of a project's own workflow has. Node.js alone, and starts nothing.
 *
 * The rule: apart from pictures, videos and PDFs, only files this check has read and found
 * free of passwords, codes, tokens, cookies and sign-in headers stay. Pictures, videos and
 * PDFs, which it cannot read, are judged by picture-lists.mjs when the project's settings
 * say so, and only named otherwise. A compressed file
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
 * its libraries, because an error's own message can quote what was searched for.
 */
import {
  closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, readSync, realpathSync, renameSync, rmSync, statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  SHORTEST, createSearch, isListedName, typedValues, views,
} from './find-secrets.mjs';
import { allowedKeys } from './known-keys.mjs';
import { isList, isRarePicture, pictureRule } from './picture-lists.mjs';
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
export class SettingsError extends Error {}

const NO_SETTINGS = Object.freeze({
  recordings: false, notPasswords: [], onlyListedPictures: false, videos: [], pdfs: [], allowed: [],
});
const EVIDENCE_FOLDER = /^(?:integration|end-to-end)-evidence(?:\/[^/]+)+\/?$/;

/** An entry of `videos` or `pdfs`: what it names under `key`, and a reason. */
const isException = (entry, key, names) => entry !== null && typeof entry === 'object'
  && Object.keys(entry).sort().join() === [key, 'reason'].sort().join()
  && typeof entry[key] === 'string' && names(entry[key]) && typeof entry.reason === 'string' && entry.reason.trim() !== '';

/**
 * `evidence` in .tropis/project.json: `recordings`, true when the project cleans its own
 * and wants them kept; `notPasswords`, the names of secrets that are no password;
 * `onlyListedPictures`, true when a picture stays only when a list names it, with its
 * exceptions `videos` and `pdfs`. With them, as `allowed`, the entries of `allowedKeys`:
 * keys the project declared made up or replaced.
 * @param {string} root
 * @returns {{ recordings: boolean, notPasswords: string[], onlyListedPictures: boolean, videos: { test: string, reason: string }[], pdfs: { folder: string, reason: string }[], allowed: { kind: string, sha256: string }[] }}
 */
export function evidenceSettings(root) {
  const path = join(root, SETTINGS);
  if (!existsSync(path)) return NO_SETTINGS;
  const text = readFileSync(path, 'utf8');
  let settings;
  try {
    settings = JSON.parse(text);
  } catch {
    throw new SettingsError(`${SETTINGS} is not valid JSON`);
  }
  const given = settings?.evidence ?? {};
  const {
    recordings = false, notPasswords = [], onlyListedPictures = false, videos = [], pdfs = [], ...others
  } = given;
  if (typeof given !== 'object' || Array.isArray(given) || Object.keys(others).length > 0) {
    throw new SettingsError(`"evidence" in ${SETTINGS} takes "recordings", "notPasswords", "onlyListedPictures", "videos" and "pdfs", and nothing else`);
  }
  for (const [name, value] of Object.entries({ recordings, onlyListedPictures })) {
    if (typeof value !== 'boolean') throw new SettingsError(`"${name}" under "evidence" in ${SETTINGS} must be true or false`);
  }
  if (!Array.isArray(notPasswords) || notPasswords.some((name) => typeof name !== 'string' || !/^\*?[A-Za-z0-9_]+$/.test(name))) {
    throw new SettingsError(`"notPasswords" under "evidence" in ${SETTINGS} must be a list of secrets' names, each whole or as an ending such as "*_EMAIL"`);
  }
  if (!Array.isArray(videos) || !videos.every((entry) => isException(entry, 'test', (test) => /^[^/*]+$/.test(test) && !/^(?:\.*|data|attachments)$/.test(test)))) {
    throw new SettingsError(`"videos" under "evidence" in ${SETTINGS} must be a list of { "test": "<the folder of one test's results>", "reason": "<why>" }`);
  }
  if (!Array.isArray(pdfs) || !pdfs.every((entry) => isException(entry, 'folder', (folder) => EVIDENCE_FOLDER.test(folder) && !/\*|(?:^|\/)\.{1,2}(?:\/|$)/.test(folder)))) {
    throw new SettingsError(`"pdfs" under "evidence" in ${SETTINGS} must be a list of { "folder": "end-to-end-evidence/<folder>", "reason": "<why>" }`);
  }
  // What is wrong with that list, the framework stage says.
  return {
    recordings,
    notPasswords,
    onlyListedPictures,
    videos,
    pdfs: pdfs.map((entry) => ({ ...entry, folder: entry.folder.replace(/\/$/, '') })),
    allowed: allowedKeys(text).allowed,
  };
}

/**
 * Of the secrets a stage's script receives, those a picture must not show: every one with a
 * value whose name is not marked as no password. Settings that cannot be used mark none
 * here, and fail the stage's check later.
 * @param {string} root
 * @param {Record<string, string | undefined>} secrets by name
 * @returns {{ names: string[], tooShort: string[] }} `tooShort`: those whose value cannot be
 *   covered, in a project that keeps only listed pictures; it then keeps none.
 */
export function secretsToCover(root, secrets) {
  let settings = NO_SETTINGS;
  try {
    settings = evidenceSettings(root);
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
  }
  const names = Object.keys(secrets).filter((name) => (secrets[name] ?? '').trim() !== '' && !isListedName(name, settings.notPasswords));
  return { names, tooShort: settings.onlyListedPictures ? names.filter((name) => secrets[name].trim().length < SHORTEST) : [] };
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

const SHORTEST_PACKED = 40;
const IN_BASE64 = new Uint8Array(128);
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/_-') IN_BASE64[c.charCodeAt(0)] = 1;

/** Whether data can be the start of a text in UTF-8, cut anywhere. */
function startsText(data) {
  if (!data.every((byte) => byte > 31 ? byte !== 127 : byte === 9 || byte === 10 || byte === 13)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(data, { stream: true });
    return true;
  } catch {
    return false;
  }
}

/** What a run of base64 holds: a picture, video or PDF, an archive, or a text. Null for the rest: most such runs are no base64, or a hash or a font. */
function heldBy(data) {
  const picture = pictureKind(data) ?? (isRarePicture(data) ? 'a picture' : null);
  if (picture !== null) return { picture, data };
  if (isPacked(data)) return { archive: true, data };
  return isPlainText(data) ? { data } : null;
}

/**
 * The runs of base64 in one view of a text, each as its lines, since mail and many tools
 * break it: a line of 60 characters or more goes on in the next, unless a file starts there.
 * A loop, because a regular expression overflows its stack on a run of some megabytes.
 */
function* runsIn(text) {
  let run = [];
  let end = 0;
  for (let from = 0; from < text.length; from += 1) {
    if (IN_BASE64[text.charCodeAt(from)] !== 1) continue;
    let to = from;
    while (IN_BASE64[text.charCodeAt(to)] === 1) to += 1;
    const last = run.at(-1);
    const goesOn = last !== undefined && last.length >= 60 && !last.endsWith('=') && from - end <= 42 && /^\r?\n[ \t]*$/.test(text.slice(end, from));
    if (goesOn || to - from >= SHORTEST_PACKED) {
      for (let i = 0; i < 2 && text[to] === '='; i += 1) to += 1;
      const line = text.slice(from, to);
      const start = Buffer.from(line.slice(0, 360), 'base64');
      if (goesOn && !(line.length >= SHORTEST_PACKED && (pictureKind(start) !== null || isRarePicture(start) || isPacked(start)))) run.push(line);
      else {
        if (run.length > 0) yield run;
        run = [line];
      }
      end = to;
    }
    // The loop steps over one character, which after a padded run can be the start of the next.
    from = text[to - 1] === '=' ? to - 1 : to;
  }
  if (run.length > 0) yield run;
}

/** How many lines from `from` on are one text, by halves, since each check decodes them again. */
function linesOfText(lines, from) {
  const isText = (count) => startsText(Buffer.from(lines.slice(from, from + count).join(''), 'base64'));
  let count = 1;
  let not = 2;
  while (from + not <= lines.length && isText(not)) [count, not] = [not, not * 2];
  not = Math.min(not, lines.length - from + 1);
  while (not - count > 1) {
    const middle = Math.floor((count + not) / 2);
    if (isText(middle)) count = middle;
    else not = middle;
  }
  return count;
}

/**
 * The parts of a run that may each be a file. What a picture or an archive holds is known by
 * its first bytes alone, so nothing says where it ends: with the last line, or where the lines
 * stop being of one length, or a line before that. Whatever it is, the lines after may hold a
 * text of their own, so each is looked at too, with those that go on with it.
 */
function* partsOf(lines) {
  const upTo = (count) => lines.slice(0, count).join('');
  yield upTo(lines.length);
  if (lines.length === 1) return;
  const held = heldBy(Buffer.from(lines[0], 'base64'));
  if (held?.picture || held?.archive) {
    let even = 1;
    while (even < lines.length && lines[even - 1].length === lines[0].length && lines[even].length <= lines[0].length) even += 1;
    yield upTo(even);
    if (even > 1) yield upTo(even - 1);
  }
  for (let from = 0; from < lines.length; from += 1) {
    if (!isPlainText(Buffer.from(lines[from], 'base64'))) continue;
    const count = linesOfText(lines, from);
    yield lines.slice(from, from + count).join('');
    from += count - 1;
  }
}

/**
 * What is packed as base64 inside a text: a report's data, an attachment, an inline file.
 * Every view of the text is looked at, because an escaped slash or plus cuts a run, and a word
 * on the next line seems to go on with one. So the same file can be found cut, whole and with
 * something after it: `shorter` and `longer` are the others found that begin alike.
 * @returns {{ data: Buffer, picture?: string, archive?: true, shorter: object[], longer: object[] }[]}
 */
export function packedIn(text) {
  const found = new Map();
  const add = (run) => {
    if (run.length >= SHORTEST_PACKED && !found.has(run)) found.set(run, heldBy(Buffer.from(run, 'base64')));
  };
  for (const view of views(text)) {
    for (const lines of runsIn(view)) for (const part of partsOf(lines)) add(part);
  }
  const all = [];
  const above = [];
  for (const run of [...found.keys()].filter((key) => found.get(key) !== null).sort()) {
    while (above.length > 0 && !run.startsWith(above.at(-1).run)) above.pop();
    const item = { ...found.get(run), shorter: above.map(({ item: other }) => other), longer: [] };
    item.shorter.forEach((other) => other.longer.push(item));
    above.push({ run, item });
    all.push(item);
  }
  return all;
}

/** Hands on the parts of what is packed in a text. */
function eachPacked(text, visit, budget, depth) {
  const archives = new Map();
  for (const item of packedIn(text)) {
    const alike = [...item.shorter, ...item.longer];
    if (item.picture) visit({ picture: item.picture, data: item.data, alike: alike.map(({ data }) => data) });
    else if (item.archive) {
      const parts = [];
      let error = null;
      try {
        eachPart(item.data, (part) => parts.push(part), budget, depth);
      } catch (thrown) {
        if (!(thrown instanceof Unreadable)) throw thrown;
        error = thrown;
      }
      archives.set(item.data, { parts, error, alike: alike.map(({ data }) => data) });
    } else if (item.longer.length === 0) eachPart(item.data, visit, budget, depth);
  }
  for (const { parts, error, alike } of archives.values()) {
    parts.forEach(visit);
    // Cut, or with something after it, while the archive itself was found and read.
    if (error !== null && !alike.some((data) => archives.get(data)?.error === null)) throw error;
  }
}

/**
 * Hands `visit` each part of a file: `{ text }` to search, `{ data }` of a picture to search
 * as bytes, with its `picture` kind and, for one packed in a text, those found `alike`,
 * `{ recording }` for a kind of recording it is or holds. Throws `Unreadable` for whatever it
 * cannot read whole.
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
  eachPacked(text, visit, budget, depth + 1);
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

/** A file of the evidence folder as `pictureRule` takes it, or nothing for one that cannot be opened. */
function ruledBy(folder, file) {
  let data;
  try {
    data = readWhole(file);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    return [];
  }
  const kind = pictureKind(data);
  // Only what the rule looks at is held in memory until it has looked.
  return kind === 'a video' || kind === 'a PDF' || isList(file.name) ? [{ folder, name: file.name, kind, data, text: () => textOf(data) }] : [];
}

/** The HTML reports among the files, each as its folder, with a slash unless it is the top one. */
const reportsAmong = (names) => names.filter((name) => basename(name) === 'index.html')
  .map((name) => (dirname(name) === '.' ? '' : `${dirname(name)}/`));

/**
 * Judges each file of one folder. `keep(name, data)` gets each file that may stay, as the
 * bytes that were searched. `pictures`, null for a coverage report, is the rule of
 * picture-lists.mjs, and `only` whether what it is against goes.
 * @returns {{ searched: number, pictures: string[], unlisted: string[], leftOut: { name: string, why: string, recording: boolean, picture: boolean }[], hits: { name: string, kinds: string[] }[] }}
 */
function judge(files, { search, pictures, only, recordings, keep }) {
  const look = pictures === null ? search.inCoverage : search.inText;
  const said = {
    searched: 0, pictures: [], unlisted: [], leftOut: [], hits: [],
  };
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
    let unlisted = false;
    let against = null;
    let unreadable = null;
    let data = null;
    try {
      data = readWhole(file);
      picture = pictureKind(data);
      eachPart(data, (part) => {
        if (part.recording) recording ??= part.recording;
        // It is left out whatever else it holds.
        if (recording !== null && !recordings) throw new Unreadable('it is a recording');
        // One found cut, or with something after it, is judged by the whole one.
        const found = part.picture ? [part.data, ...(part.alike ?? [])] : [];
        if (part.picture && !(pictures !== null && found.some(pictures.showsNothing))) {
          if (picture === null) packedPicture = true;
          if (part.picture === 'a picture' && pictures !== null && !found.some(pictures.isListed)) unlisted = true;
          if (only && pictures !== null && !found.some((one) => pictures.against(part.picture, one) === null)) against ??= pictures.against(part.picture, part.data);
        }
        for (const kind of part.text === undefined ? [] : look(part.text)) kinds.add(kind);
        for (const kind of part.data === undefined ? [] : search.inBytes(part.data)) kinds.add(kind);
      }, { left: MOST_UNPACKED });
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      unreadable = error.message;
    }
    judged.push({
      name: file.name, recording, kinds: [...kinds], unreadable, picture, packedPicture, unlisted, against: against !== null && picture === null ? `it holds ${against}` : against,
    });
    if (!(recording !== null && !recordings) && kinds.size === 0 && unreadable === null && against === null) keep(file.name, data);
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
  for (const {
    name, recording, kinds, unreadable, picture, packedPicture, unlisted, against, speaksFor,
  } of judged) {
    if (recording !== null && !recordings) said.leftOut.push({ name, why: recording, recording: true, shownAs: speaksFor });
    else if (kinds.length > 0) said.hits.push({ name, kinds });
    else if (unreadable !== null) said.leftOut.push({ name, why: unreadable, recording: false });
    else if (against !== null) said.leftOut.push({ name, why: against, picture: true });
    else {
      said.searched += picture === null ? 1 : 0;
      if (picture !== null) said.pictures.push(name);
      else if (packedPicture) said.pictures.push(`those inside ${name}`);
      if (unlisted) said.unlisted.push(name);
    }
  }
  return said;
}

/** A file's name as a message shows it: one line, whatever characters it has. */
// eslint-disable-next-line no-control-regex
const shown = (name) => name.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029`]/g, '?');

/** Whether a folder, by its path from the root, holds a coverage report and no evidence. */
export const isCoverage = (folder) => /^coverage(?:\/|$)/.test(folder);

/** The type of an error and its place in these scripts, and nothing it says. */
export function placeOf(error) {
  const type = /^[A-Z]\w{0,40}$/.exec(error?.constructor?.name ?? '')?.[0] ?? 'Error';
  const code = /^[A-Z][A-Z0-9_]{1,40}$/.exec(typeof error?.code === 'string' ? error.code : '')?.[0];
  const place = /\n\s+at [^\n]*?\b((?:evidence-check|find-secrets|read-archive|known-keys|picture-lists|log-filter)\.mjs:\d+)/.exec(String(error?.stack ?? ''))?.[1];
  return `${type}${code ? ` ${code}` : ''}${place ? ` at ${place}` : ''}`;
}

/** What a finished check says when it stopped nothing: the log's lines and the summary's. */
function report(results, { rule, tooShort, enforce }) {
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
  add(`${verb}, because the check cannot read it whole`, leftOut.filter(({ recording, picture }) => !recording && !picture).map((item) => `${at(item)}: ${item.why}`));
  add(`${verb}, because nothing says that secrets were covered in it ("onlyListedPictures" under "evidence" in ${SETTINGS})`,
    leftOut.filter(({ picture }) => picture).map((item) => `${at(item)}: ${item.why}`));
  add('Lists of covered pictures that cannot be used, so their pictures count as not listed',
    rule.broken.map((item) => `${at(item)}: ${item.problem}`));
  add('Pictures the helper did not take', rule.refused.map(({ path, reason }) => `${shown(path)}: ${shown(reason)}`));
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
 * @param {{ folders: string[], secrets: Record<string, unknown> | undefined, tooShort: string[], unit?: string, enforce: boolean, log: (text: string) => void, fail: (text: string) => void, summarise: (text: string) => void, warn: (text: string) => void }} options
 *   `folders`: those of the stage that exist, by their path from the root.
 *   `secrets`: the job's by name; undefined when the step was given none to search for.
 *   `tooShort`: from `secretsToCover`, for the secrets the stage's script received.
 *   `enforce`: move, copy back and remove, as in CI; without it only say what would happen.
 *   `log` gets what a finished check says, `fail` why the stage fails, `summarise` Markdown,
 *   `warn` one sentence when it kept a picture no list names. `unit`: what fails with it, a
 *   stage or, in a workflow of the project's own, a step.
 * @returns {boolean} whether the check finished and found nothing that stops the upload
 */
export function checkStage(root, stage, {
  folders, secrets, tooShort, unit = 'stage', enforce, log, fail, summarise, warn,
}) {
  const beside = (path, what) => join(dirname(path), `.tropis-${what}-${basename(path)}`);
  const places = folders.map((folder) => {
    const path = join(root, folder);
    return {
      folder, path, coverage: isCoverage(folder), aside: enforce ? beside(path, 'unsearched') : path, kept: beside(path, 'searched'),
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
    const {
      recordings, notPasswords, onlyListedPictures, videos, pdfs, allowed,
    } = evidenceSettings(root);
    const evidence = places.filter(({ coverage }) => !coverage);
    const typed = typedIn(evidence.flatMap(({ aside }) => filesOf(aside)));
    const search = createSearch({ secrets, notPasswords, typed, allowedKeys: allowed });
    const rule = pictureRule(evidence.flatMap(({ folder, aside }) => filesOf(aside).flatMap((file) => ruledBy(folder, file))), { videos, pdfs, tooShort });
    const results = places.map(({ folder, aside, kept, coverage }) => {
      const keep = (name, data) => {
        if (!enforce) return;
        mkdirSync(dirname(join(kept, name)), { recursive: true });
        writeFileSync(join(kept, name), data);
      };
      const said = judge(filesOf(aside), {
        search, pictures: coverage ? null : rule, only: onlyListedPictures, recordings, keep,
      });
      if (enforce) for (const { name } of said.leftOut) rmSync(join(kept, name), { force: true });
      return { folder, said };
    });
    const hits = results.flatMap(({ folder, said }) => said.hits.map((hit) => ({ folder, ...hit })));
    if (hits.length > 0) {
      clear();
      const lines = hits.map(({ folder, name, kinds }) => (name === null
        ? `the name of a file in ${folder}/ holds ${kinds.join(', ')}`
        : `${folder}/${shown(name)} holds ${kinds.join(', ')}`));
      fail(`${lines.map((line) => `evidence: ${line}\n`).join('')}evidence: nothing ${stage} left is uploaded, and the ${unit} fails. Keep the secret out of these files; the pipeline section of the operator guide says how, and how to mark a secret's name as not a password\n`);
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
    writeReport(report(results, { rule, tooShort: search.tooShort, enforce }), results, { log, summarise });
    const unlisted = results.flatMap(({ folder, said }) => said.unlisted.map((name) => `${folder}/${shown(name)}`));
    if (unlisted.length > 0) {
      const text = `Nothing says that secrets were covered in ${unlisted.length === 1 ? 'a picture' : `${unlisted.length} pictures`} this ${unit} kept: ${unlisted.slice(0, 5).join(', ')}${unlisted.length > 5 ? ' and more' : ''}. Have a helper take the pictures, and set "onlyListedPictures" under "evidence" in ${SETTINGS}: the pipeline section of the operator guide says how.`;
      log(`evidence: ${text}\n`);
      warn(text);
    }
    return true;
  } catch (error) {
    let left = '';
    try {
      clear();
    } catch {
      left = ', and its files could not be removed';
    }
    const why = error instanceof SettingsError ? error.message : `the check itself failed: ${placeOf(error)}`;
    fail(`evidence: ${why}\nevidence: nothing ${stage} left is uploaded, and the ${unit} fails${left}\n`);
    return false;
  }
}
