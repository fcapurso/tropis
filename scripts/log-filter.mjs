// Shared machinery: no part of this file is project-owned.
/**
 * Stands between a project's script and the job's log, and takes the secrets out of what the
 * script prints. `pipeline.mjs` starts it for each script it runs where `CI` is set
 * (`runWithCleanLog`); it is tied to no stage. Node.js alone, on Linux and macOS.
 *
 * It removes what find-secrets.mjs finds: the values of the job's secrets in every written
 * form, cookies, sign-in headers, tokens, and what a test typed into a field for a password or
 * a code. Each finished line is searched together with the lines printed before it, since a
 * test tool names the field some lines before the value, and is printed at once. What was
 * found once is removed from then on. A line that still holds something afterwards, that the
 * filter fails on, or that is too long to search, is left out whole, and a notice says so.
 *
 * On GitHub, a workflow command is read as GitHub reads it: an annotation as the lines it stands
 * for, and `::add-mask::`, which passes unchanged, as a value to remove from then on.
 *
 *   TROPIS_LOG_FILTER='{"root":…,"command":…,"args":[…],"secrets":{…},"files":[…]}' \
 *     node .tropis/scripts/log-filter.mjs
 *       Runs the command in the folder `root`, with this process's environment less that
 *       variable, and exits with the command's status. `secrets`: the job's by name, or absent. `files`: written
 *       by the command and cleaned once it has ended. The file `$GITHUB_STEP_SUMMARY` names gets
 *       what the command wrote for it only then, cleaned. Exit 1 when it cannot start.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, closeSync, constants, existsSync, mkdtempSync, openSync, readFileSync, readSync, realpathSync, rmSync, writeFileSync,
  writeSync,
} from 'node:fs';
import { Socket } from 'node:net';
import { constants as os, tmpdir } from 'node:os';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';
import { SettingsError, evidenceSettings, placeOf } from './evidence-check.mjs';
import {
  MOST_BETWEEN, SHORTEST, base64Forms, createSearch, formsOf, inputAt, isOrdinary, keyAfter, nameBefore,
  namedKeyAfter, uncolour,
} from './find-secrets.mjs';
import { KEY_HEADER } from './known-keys.mjs';

const GONE = '[removed]';
const LONGEST_LINE = 1024 * 1024;
/** How many printed lines a new one is read with: a test tool's log of one failed call is shorter. */
const CONTEXT_LINES = 45;
const LONGEST_CONTEXT_LINE = 2000;
/** How many lines a value waits for what comes after it to say what it is, and how long. */
const MOST_HELD = 30;
const HOLD_MS = 1000;
/** How long, once the script has ended, a helper of its own such as `tee` may still hand over what it said. */
const HELPERS_MS = 500;
/** More than any pipe holds: what is read after this was written after the script had ended. */
const MOST_AFTER_END = 1024 * 1024;
const MOST_LEARNED = 2000;
/** How many different texts that hold a secret one line can have and still be cleaned. */
const MOST_FOUND = 500;

// Which lines are searched together. A pattern of find-secrets.mjs that crosses lines begins with one
// of the kinds below, or is held (HOLDS). They are narrow, because a line that can end what another
// began is searched with all that was printed since.
/** A failed call or check, whose value comes in one of the CALL_ENDS lines after it. */
const CALL_BEGINS = /waiting for .*[("'`#.[]|toHave(?:Value|JSProperty)/;
const CALL_ENDS = /\b(?:fill|type)\("|\bunexpected value "|^\s*(?:Expected|Received)\b/;
/** A list of cookies or headers still open. */
const LIST_BEGINS = /(?:cookies|cookie2?|authorization|api-key|(?:auth|access|session|security|private|vault)-token)["'`]?\]?\s{0,5}(?::|=>)\s{0,5}\[[^\]]*$/i;
/** Where the secret follows within a few lines: a header, an option or a field still to get its value, a call still open. */
const NEAR_BEGINS = /(?:cookie2?|authorization|api-key|(?:auth|access|session|security|private|vault)-token)["'`]?\]?\s*(?:=>|[:=,])?\s*$|(?:selector|locator)["']?\s{0,5}:.*["'],?\s*$|(?:getBy\w+|locator)\(.*\)\s*\.?\s*$|\b(?:fill|type|pressSequentially)\([^)]*$|[:(]\s*$/i;
const NEAR_LINES = 8;
/** A header's name on a line of its own, whose value may be all of the next. */
const NAME_ALONE = /^\s*(?:set-cookie2?|cookie|[\w-]*(?:authorization|api-key|-token)):?\s*$/i;
/** A command that goes on in the next line. */
const GOES_ON = /\\\s*$/;
/** A line that can end what a line before it began: it quotes something, or gives an option or a field its value. */
const ENDS = /["'`]|^\s*- text:|\bvalue\s*=|\s-[a-zA-Z]*[bu]|--(?:cookie|user)\b/;
/**
 * Lines printed only once a later one has come, each with what that one holds: a value whose name
 * or use comes after it, as Node.js prints a cookie, and an element printed an attribute a line.
 */
const VALUE_BEGINS = /(?:^|[\s{,[(])["']?value["']?\s{0,5}:\s{0,5}["'`][^}]*$/;
const HOLDS = [
  { begins: (text) => VALUE_BEGINS.test(text), ends: (lines) => lines.at(-1).includes('}') },
  { begins: inputIsOpen, ends: (lines) => !inputIsOpen(lines.join('\n')) },
];
/** Whether the text stops inside its last `<input`. */
function inputIsOpen(text) {
  const at = text.toLowerCase().lastIndexOf('<input');
  return at >= 0 && !/\w/.test(text[at + 6] ?? '') && inputAt(text, at + 6)?.ends === false;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `run`, one line of broken base64, without the piece of `form` in it: all of it, or where the form begins or ends. */
function withoutPiece(run, form) {
  const bare = run.replace(/=+$/, '');
  if (bare.length >= 20 && form.includes(bare)) return GONE;
  const begins = bare.indexOf(form.slice(0, 20));
  if (begins >= 0) return `${run.slice(0, begins)}${GONE}`;
  for (let size = Math.min(bare.length, form.length); size >= 8; size -= 1) {
    if (bare.startsWith(form.slice(-size))) return `${GONE}${run.slice(size)}`;
  }
  return run;
}

/**
 * What to look for of one value: each written form, and as a pattern that needs it alone where
 * the value is short or a plain word.
 * @returns {{ kind: string, form: string, sought: string | RegExp }[]}
 */
function soughtOf(kind, value, alone = value.trim().length < SHORTEST) {
  return formsOf(value).filter((form) => form !== '').map((form) => ({
    kind,
    form,
    sought: alone && (/^[A-Za-z0-9]+$/.test(form) || form.length < SHORTEST)
      ? new RegExp(`(?<![A-Za-z0-9])${escaped(form)}(?![A-Za-z0-9])`, 'g') : form,
  }));
}

/**
 * `text` without any of `all`, the longest first: a value that stands inside a longer one would
 * otherwise leave the rest of it.
 */
function without(text, all, onGone) {
  let out = text;
  for (const { kind, sought } of all.filter(({ form }) => text.includes(form)).sort((a, b) => b.form.length - a.form.length)) {
    const next = out.replaceAll(sought, GONE);
    if (next !== out) onGone(kind);
    out = next;
  }
  return out;
}

/** Whether a value found in a header or an address is one to look for elsewhere too: no setting, date or number. */
const tellsItself = (value) => !/^[\d.,:TZ+-]+$/.test(value) && (value.length >= 20 || (value.length >= 8 && /\d/.test(value)));

const unescapeData = (text) => text.replace(/%0D/gi, '\r').replace(/%0A/gi, '\n').replace(/%25/g, '%');
const escapeData = (text) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const unescapeProperty = (text) => unescapeData(text.replace(/%3A/gi, ':').replace(/%2C/gi, ','));
const escapeProperty = (text) => escapeData(text).replace(/:/g, '%3A').replace(/,/g, '%2C');

/** A workflow command as GitHub reads one, or null: `::name properties::data` first on its line, or the older `##[name properties]data` anywhere. */
function commandIn(line) {
  const now = /^(\s*::)([^\s:]+)(?:( )((?:(?!::).)*))?(::)(.*)$/s.exec(line);
  const parts = now ?? /^(.*?##\[)([^\s\]]+)(?:( )([^\]]*))?(\])(.*)$/s.exec(line);
  if (parts === null) return null;
  const [, before, name, space = '', properties = '', after, data] = parts;
  return { before, name, space, properties, after, data, separator: now ? ',' : ';' };
}

/** The workflow commands GitHub knows, whose names stay as they are. */
const COMMANDS = /^(?:error|warning|notice|debug|group|endgroup|section|command|echo|set-output|save-state|set-env|add-path|add-mask|stop-commands|add-matcher|remove-matcher)$/i;

/**
 * What takes the secrets out of texts, and remembers each value it met in any of them.
 * @param {{ secrets?: Record<string, unknown>, notPasswords?: string[], allowedKeys?: { kind: string, sha256: string }[], commands?: boolean }} [given]
 *   the first three as `createSearch` takes them. `commands`: whether workflow commands in the
 *   text are obeyed, as GitHub Actions does.
 * @returns {{ stream: () => { push: (text: string) => string, release: () => string, held: () => boolean, end: () => string }, clean: (text: string) => string, removed: () => Map<string, number> }}
 *   `stream` for one output as it arrives: `push` gives what can be printed now, `release` what
 *   waits for a later line, and `end` all the rest. `clean` for a whole text. `removed` counts
 *   the lines each kind was taken out of.
 */
export function createLogFilter({ secrets = {}, notPasswords = [], allowedKeys = [], commands = false } = {}) {
  const search = createSearch({ secrets: secrets ?? {}, notPasswords, allowedKeys });
  // A long value as base64 is often broken over lines, so its pieces count too.
  const wrapped = [];
  const always = search.known.flatMap(({ kind, forms }) => forms.filter((form) => form !== '').map((form) => ({ kind, form, sought: form })));
  for (const [name, raw] of Object.entries(secrets ?? {})) {
    const kind = `the value of the secret ${name}`;
    const whole = String(raw ?? '').trim();
    if (whole.length >= 45 && always.some((entry) => entry.kind === kind)) wrapped.push({ kind, forms: base64Forms(whole) });
  }
  const learned = new Map();
  // The values learned, by how a form of theirs begins, so that a line is not compared with each.
  const beginnings = new Map();
  const counts = new Map();
  let stopped = null;

  const forget = (value) => {
    for (const start of learned.get(value).starts) {
      const there = beginnings.get(start);
      there.delete(value);
      if (there.size === 0) beginnings.delete(start);
    }
    learned.delete(value);
  };
  const learn = (given, kind) => {
    const value = given.trim();
    if (isOrdinary(value) || learned.has(value)) return;
    const all = soughtOf(kind, value, /^[A-Za-z0-9]+$/.test(value));
    const starts = new Set(all.map(({ form }) => form.slice(0, SHORTEST)));
    learned.set(value, { all, starts });
    for (const start of starts) beginnings.set(start, (beginnings.get(start) ?? new Set()).add(value));
    if (learned.size > MOST_LEARNED) forget(learned.keys().next().value);
  };
  /** What to look for in `text`: the values known, and the learned ones that may stand in it. */
  const knownIn = (text) => {
    if (learned.size === 0) return always;
    const found = new Set();
    for (let at = 0; at + SHORTEST <= text.length; at += 1) {
      for (const value of beginnings.get(text.slice(at, at + SHORTEST)) ?? []) found.add(value);
    }
    return found.size === 0 ? always : [...always, ...[...found].flatMap((value) => learned.get(value).all)];
  };
  /** A value GitHub is told to hide: each of its lines, as GitHub takes them. */
  const mask = (value) => {
    const kind = 'a value the run asked to hide';
    const parts = [value, ...value.split(/\r\n|\r|\n/)].map((part) => part.trim()).filter((part) => part.length >= SHORTEST);
    always.push(...parts.flatMap((part) => soughtOf(kind, part)));
  };

  /** A line without the values already known, counted. */
  const withoutKnown = (text) => without(text, knownIn(text), (kind) => count([kind]));

  /** One attempt at `lines`, read after `context`. `left`: the kinds still in them. */
  function attempt(lines, context) {
    const kinds = lines.map(() => new Set());
    const wholeOf = (given) => `${context}${given.join('\n')}`;
    // Found in the lines as given: a value of which a part is gone already could not be learned.
    const found = [];
    const texts = new Set();
    const before = search.inText(wholeOf(lines));
    if (before.length > 0) {
      for (const { kind, text, values } of search.findings(wholeOf(lines))) {
        for (const value of values) if (kind.startsWith('what a test typed') || tellsItself(value)) learn(value, kind);
        if (texts.has(text)) continue;
        texts.add(text);
        // Each is looked for in all of the line: with so many, the notice stands for it.
        if (texts.size > MOST_FOUND) return { out: lines, kinds, left: before };
        // A colour's code can stand where a value would.
        found.push(...[text, ...values].filter((value) => uncolour(value).trim() !== '').flatMap((value) => soughtOf(kind, value)));
      }
    }
    const out = lines.map((line, i) => {
      const text = without(line, [...knownIn(line), ...found], (kind) => kinds[i].add(kind));
      return wrapped.length === 0 ? text : text.replace(/[A-Za-z0-9+/_-]{8,}={0,2}/g, (run) => {
        for (const { kind, forms } of wrapped) {
          const rest = forms.map((form) => withoutPiece(run, form)).find((left) => left !== run);
          if (rest === undefined) continue;
          kinds[i].add(kind);
          return rest;
        }
        return run;
      });
    });
    return { out, kinds, left: out.every((line, i) => line === lines[i]) ? before : search.inText(wholeOf(out)) };
  }

  const notice = (why) => `[a line removed: ${why}]`;
  const count = (kinds) => kinds.forEach((kind) => counts.set(kind, (counts.get(kind) ?? 0) + 1));

  /** The lines cleaned. When something cannot be taken out, a notice stands for them all. */
  function cleanLines(lines, context) {
    try {
      let tried = attempt(lines, context);
      // A colour's code in the middle of a value keeps it from being found as it is.
      if (tried.left.length > 0 && lines.some((line) => line.includes('\u001b'))) tried = attempt(lines.map(uncolour), context);
      // What was printed was clean on its own, but part of it may read otherwise. What the first
      // attempt took out stays out: a short value is not learned.
      if (tried.left.length > 0 && context !== '' && search.inText(context).length > 0) {
        const { kinds } = tried;
        tried = attempt(tried.out, '');
        tried.kinds.forEach((own, i) => kinds[i].forEach((kind) => own.add(kind)));
      }
      if (tried.left.length === 0) {
        tried.kinds.forEach(count);
        return tried.out;
      }
      count(tried.left);
      return [notice(`it held ${tried.left.join(', ')}`)];
    } catch (error) {
      count(['a line the filter failed on']);
      return [notice(`the filter failed on it, ${placeOf(error)}`)];
    }
  }

  function stream({ nested = false } = {}) {
    const obeyed = commands && !nested;
    let partial = '';
    let dropping = false;
    let key = null;
    // What takes the name off a line of the key, where its first line began with one, and how
    // many lines without it came since.
    let named = null;
    let between = 0;
    let held = [];
    let heldTo = null;
    let heldEnds = [];
    const context = [];

    /** What was printed that `lines` can go on from, or nothing. */
    const contextFor = (lines) => {
      const plain = lines.map(uncolour);
      if (!plain.some((line) => ENDS.test(line))) return context.at(-1)?.name ? `${context.at(-1).text}\n` : '';
      const endsCall = plain.some((line) => CALL_ENDS.test(line));
      let chain = context.length;
      while (chain > 0 && context[chain - 1].goesOn) chain -= 1;
      const from = context.findIndex(({ call, list, near }, i) => (call && endsCall) || list || i >= chain || (near && context.length - i <= NEAR_LINES));
      return from < 0 ? '' : `${context.slice(from).map(({ text }) => text).join('\n')}\n`;
    };
    /** `ends`: how each line ended. Where a notice stands for them all, the last. */
    const printed = (lines, ends) => {
      for (const line of lines) {
        const text = uncolour(line).slice(0, LONGEST_CONTEXT_LINE);
        context.push({ text, call: CALL_BEGINS.test(text), list: LIST_BEGINS.test(text), near: NEAR_BEGINS.test(text), goesOn: GOES_ON.test(text), name: NAME_ALONE.test(text) });
      }
      if (context.length > CONTEXT_LINES) context.splice(0, context.length - CONTEXT_LINES);
      return lines.map((line, i) => `${line}${ends[lines.length === ends.length ? i : ends.length - 1]}`).join('');
    };
    const release = () => {
      const [lines, ends] = [held, heldEnds];
      [held, heldEnds] = [[], []];
      return lines.length === 0 ? '' : printed(cleanLines(lines, contextFor(lines)), ends);
    };

    /** An annotation or another command, cleaned as the text it stands for. */
    const cleanCommand = (given, { before: start, name: called }) => {
      // Before it is split: a value can hold the very signs a command is split at. The name of a
      // command GitHub knows stays.
      const from = COMMANDS.test(called) ? start.length + called.length : 0;
      const whole = `${given.slice(0, from)}${withoutKnown(given.slice(from))}`;
      const command = commandIn(whole);
      if (command === null) return cleanLines([whole], '')[0];
      const { before, name, space, properties, after, data, separator } = command;
      const text = unescapeData(data);
      const cleanedText = wholeText(text);
      const cleanedProperties = properties.split(separator).map((property) => {
        const at = property.indexOf('=');
        if (at < 0) return wholeText(property);
        const value = unescapeProperty(property.slice(at + 1));
        const cleaned = wholeText(value);
        return cleaned === value ? property : `${property.slice(0, at + 1)}${escapeProperty(cleaned)}`;
      }).join(separator);
      const [cleanedBefore] = cleanLines([before], '');
      const cleanedName = COMMANDS.test(name) ? name : cleanLines([name], '')[0];
      return `${cleanedBefore}${cleanedName}${space}${cleanedProperties}${after}${cleanedText === text ? data : escapeData(cleanedText)}`;
    };

    const line = (given, end) => {
      // What stands inside an annotation is text, whatever it looks like.
      const command = nested ? null : commandIn(given);
      if (obeyed && stopped !== null) {
        if (given.trim() === `::${stopped}::`) {
          stopped = null;
          return `${release()}${given}${end}`;
        }
      } else if (obeyed && command !== null) {
        const name = command.name.toLowerCase();
        if (name === 'add-mask') mask(unescapeData(command.data));
        if (name === 'stop-commands') stopped = command.data.trim();
        if (name === 'add-mask' || name === 'stop-commands') return `${release()}${given}${end}`;
      }
      if (command !== null) {
        // Not obeyed here, so its value would be printed as it is.
        if (command.name.toLowerCase() === 'add-mask') mask(unescapeData(command.data));
        return `${release()}${cleanCommand(given, command)}${end}`;
      }
      let text = given;
      let own = null;
      let other = false;
      if (key !== null && named !== null) {
        own = named(uncolour(given));
        const goesOn = own === null ? keyAfter(key, given) !== null : own.text.includes('-----END') || namedKeyAfter(key, own.text) !== null;
        // `KEY=` stands before the first line only: then the next has no name.
        if (own === null && key === 'begun' && between === 0 && given.trim() !== '' && (goesOn || /-----END [A-Z0-9 ]{0,40}PRIVATE KEY/.test(given))) named = null;
        // Another program's line, between two of the key's.
        else other = own === null || !goesOn;
      }
      if (other) {
        if (given.trim() !== '') between += 1;
        if (between >= MOST_BETWEEN) key = null;
      } else if (key !== null) {
        between = 0;
        const [name, rest] = own === null ? ['', given] : [own.name, own.text];
        const over = rest.indexOf('-----END');
        if (over >= 0) key = null;
        else key = own === null ? keyAfter(key, rest) : namedKeyAfter(key, rest);
        if (over >= 0 || (key !== null && rest.trim() !== '')) count(['a private key']);
        if (key !== null) return `${release()}${printed([rest.trim() === '' ? given : `${name}${GONE}`], [end])}`;
        // What follows its end is read like any line.
        if (over >= 0) text = `${name}${GONE}${rest.slice(over)}`;
      }
      const header = [...text.matchAll(KEY_HEADER)].at(-1);
      if (header !== undefined) {
        const from = header.index + header[0].length;
        const over = text.indexOf('-----END', from);
        const rest = text.slice(from, over < 0 ? undefined : over);
        key = over < 0 ? keyAfter('begun', rest) : null;
        named = nameBefore(uncolour(text.slice(0, header.index)));
        between = 0;
        if (rest.length >= 40) {
          text = `${text.slice(0, from)}${GONE}${over < 0 ? '' : text.slice(over)}`;
          count(['a private key']);
        }
      }
      if (held.length > 0) {
        held.push(text);
        heldEnds.push(end);
        return heldTo(held.map(uncolour)) || held.length >= MOST_HELD ? release() : '';
      }
      const hold = HOLDS.find(({ begins }) => begins(uncolour(text)));
      if (hold !== undefined) {
        heldTo = hold.ends;
        held.push(text);
        heldEnds.push(end);
        return '';
      }
      return printed(cleanLines([text], contextFor([text])), [end]);
    };

    return {
      push(text) {
        let out = '';
        const lines = `${partial}${text}`.split('\n');
        partial = lines.pop();
        for (const each of lines) {
          if (dropping || each.length > LONGEST_LINE) {
            count(['a line too long to search']);
            out += `${release()}${notice('it is too long to search')}\n`;
          } else out += each.endsWith('\r') ? line(each.slice(0, -1), '\r\n') : line(each, '\n');
          dropping = false;
        }
        if (partial.length > LONGEST_LINE) {
          dropping = true;
          partial = '';
        }
        return out;
      },
      release,
      held: () => held.length > 0,
      end() {
        const open = partial !== '' || dropping;
        const out = open ? this.push('\n') : '';
        const all = `${out}${release()}`;
        return open ? all.replace(/\r?\n$/, '') : all;
      },
    };
  }

  /** A text of its own, whose commands nobody obeys. */
  const wholeText = (text) => {
    const own = stream({ nested: true });
    return `${own.push(text)}${own.end()}`;
  };
  return { stream, clean: wholeText, removed: () => counts };
}

/** Writes all of a text, also to a pipe that is full for a moment. */
function writeAll(descriptor, text) {
  const data = Buffer.from(text);
  let at = 0;
  while (at < data.length) {
    try {
      at += writeSync(descriptor, data, at);
    } catch (error) {
      if (error.code === 'EPIPE') return;
      if (error.code !== 'EAGAIN') throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
}

/**
 * One output of the script: a named pipe, because a program cannot open /dev/stdout or
 * /dev/stderr on the socket Node.js gives a child.
 */
function outputOf(path, filter, descriptor) {
  if (spawnSync('mkfifo', ['-m', '600', path]).status !== 0) throw new Error('mkfifo failed');
  const input = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  const given = openSync(path, constants.O_WRONLY);
  const cleaned = filter.stream();
  const decoder = new StringDecoder('utf8');
  let timer = null;
  let socket = null;
  let ended = false;
  let lineOpen = false;
  const print = (text) => {
    if (text !== '') {
      writeAll(descriptor, text);
      lineOpen = !text.endsWith('\n');
    }
    clearTimeout(timer);
    if (cleaned.held()) timer = setTimeout(() => print(cleaned.release()), HOLD_MS);
  };
  const read = (chunk) => print(cleaned.push(decoder.write(chunk)));
  return {
    given,
    listen(onEnd) {
      closeSync(given);
      socket = new Socket({ fd: input, readable: true, writable: false });
      socket.on('data', read);
      const over = () => {
        ended = true;
        onEnd();
      };
      socket.on('end', over);
      socket.on('error', over);
    },
    isOver: () => ended,
    leftLineOpen: () => lineOpen,
    /** Reads what is in the pipe now, and stops listening. */
    finish() {
      const chunk = Buffer.alloc(65536);
      for (let total = 0; !ended && total < MOST_AFTER_END;) {
        let got = 0;
        try {
          got = readSync(input, chunk);
        } catch (error) {
          if (error.code !== 'EAGAIN') throw error;
        }
        if (got === 0) break;
        total += got;
        read(chunk.subarray(0, got));
      }
      socket.destroy();
      clearTimeout(timer);
      print(`${cleaned.push(decoder.end())}${cleaned.end()}`);
      clearTimeout(timer);
    },
  };
}

/** The project's settings, or without a word of them when they cannot be read: then every secret is removed. */
function settingsOf(root) {
  try {
    return evidenceSettings(root);
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    writeAll(2, `log: ${error.message}, so every secret is removed from this output\n`);
    return { notPasswords: [], allowed: [] };
  }
}

/** Runs the command and gives its status, once everything it said and wrote is cleaned. */
async function run({ root, command, args, secrets, files = [] }, env) {
  const { notPasswords, allowed } = settingsOf(root);
  // A cancelled job signals every process of the script's group: the script may still clean up and
  // say so, and this ends when it does.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => {});
  const filter = createLogFilter({ secrets, notPasswords, allowedKeys: allowed, commands: env.GITHUB_ACTIONS === 'true' });
  // GitHub's runner empties its own folder with each job, so nothing outlives a job that is killed.
  const temp = env.RUNNER_TEMP && existsSync(env.RUNNER_TEMP) ? env.RUNNER_TEMP : tmpdir();
  const dir = mkdtempSync(join(temp, 'tropis-log-'));
  try {
    const summary = env.GITHUB_STEP_SUMMARY;
    const own = join(dir, 'summary.md');
    writeFileSync(own, '');
    const outputs = [outputOf(join(dir, 'stdout'), filter, 1), outputOf(join(dir, 'stderr'), filter, 2)];
    const status = await new Promise((resolve) => {
      const child = spawn(command, args, {
        cwd: root,
        env: summary ? { ...env, GITHUB_STEP_SUMMARY: own } : env,
        stdio: ['inherit', ...outputs.map(({ given }) => given)],
      });
      let result = null;
      const settle = () => {
        if (result !== null && outputs.every((output) => output.isOver())) resolve(result);
      };
      outputs.forEach((output) => output.listen(settle));
      child.on('error', () => {
        writeAll(2, `log: ${command} could not be started\n`);
        resolve(1);
      });
      // Not 'close', which waits for every process that still holds an output.
      child.on('exit', (code, signal) => {
        result = code ?? 128 + (os.signals[signal] ?? 0);
        settle();
        setTimeout(() => resolve(result), HELPERS_MS);
      });
    });
    outputs.forEach((output) => output.finish());
    for (const path of files) {
      if (existsSync(path)) writeFileSync(path, filter.clean(readFileSync(path, 'utf8')));
    }
    const written = summary ? readFileSync(own, 'utf8') : '';
    if (written !== '') appendFileSync(summary, filter.clean(written));
    const removed = [...filter.removed()].map(([kind, lines]) => `${kind} (${lines} ${lines === 1 ? 'line' : 'lines'})`);
    if (removed.length > 0) writeAll(1, `${outputs[0].leftLineOpen() ? '\n' : ''}log: removed from this output: ${removed.join(', ')}\n`);
    return status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const ranDirectly = (() => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) (async () => {
  // An error's own message can quote a line of the log.
  const failed = (error) => {
    writeAll(2, `log: the filter of this output failed: ${placeOf(error)}\n`);
    process.exit(1);
  };
  process.on('uncaughtException', failed);
  const { TROPIS_LOG_FILTER: given, ...env } = process.env;
  if (given === undefined || process.argv.length > 2) {
    process.stderr.write('usage: TROPIS_LOG_FILTER=<JSON> log-filter.mjs, as pipeline.mjs starts it\n');
    process.exitCode = 2;
    return;
  }
  try {
    process.exit(await run(JSON.parse(given), env));
  } catch (error) {
    failed(error);
  }
})();
