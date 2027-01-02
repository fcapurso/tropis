// Shared machinery: no part of this file is project-owned.
/**
 * Finds secrets in one text: the values a job knows, in the forms a file writes them in,
 * and, by their shape, cookies, sign-in headers, tokens and what a test typed into a field
 * for a password or a code. Node.js alone, and starts nothing.
 *
 * A search answers with the kind of secret, in words that go into a message, and never with a
 * value, but for `findings`, whose caller takes the values out of what it prints. A header, a cookie or a token counts only with a value behind it, so a page's own
 * script that holds the bare word cookie or authorization is no hit, and neither is text a
 * placeholder such as [removed] already replaced.
 */
import { KEY_HEADER, findKeys, keysIn } from './known-keys.mjs';

/** Shorter than this, a value turns up in ordinary text and cannot be searched for safely. */
export const SHORTEST = 6;

const TYPED = 'what a test typed into a field for a password or a code';

const hexLower = (text) => text.replace(/%[0-9A-F]{2}/g, (code) => code.toLowerCase());
const strictUrl = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const json = (value) => JSON.stringify(value).slice(1, -1);
const asciiJson = (value) => json(value).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * The characters of base64 that stand for the value wherever it starts in what was
 * encoded: at each of the three alignments, less the characters shared with a neighbour.
 */
export function base64Forms(value) {
  const bytes = Buffer.from(value);
  const forms = [];
  for (const shift of [0, 1, 2]) {
    const encoded = Buffer.concat([Buffer.alloc(shift), bytes]).toString('base64').replace(/=+$/, '');
    const whole = (shift + bytes.length) % 3 === 0 ? encoded.length : encoded.length - 1;
    const form = encoded.slice(shift === 0 ? 0 : shift + 1, whole);
    if (form.length >= SHORTEST) forms.push(form, form.replaceAll('+', '-').replaceAll('/', '_'));
  }
  return forms;
}

const SECRET_PART = /pass|pwd|secret|token|key|credential|(?<![a-z])pin(?![a-z])|otp|auth(?!or)|dsn|connection/i;
const PLAIN_PART = /(?:^|[-_])(?:id|type|ur[il]|(?:user|host)?name|algorithm|scopes?|method|domain|e?mail|host|port|schema|region|version|expir(?:es|y|ation)[a-z_]*|ttl|timeout(?:_ms)?)$/;
// Plain as a name of its own, and not in password_login.
const PLAIN_NAME = /^(?:user|login|protocol|database)$/;
// {"passwords": {"user": "x"}}: right under a name in the plural, each name says whose it is.
const SECRET_PARTS = /(?:pass\w*|pwd|secret|token|key|pin)s$/;
const isShortWord = (value) => /^[A-Z]?[a-z]{0,10}$/.test(value);

/** The strings of a parsed JSON value that stand under a name that says they are secret. */
function* secretsUnder(held, secret = false) {
  if (typeof held === 'string' || typeof held === 'number') {
    const value = String(held).trim();
    if (secret && value.length >= SHORTEST && !isShortWord(value)) yield value;
  } else if (held !== null && typeof held === 'object') {
    for (const [given, inner] of Object.entries(held)) {
      const name = given.replace(/(?<=[a-z0-9])(?=[A-Z])/g, '_').toLowerCase();
      if (secret === 'each') yield* secretsUnder(inner, !/(?:^|_)ur[il]$/.test(name));
      else if (SECRET_PARTS.test(name) && inner !== null && typeof inner === 'object' && !Array.isArray(inner)) yield* secretsUnder(inner, 'each');
      else yield* secretsUnder(inner, (secret || SECRET_PART.test(name)) && !PLAIN_PART.test(name) && !PLAIN_NAME.test(name));
    }
  }
}

/**
 * What of a value counts on its own: the strings of a JSON secret whose name, or that of
 * what holds them, says they are secret, or each long line of another value. Not what every
 * such value holds: the first and last line of a key, a field such as "type".
 */
function partsOf(whole) {
  if (/^[{[]/.test(whole)) {
    try {
      return [...secretsUnder(JSON.parse(whole))].flatMap((part) => [part, ...partsOf(part)]);
    } catch {
      // Not JSON: its lines count.
    }
  }
  if (!whole.includes('\n')) return [];
  return whole.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length >= 20 && !line.startsWith('-----'));
}

/** Every form a value is searched for in, and those of the parts that count on their own. */
export function formsOf(value) {
  const whole = value.trim();
  const forms = new Set();
  for (const text of [whole, ...partsOf(whole)]) {
    // A lone surrogate has no URL form, and encodeURIComponent throws on it.
    const url = text.isWellFormed() ? [encodeURIComponent(text), strictUrl(text), encodeURI(text)] : [];
    for (const form of [
      text,
      ...url.flatMap((form) => [form, form.replaceAll('%20', '+')]).flatMap((form) => [form, hexLower(form)]),
      json(text), json(text).replaceAll('/', '\\/'), asciiJson(text), json(json(text)),
      json(text).replace(/[<>&']/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`),
      text.replace(/[&<>"']/g, (c) => HTML[c]), text.replace(/[&<>]/g, (c) => HTML[c]),
      text.replace(/[&<>"']/g, (c) => HTML[c]).replaceAll('&#39;', '&#x27;'),
      ...base64Forms(text),
    ]) forms.add(form);
  }
  return [...forms];
}

const ESCAPES = { n: '\n', r: '\r', t: '\t', b: '', f: '', 0: '' };
const unescape = (text) => text.replace(
  /\\(?:u([0-9a-fA-F]{4})|u\{([0-9a-fA-F]{1,6})\}|x([0-9a-fA-F]{2})|([^ux]))/g,
  (all, four, braced, two, one) => {
    if (one !== undefined) return ESCAPES[one] ?? one;
    const code = parseInt(four ?? braced ?? two, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  },
);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unentity = (text) => text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos|nbsp));/g, (all, dec, hex, name) => {
  if (name) return ENTITIES[name];
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});
const unpercent = (text) => text.replace(/%([2-7][0-9a-fA-F])/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
/** A text without the codes a terminal reads as colours. */
export const uncolour = (text) => text.replace(/\u001b\[[0-9;:]*[A-Za-z]/g, '');

/** Base64 as mail and many tools write it, broken into lines of 60 to 76 characters, made one line. */
export const unwrapped = (text) => (/[A-Za-z0-9+/]{60}\r?\n[ \t]{0,40}[A-Za-z0-9+/]/.test(text)
  ? text.replace(/(?<=[A-Za-z0-9+/]{60})\r?\n[ \t]{0,40}(?=[A-Za-z0-9+/=])/g, '') : text);

/** The text as written, and as it reads once its escapes are undone: JSON in JSON twice. */
export function views(text) {
  const all = new Set([text]);
  const add = (view) => {
    const plain = uncolour(view);
    all.add(plain).add(unwrapped(plain));
  };
  add(text);
  if (text.includes('\\')) {
    const once = unescape(text);
    add(once);
    if (once.includes('\\')) add(unescape(once));
  }
  if (/&(?:#|quot|amp|lt|gt|apos)/.test(text)) {
    const plain = unentity(text);
    add(plain);
    if (plain.includes('\\')) add(unescape(plain));
  }
  if (/%[2-7][0-9a-fA-F]/.test(text)) add(unpercent(text));
  return [...all];
}

const REPLACED = /\[[A-Za-z][\w .:-]{0,40}\]|<[^<>\n]{0,60}>|\$\{[^{}\n]{0,80}\}|\{\{[^{}\n]{0,80}\}\}|\*{2,}|[•●·]{2,}|x{3,}|\.{3}|…|%[sdoj]\b/gi;
const NO_VALUE = /^(?:redacted|removed|hidden|masked|filtered|deleted|undefined|null|none|true|false|value|values|string|token|your[-_ \w]{0,30}|password|passwort|secret|name|user|username|pass|placeholder|example|required|optional|include|omit|same-origin)?$/i;
/** Whether a value is empty, a placeholder or a word that stands where a value would. */
const isReplaced = (value) => NO_VALUE.test(value.replace(REPLACED, '').replace(/^[\s"'`\\,;:.()[\]{}-]+|[\s"'`\\,;:.()[\]{}-]+$/g, ''));

const AUTH = 'authorization|proxy-authorization|x-api-key|api-key|x-auth-token|x-access-token|x-session-token|x-amz-security-token|x-goog-api-key|private-token|x-vault-token';
const COOKIE = 'set-cookie2?|cookie';
const QUOTED = '(["\'`])((?:\\\\.|(?!\\QUOTE)[^\\\\\\n]){1,16384})\\QUOTE';
const quoted = (group) => QUOTED.replaceAll('\\QUOTE', `\\${group}`);
const names = `(${COOKIE}|${AUTH})`;
// Between two parts of a header: JSON and Node.js put each on a line of its own, indented as deep as it is.
const GAP = '\\s{0,200}';
// cookie: 'a=b', "authorization"="Bearer x", ["set-cookie", "a=b"], headers["cookie"] : ["a=b"]
// A difference puts its mark before each line, and Python a b before each text of bytes.
const HEADER_QUOTED = new RegExp(`(?<![\\w$-])(?:b(?=["']))?(["'\`]?)${names}\\1\\]?${GAP}(:|=>|=|,)${GAP}(?:[-+]\\s{1,200})?\\[?${GAP}(?:b(?=["']))?${quoted(4)}`, 'gi');
const ANY_QUOTED = '(?:"(?:\\\\.|[^"\\\\\\n]){0,16384}"|\'(?:\\\\.|[^\'\\\\\\n]){0,16384}\')';
// 'set-cookie': ['a=b', 'c=d']: the first value is found above, the others here.
const HEADER_LIST = new RegExp(`(?<![\\w$-])(["'\`]?)${names}\\1\\]?${GAP}(?::|=>)${GAP}\\[((?:${GAP}${ANY_QUOTED},?){1,200})`, 'gi');
const IN_LIST = new RegExp(quoted(1), 'g');
// A line of a request as a log or a dump writes it: "- cookie: a=b", "> Authorization: Basic x"
const HEADER_LINE = new RegExp(`(^[ \\t>*<|→←-]*|(?<![\\w$.-]))${names}:([ \\t]*)([^\\s"'\`][^\\r\\n]{0,16384})`, 'gim');
// The name on a line of its own, and the value alone on the next.
const HEADER_APART = new RegExp(`^[ \\t]{0,200}${names}:?[ \\t]{0,200}\\r?\\n(?=[ \\t]{0,200}([^\\s"'\`][^\\r\\n]{0,16384}))`, 'gim');
// { "name": "Cookie", "value": "a=b" }, in either order
const PAIR_NAME = `["']?name["']?${GAP}:${GAP}["'\`]${names}["'\`]`;
const HEADER_PAIR = new RegExp(`${PAIR_NAME}${GAP},${GAP}["']?value["']?${GAP}:${GAP}${quoted(2)}`, 'gi');
const HEADER_PAIR_TURNED = new RegExp(`["']?value["']?${GAP}:${GAP}${quoted(1)}${GAP},${GAP}${PAIR_NAME}`, 'gi');
const COOKIE_LIST = new RegExp(`["']?cookies["']?${GAP}:${GAP}\\[([^\\]]{1,65536})`, 'gi');
const LIST_VALUE = new RegExp(`["']?value["']?${GAP}:${GAP}${quoted(1)}`, 'gi');
const COOKIE_OBJECT = new RegExp(`["']?value["']?${GAP}:${GAP}${quoted(1)}(?=[^{}]{0,600}?\\b(?:httpOnly|sameSite)\\b)`, 'gi');
// One curl command, over several lines where they end in a backslash, to the next command: an
// address without quotes may hold an &.
const CURL = /\bcurl\s(?:"[^"\n]*"|'[^'\n]*'|\\\r?\n|&(?![&\s])|[^\n"'|;&]){0,8192}/g;
const CURL_GIVEN = /\s(?:(-[bu]|-[a-zA-Z]{1,8}[bu](?=\s))\s{0,3}|(--cookie|--user)[ =]{1,3})["']?([^\s"']{3,4096})/g;
const SCHEME = /^(?:bearer|basic|token|digest|jwt|api-?key|negotiate|ntlm|aws4-hmac-sha256|dpop|key)\s+(.*)$/is;
const OPAQUE = /^[A-Za-z0-9._~+/=:|%-]+$/;
// Digest username="robin", response="…": what signs in stands in a part of its own.
const SIGNING_PART = /(?<![\w-])(?:response|signature|mac|token)\s{0,5}=\s{0,5}\\{0,3}["']?([A-Za-z0-9._~+/=-]{8,})/gi;
const DIGEST_RESPONSE = /(?<![\w-])response\s{0,5}=\s{0,5}\\{0,3}["']?([^"',\s\\]*)/i;
// What stands in a list beside a header's name and is no value: another name, a word of code, a path, an address.
const LIST_WORD = /^(?:[-./]{0,3}(?:[a-z]+\d{0,4}|\d[a-z0-9]{0,2})(?:[-_./:]{1,3}(?:[a-z]+\d{0,4}|\d[a-z0-9]{0,2}))*|x-.*|[a-z]+:\/\/.*|[\w./@-]*\/[\w.@-]*\.(?:[cm]?[jt]sx?|json|css|html?|vue|svelte|py|rb|go|java|kt|php|sh|ya?ml|md)|\d{1,4}(?:[-+.:T]\d{1,5})+Z?)$/i;

/** The values a cookie header holds. */
function cookieIn(value, sets, line) {
  const pairs = sets ? [value.split(';', 1)[0]] : value.split(';');
  return pairs.flatMap((pair) => {
    const [, name, given] = /^\s*([!#$%&'*+.^_`|~\w-]+)=(.*?)\s*$/s.exec(pair) ?? [];
    if (name === undefined) return [];
    // On an unquoted line the value ends at a space or a quote: what follows is not the header's.
    const held = line ? /^(["'])([^"']+)\1/.exec(given)?.[2] ?? given.replace(/^["'`]/, '').split(/[\s"'`]/, 1)[0] : given;
    if (!isReplaced(held)) return [held];
    // {"id":"x"} or '"x"': what its quotes hold, less the names.
    const inner = line && /^[{["'`]/.test(given) ? given.replace(REPLACED, '').match(/[^\s"'`{}[\],:;\\]{3,}(?![^\s"'`{}[\],:;\\]|\\{0,3}["'`]?\s{0,5}:)/g) ?? [] : [];
    return inner.filter((part) => !isReplaced(part));
  });
}

/**
 * The part of a sign-in header's value that signs in, or null.
 * `loose`: no quotes say where the value ends, so code such as `authorization: a.b2,` must
 * not count. `named`: the header's name, such as x-api-key, belongs to no ordinary text.
 */
function signInIn(value, loose, named) {
  const [, given] = SCHEME.exec(value.trim()) ?? [];
  const text = (given ?? value).trim();
  if (isReplaced(text)) return null;
  const word = text.split(/[\s,;]/, 1)[0].replace(/["'`]+$/, '');
  if (given !== undefined) return word.length >= 3 && !isReplaced(word) && (OPAQUE.test(word) || /=/.test(text)) ? word : null;
  if (loose && (/[,({]/.test(text) || text.length < (named ? 8 : 16))) return null;
  return OPAQUE.test(text) && text.length >= 8 && (/\d/.test(text) || text.length >= 20) ? text : null;
}

/**
 * What a pattern below finds: its `kind`, the `text` that holds the secret, and `values`, the
 * parts of that text that are secret wherever else they stand.
 */
const finding = (kind, text, values = [text]) => ({ kind, text, values });

/** What can follow a quote that ends a text: nothing, a space, a sign, or the quote of a longer text. */
const AFTER_QUOTE = /^["'`]{0,3}(?:$|[\s,;)\]}|<>&.:!?])/;
/** What stands before a quote that opens a text inside a cookie or a digest: `a="b"`, `{"a":"b"}`. */
const BEFORE_INNER = /(?:^|[;,\s])[\w!#$%&*+.^~|-]{1,200}\s?=\s?$|[{[:,]\s?$/;

/** Where `quote` closes the text that `value` stands in, past the texts it opens and closes inside, or -1. */
function closes(value, quote) {
  for (let at = value.indexOf(quote); at >= 0; at = value.indexOf(quote, at + 1)) {
    if (value[at - 1] === '\\') continue;
    const after = value.slice(at + 1, at + 5);
    // `Basic abc="` ends in base64's own sign, and not in an opening quote.
    if (BEFORE_INNER.test(value.slice(Math.max(at - 200, 0), at)) && !/^(?:$|[\s,;)\]}|<>&.:!?])/.test(after)) {
      const end = value.indexOf(quote, at + 1);
      if (end < 0) return -1;
      at = end;
    } else if (AFTER_QUOTE.test(after)) return at;
  }
  return -1;
}

/**
 * Where the quote stands that closes the one opened before the header, or -1: the value of
 * `-H 'Cookie: a=b' -H 'X-Api-Key: c'` ends there, and another header can follow.
 */
function closingQuote(value, before, cookie) {
  // No further than the next header: a line can hold many.
  const own = value.slice(0, nextHeader(value));
  // Of a quote inside a longer quoted text, the nearer end is the header's.
  const ends = ['"', "'", '`'].filter((quote) => {
    const open = before.lastIndexOf(quote);
    return open >= 0 && !/[\w\\]/.test(before[open - 1] ?? '');
  }).map((quote) => closes(own, quote)).filter((end) => end >= 0);
  const at = ends.length === 0 ? -1 : Math.min(...ends);
  if (at < 0 || !cookie) return at;
  const rest = own.slice(at);
  return /;\s*(?!charset=)[\w.-]+=/i.test(rest) ? -1 : at;
}
const NEXT_HEADER = new RegExp(`(?<![\\w$.-])(?:${COOKIE}|${AUTH}):`, 'i');
/** Where the next header's name stands in a value, or its length. */
const nextHeader = (value) => {
  const at = value.search(NEXT_HEADER);
  return at < 0 ? value.length : at;
};

/** An unquoted value without the plain words, counts and times at its end, which are not a header's. */
function withoutWords(value) {
  const words = value.split(/(?=\s)/);
  while (words.length > 1 && /^\s(?:[a-z]{1,12}|\d{1,5}|\(\d[\d.]{0,8}m?s\))?$/.test(words.at(-1))) words.pop();
  return words.join('');
}

/** `loose`: no quotes hold the value alone. */
function* headerFinding(name, value, loose = false) {
  if (/cookie/i.test(name)) {
    const held = cookieIn(value, /^set/i.test(name), loose);
    if (held.length > 0) yield finding('a cookie', loose ? withoutWords(value) : value, held);
  } else {
    const response = /^digest\s/i.test(value.trim()) ? DIGEST_RESPONSE.exec(value) : null;
    if (response !== null && isReplaced(response[1])) return;
    const parts = [...value.matchAll(SIGNING_PART)].map(([, part]) => part).filter((part) => !isReplaced(part));
    // The user's name that a digest begins with is no secret.
    const word = response !== null && parts.length > 0 ? null : signInIn(value, loose, !/authorization$/i.test(name));
    if (word !== null) parts.unshift(word);
    else if (response === null || parts.length === 0) return;
    yield finding('a sign-in header', value, parts);
  }
}

/** Whether a whole line after a header's name is its value, and not a sentence below a heading. */
function standsAlone(name, value) {
  if (!/[A-Za-z0-9]/.test(value)) return false;
  if (/cookie/i.test(name)) {
    const given = /^[\w!#$%&*+.^~|-]{1,200}=(\S.*)$/.exec(value)?.[1];
    return given !== undefined && !LIST_WORD.test(given);
  }
  const [, given] = SCHEME.exec(value) ?? [];
  if (given === undefined) return !LIST_WORD.test(value);
  return /^\S{8,}$/.test(given) ? /\d|=$/.test(given) : /^[\w-]{1,40}\s{0,5}=\s{0,5}\S/.test(given);
}

function* headersIn(text) {
  for (const [, quote, name, separator, , value] of text.matchAll(HEADER_QUOTED)) {
    const cookie = /cookie/i.test(name);
    // document.cookie = "a=b" sets a cookie from a page's own script and is no header.
    if (cookie && separator === '=') continue;
    // A list of names, "authorization", "content-md5", holds no value.
    if (separator === ',' && (quote === '' || (!cookie && !SCHEME.test(value) && LIST_WORD.test(value)))) continue;
    yield* headerFinding(name, value);
  }
  for (const [, , name, list] of text.matchAll(HEADER_LIST)) {
    for (const [, , value] of list.matchAll(IN_LIST)) yield* headerFinding(name, value);
  }
  for (const [line] of text.matchAll(CURL)) {
    for (const [, short, long, value] of line.matchAll(CURL_GIVEN)) {
      if (value.startsWith('$')) continue;
      if (short?.endsWith('b') || long === '--cookie') yield* headerFinding('cookie', value);
      else if (/^[^:]{0,200}:[^:$]/.test(value) && !isReplaced(value.slice(value.indexOf(':') + 1))) yield finding('a sign-in header', value, [value.slice(value.indexOf(':') + 1)]);
    }
  }
  const lines = new RegExp(HEADER_LINE);
  for (let match = lines.exec(text); match !== null; match = lines.exec(text)) {
    const [all, before, name, space, value] = match;
    // A line can be long and hold many: only so much before each is read.
    const near = text.slice(Math.max(match.index - 300, 0), match.index + before.length);
    const cookie = /cookie/i.test(name);
    // A value without a scheme holds no quote, so it ends at the first.
    const end = cookie || SCHEME.test(value) ? closingQuote(value, near.slice(near.lastIndexOf('\n') + 1), cookie) : value.search(/["'`]/);
    if (end >= 0) lines.lastIndex = match.index + all.length - value.length + end;
    // cookie:n=r is minified code, unless it starts its line.
    if (space === '' && !/^[ \t>*<|→←-]*$/.test(before)) continue;
    if (space === '' && before === '' && /[(){}]/.test(value)) continue;
    const found = [...headerFinding(name, end < 0 ? value : value.slice(0, end), true)];
    yield* found;
    // Nothing here, such as a value already replaced: the headers after it on the line still count.
    if (end < 0 && found.length === 0) lines.lastIndex = match.index + all.length - value.length + nextHeader(value);
  }
  for (const [, name, given] of text.matchAll(HEADER_APART)) {
    const value = given.trim();
    if (standsAlone(name, value)) yield* headerFinding(name, value, true);
  }
  for (const [, name, , value] of text.matchAll(HEADER_PAIR)) yield* headerFinding(name, value);
  for (const [, , value, name] of text.matchAll(HEADER_PAIR_TURNED)) yield* headerFinding(name, value);
  for (const [, list] of text.matchAll(COOKIE_LIST)) {
    for (const [, , value] of list.matchAll(LIST_VALUE)) if (!isReplaced(value)) yield finding('a cookie', value);
  }
  for (const [, , value] of text.matchAll(COOKIE_OBJECT)) if (!isReplaced(value)) yield finding('a cookie', value);
}

const JWT = /(?<![\w-])eyJ[\w-]{8,}\.(?:eyJ[\w-]{4,}\.[\w-]{8,}|[\w-]*\.[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})/g;
const SECRET_WORDS = 'access_?token|refresh_?token|id_?token|auth_?token|session_?token|bearer_?token|client_?secret|api_?key|private_?key|secret_?key|secret_?access_?key';
const IN_ADDRESS = new RegExp(`[?&#;](?:${SECRET_WORDS}|token|jwt|session|session_?id|sid|sig|signature|x-amz-signature|x-amz-security-token|ticket|samlresponse)=([^&#\\s"'<>\\\\]{8,})`, 'gi');
const PASSWORD_IN_FORM = /(?:^|[?&\s"'`])(?:password|passwd|pwd|passcode|otp|one_?time_?code)=([^&\s"'`<>\\]{4,})/gim;
const OAUTH_CODE = /[?&](?:code=([^&#\s"'<>\\]{8,})[^\s"'<>]{0,2000}&state=|state=[^\s"'<>]{0,2000}&code=([^&#\s"'<>\\]{8,}))/gi;
const NAMED_IN_JSON = new RegExp(`["'](?:${SECRET_WORDS}|token|jwt)["']\\s{0,5}:\\s{0,5}${quoted(1)}`, 'gi');
const PASSWORD_IN_JSON = new RegExp(`["'](?:password|passwd|passcode|otp|one_?time_?(?:code|password)|totp)["']\\s{0,5}:\\s{0,5}${quoted(1)}`, 'gi');
const IN_ADDRESS_LOGIN = /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:@"'`<>]{1,200}:([^\s/@"'`<>]{1,200})@/gi;
const TOTP_KEY = /otpauth:\/\/[^\s"'<>]{0,500}?secret=([A-Z2-7]{8,})/gi;
const BARE_BEARER = /\bBearer\s+([A-Za-z0-9._~+/-]{16,}=*)/g;

const opaque = (value) => OPAQUE.test(value) && /\d/.test(value) && !isReplaced(value);

function* tokensIn(text) {
  for (const [, value] of text.matchAll(IN_ADDRESS)) if (opaque(value)) yield finding('a token in an address', value);
  for (const [, one, other] of text.matchAll(OAUTH_CODE)) if (opaque(one ?? other)) yield finding('a sign-in code in an address', one ?? other);
  for (const [, value] of text.matchAll(BARE_BEARER)) if (/\d/.test(value)) yield finding('a token', value);
  for (const [, , value] of text.matchAll(NAMED_IN_JSON)) if (value.length >= 12 && opaque(value)) yield finding('a token', value);
  for (const [, value] of text.matchAll(PASSWORD_IN_FORM)) if (/\d|%/.test(value) && !isReplaced(value)) yield finding('a password or a code', value);
  for (const [, , value] of text.matchAll(PASSWORD_IN_JSON)) {
    if (value.length >= 4 && !/\s/.test(value) && /\d|[^\w.:/-]/.test(value) && !isReplaced(value)) yield finding('a password or a code', value);
  }
  for (const [, value] of text.matchAll(IN_ADDRESS_LOGIN)) if (!isReplaced(value)) yield finding('a password in an address', value);
  for (const [, value] of text.matchAll(TOTP_KEY)) yield finding('the key of a two-step code', value);
}

/**
 * For a line in which a private key begins after other text, such as a container's name or a
 * time: what takes the same beginning, digits apart, off a later line, or null where the line
 * does not begin so. Null itself where nothing but quotes and marks stands before the key.
 * @param {string} before what stands before the key's header on its line
 * @returns {((line: string) => { name: string, text: string } | null) | null}
 */
export function nameBefore(before) {
  if (before.length > 300 || /^(?:\/\/|[\s"'`,#*>|+-])*$/.test(before)) return null;
  // `web-1  | KEY="` begins the first line only: a later one may begin with its first words alone.
  const words = before.match(/\s*\S+(?:\s+$)?/g).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d+/g, '\\d+').replace(/\s+/g, '\\s+'));
  const pattern = new RegExp(`^${words.join('(?:')}${')?'.repeat(words.length - 1)}\\s*`);
  return (line) => {
    const [name] = pattern.exec(line) ?? [];
    return name === undefined ? null : { name, text: line.slice(name.length) };
  };
}

/** How many lines of other programs can stand between two lines of a key. */
export const MOST_BETWEEN = 20;
const KEY_LINES = 400;

/** What a line inside a private key holds, less the quotes and marks a source file puts around it. */
export const keyText = (line) => (line.length > 10000 ? line.trim()
  : uncolour(line).replace(/^(?:\/\/\s|[\s"'`,#*>|+])+/, '').replace(/(?:\\[nr]|["'`,;)|\\\s+])+$/, ''));
const PEM_FIELD = /^(?:Proc-Type|DEK-Info|Version|Comment|Hash|MessageID|Charset|X-[\w-]+): /;
/**
 * Where a private key stands after one more line of it, or null when the line is none of it. A
 * header alone, in an error, is followed by ordinary lines: only long runs of base64 are a key's,
 * and after them one shorter run, its last line, and a checksum.
 * @param {'begun' | 'body' | 'last'} state
 */
export function keyAfter(state, line) {
  const text = keyText(line);
  if (text === '') return state;
  if (state === 'begun' && PEM_FIELD.test(text)) return state;
  if (state !== 'last' && /^[A-Za-z0-9+/=]{20,}$/.test(text)) return 'body';
  if (state === 'body' && /^[A-Za-z0-9+/=]+$/.test(text)) return 'last';
  return state !== 'begun' && /^=[A-Za-z0-9+/]{4}$/.test(text) ? 'last' : null;
}
/**
 * The same for a key whose lines begin with a name, which another program's may begin with too: a
 * short word of theirs does not end the key, and counts as its last line only at a length base64 has.
 */
export function namedKeyAfter(state, line) {
  const text = keyText(line);
  if (/^[A-Za-z0-9+/=]{20,}$/.test(text)) return 'body';
  const next = keyAfter(state, line);
  return next === 'last' && !text.startsWith('=') && text.length % 4 !== 0 ? null : next;
}

/** The lines of each private key whose lines begin with a name or a time, without it. */
function* namedKeys(lines) {
  for (let at = 0; at < lines.length; at += 1) {
    const header = [...lines[at].matchAll(KEY_HEADER)].at(-1);
    const named = header === undefined ? null : nameBefore(lines[at].slice(0, header.index));
    if (named === null) continue;
    const own = [lines[at].slice(header.index)];
    let state = 'begun';
    for (let next = at + 1, between = 0; next < lines.length && own.length < KEY_LINES && between < MOST_BETWEEN; next += 1) {
      const line = named(lines[next]);
      if (line !== null && /-----(?:BEGIN|END)/.test(line.text)) {
        own.push(line.text.split('-----BEGIN', 1)[0]);
        break;
      }
      const after = line === null ? null : namedKeyAfter(state, line.text);
      if (after === null) between += 1;
      else {
        between = 0;
        state = after;
        own.push(line.text);
      }
    }
    yield own;
  }
}

/** Tokens nothing else looks like: the known kinds and JSON web tokens. */
function* realTokensIn(text, allowed) {
  const lines = text.split('\n');
  const named = text.includes('PRIVATE KEY') ? [...namedKeys(lines)] : [];
  for (const { kind, sha256 } of [lines, ...named].flatMap((own) => findKeys(own.map((line, i) => ({ line: i + 1, text: line }))))) {
    if (!allowed.some((entry) => entry.kind === kind && entry.sha256 === sha256)) yield `a known kind of key or token (${kind})`;
  }
  JWT.lastIndex = 0;
  if (JWT.test(text)) yield 'a JSON web token';
}

// #userPass, #passField, #pinCode: here the capital letter is what tells the words apart.
const CAMEL_FIELD = /(?<=[a-z])(?<!boarding|season|ski|day|bus|travel|lift|rail|[tT]ests)(?:Pass|PASS|Pw|PW)(?![a-z])|\b(?:pass|pw|pin|otp)(?:Field|Input|Code|Box)\b/;
const PASSWORD_FIELD = /(?:^|["'])(?:pass|pw|psw)(?![a-z]| \w)|(?<!boarding|season|ski|day|bus|travel|lift|rail)[#._=[-](?:pass|pw|psw)(?![a-z])|pass(?:wor[dt]|code|phrase|wd|[-_ ]?key)|\bpwd\b|kennwort|wachtwoord|contrase|mot de passe|senha|parola d'ordine/i;
const CODE_FIELD = /(?:one[-_ ]?time|verification|security|authenticat\w*|confirmation|access|log[-_ ]?in|sign[-_ ]?in|2fa|two[-_ ]?(?:factor|step)|mfa|sms|backup|recovery|reset|\d[-_ ]?digit)[-_ ]?(?:\w+[-_ ]){0,2}(?:code|pin|token)|(?:one[-_ ]?time|verification|security|confirmation|access|log[-_ ]?in|\d[-_ ]?digit)[-_ ]?number/i;
const CODE_WORD = /(?:^|[^a-z])(?:t?otp|2fa|mfa|pin)(?![a-z])/i;
const BARE_CODE = /(?:^|["'#=(])(?:enter )?(?:(?:the|your) )?code(?:$|:|["')\]]|\s(?:from|sent|we)\b)/i;
const KEY_FIELD = /api[-_ ]?(?:key|token)|access[-_ ]?token|secret/i;
// "Password hint", "API key name", "#pin-title": a name that is about a secret as a whole, and of none.
const ABOUT_ONE = '#?(?:[a-z0-9]+[-_ ]){0,3}(?:pass[a-z]*|code|pin|token|secret|key)[-_ ](?:[a-z0-9]+[-_ ])?(?:name|hint|label|description|title)';
const ALL_ABOUT_ONE = new RegExp(`^\\s*${ABOUT_ONE}\\s*$`, 'i');
const QUOTED_ABOUT_ONE = new RegExp(`(["'\`])${ABOUT_ONE}\\1`, 'gi');
/** Whether what names a field, its label, its selector or its attributes, says it takes a secret. */
function isSecretField(field, value = '') {
  if (ALL_ABOUT_ONE.test(field)) return false;
  // Only the name itself goes: the others of the same field still count.
  const named = field.replace(QUOTED_ABOUT_ONE, '$1$1');
  if ([CAMEL_FIELD, PASSWORD_FIELD, CODE_FIELD, CODE_WORD, KEY_FIELD].some((kind) => kind.test(named))) return true;
  // A field called just "Code" may take a coupon's or a course's: words with a space are none that signs in.
  return BARE_CODE.test(named) && !/^[A-Za-z]+(?: [A-Za-z]+)+$/.test(value);
}

const LOCATOR = '(?:getBy\\w+|locator|frameLocator)\\([^\\n;]{0,300}?\\)';
const TYPING = 'fill|type|pressSequentially';
const FILLED = [
  // getByLabel('Password').fill('x')
  new RegExp(`(${LOCATOR})\\s{0,20}\\.\\s{0,20}(?:${TYPING})\\(\\s{0,5}${quoted(2)}`, 'g'),
  // page.fill('#password', 'x')
  new RegExp(`\\.(?:${TYPING})\\(\\s{0,5}["'\`]([^\\n]{1,300}?)["'\`]\\s{0,5},\\s{0,5}${quoted(2)}`, 'g'),
  // "selector":"internal:label=\"Password\"i","strict":true,"value":"x"
  new RegExp(`["'](?:selector|locator)["']\\s{0,5}:\\s{0,5}["']([^\\n]{0,300}?)["']\\s{0,5},[^{}\\n]{0,200}?["'](?:value|text)["']\\s{0,5}:\\s{0,5}${quoted(2)}`, 'g'),
];
// Fill "x" getByLabel('Password'), with or without the names a report puts between them
const STEP_TITLE = /\b(?:Fill|Type|Press sequentially)\s+(?:text\s+)?"((?:(?!",")[^\n]){1,500}?)"["',\s]{0,5}(?:"?subtitle"?\s{0,5}:\s{0,5}["'])?\s{0,5}((?:getBy\w+|locator|frameLocator)\([^\n]{0,300})/g;
// waiting for getByLabel('Password') … locator resolved to <input …> … fill("x")
const CALL_LOG = /waiting for ([^\n]{1,500}\n(?:(?!waiting for )[^\n]{0,2000}\n){0,20}?)[^\n]{0,40}\b(?:fill|type)\("((?:\\.|[^"\\\n]){1,500})"\)/g;
// Expect "toHaveValue" … waiting for getByLabel('Password') … unexpected value "x". Other checks print a page's text.
// A check with a message of its own has that in place of Expect: there the error's first line tells.
const CHECK_LOG = /(?:Expect "[^"\n]{0,40}(?:toHaveValue|toHaveJSProperty)"|\bto(?:HaveValue|HaveJSProperty)\([^\n]{0,200}\) failed)([^\n]{0,500}\n(?:(?!- Expect "|[^\n]{0,300}\) failed\n)[^\n]{0,2000}\n){1,40}?)[^\n]{0,40}\bunexpected value "((?:\\.|[^"\\\n]){1,500})"/g;
// expect(locator).toHaveValue(expected) failed … Locator: getByLabel('Password') … Expected: "x" … Received: "y"
const VALUE_CHECK = /\btoHaveValue\([^\n]{0,80}\n\s{0,20}Locator:\s{0,10}([^\n]{1,500})((?:\n\s{0,8}(?:Expected|Received)[^\n]{0,2000}){1,2})/g;
// - textbox "Password" [ref=e5]: x
const PAGE_REPORT = /\b(?:textbox|searchbox|spinbutton)\s+"((?:\\.|[^"\\\n]){1,300})"(?:\s\[[^\]\n]{0,80}\]){0,8}\s{0,3}:([^\n]*)((?:\n\s+- [^\n]*){0,6})/g;
const INPUT = /<input\b([^<>]{0,3000})>/gi;
/**
 * What an `<input` holds from `from` on, up to the `>` that ends it: one inside an attribute's
 * quotes does not. Null where it does not end, or not as an element.
 * @returns {{ attributes: string, ends: boolean } | null} `ends`: false where the text stops first
 */
export function inputAt(text, from) {
  const last = Math.min(text.length, from + 3000);
  for (let at = from; at < last; at += 1) {
    const sign = text[at];
    if (sign === '>') return { attributes: text.slice(from, at), ends: true };
    if (sign === '<') return null;
    if ((sign === '"' || sign === "'") && /=\s{0,20}$/.test(text.slice(Math.max(at - 21, from), at))) {
      at = text.indexOf(sign, at + 1);
      if (at < 0) return text.length <= last ? { attributes: text.slice(from), ends: false } : null;
    }
  }
  return text.length <= last ? { attributes: text.slice(from), ends: false } : null;
}
const SNAPSHOT_VALUE = '__playwright_value_';

/** The values typed into a field for a password or a code, as one view of a text shows them. */
function* typedIn(text) {
  for (const pattern of FILLED) {
    for (const [, field, , value] of text.matchAll(pattern)) if (isSecretField(field, value)) yield value;
  }
  for (const [, value, after] of text.matchAll(STEP_TITLE)) {
    const field = /^(?:(?:\.|\s>>\s)?\w+\([^\n]*?\))+/.exec(after)?.[0] ?? after;
    if (isSecretField(field, value)) yield value;
  }
  for (const pattern of [CALL_LOG, CHECK_LOG]) {
    for (const [, field, value] of text.matchAll(pattern)) if (isSecretField(field, value)) yield value;
  }
  for (const [, field, lines] of text.matchAll(VALUE_CHECK)) {
    for (const [, value] of lines.matchAll(/^\s*(?:Expected|Received)[^":\n]{0,40}: *"(.+)"\s*$/gm)) if (isSecretField(field, value)) yield value;
  }
  for (const [, field, raw, below] of text.matchAll(PAGE_REPORT)) {
    const value = raw.trim() || (/\n\s+- text: ([^\n]*)/.exec(below)?.[1] ?? '');
    if (isSecretField(field, value)) yield value;
  }
  const inputs = new Set([...text.matchAll(INPUT)].map(([, attributes]) => attributes));
  for (const { index } of text.matchAll(/<input\b/gi)) {
    const element = inputAt(text, index + 6);
    if (element?.ends) inputs.add(element.attributes);
  }
  for (const attributes of inputs) {
    const value = /\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attributes);
    if (value && isSecretInput(attributes)) yield value[1] ?? value[2] ?? value[3] ?? '';
  }
  for (let at = text.indexOf(SNAPSHOT_VALUE); at >= 0; at = text.indexOf(SNAPSHOT_VALUE, at + 1)) {
    const value = /^__playwright_value_["']?\s{0,3}:\s{0,3}(["'])((?:\\.|(?!\1)[^\\\n]){0,2000})\1/.exec(text.slice(at, at + 2100));
    if (!value) continue;
    const from = Math.max(at - 3000, text.lastIndexOf('{', at));
    const end = text.indexOf('}', at + value[0].length);
    if (isSecretInput(text.slice(from, end < 0 ? at + 3000 : Math.min(end, at + 3000)).replace(value[2], ''))) yield value[2];
  }
}

/** An input's attributes: a type other than a text one, such as a checkbox or a hidden field, takes nothing typed. */
function isSecretInput(attributes) {
  const type = /["'\s]?type["']?\s{0,3}[:=]\s{0,3}["']?(\w+)/i.exec(attributes)?.[1]?.toLowerCase();
  if (type === 'password') return true;
  if (['checkbox', 'radio', 'submit', 'button', 'hidden', 'reset', 'image', 'file'].includes(type)) return false;
  return /one-time-code/i.test(attributes) || isSecretField(attributes);
}

const unquoted = (value) => value.trim().replace(/^(["'])(.*)\1$/s, '$2');

/** @returns {string[]} each value a test typed into a field for a password or a code */
export function typedValues(text) {
  const found = new Set();
  for (const view of views(text)) {
    for (const raw of typedIn(view)) {
      const value = unquoted(raw);
      if (value !== '' && !isReplaced(value)) found.add(value);
    }
  }
  return [...found];
}

/** The known keys and JSON web tokens of `realTokensIn`, each with its value, but for private keys. */
function* realTokenFindings(text, allowed) {
  for (const { kind, value, sha256 } of keysIn(text)) {
    if (!allowed.some((entry) => entry.kind === kind && entry.sha256 === sha256)) yield finding(`a known kind of key or token (${kind})`, value);
  }
  JWT.lastIndex = 0;
  for (const [value] of text.matchAll(JWT)) yield finding('a JSON web token', value);
}

const MADE_UP_WORDS = 'wrong|incorrect|invalid|bad|fake|mismatch|mismatched|not|my|the|a|an|this|is|your|password|passwort|pass|code|pin|token|secret|key|value|test';
const MADE_UP = new RegExp(`^(?:(?:${MADE_UP_WORDS})[-_. ]?){1,6}\\d{0,4}[!.?]?$`, 'i');
/** Whether a typed value says itself that it is made up to be refused, such as `wrong-password-1`, or is a code of one repeated digit. */
const isMadeUp = (value) => (MADE_UP.test(value) && /wrong|incorrect|invalid|bad|fake|mismatch|not/i.test(value)) || /^(\d)\1{3,}$/.test(value);
/** Whether ordinary text holds a typed value too, such as `Password` or `123`, so that it cannot be looked for elsewhere. */
export const isOrdinary = (value) => value.length < SHORTEST || isMadeUp(value) || isShortWord(value);

/** Whether a name is on the project's list, by itself or by an entry that starts with `*`, in any case, as GitHub compares names. */
export const isListedName = (given, list) => {
  const name = given.toUpperCase();
  return list.map((entry) => entry.toUpperCase()).some((entry) => (entry.startsWith('*') ? name.endsWith(entry.slice(1)) : name === entry));
};

/**
 * @param {{ secrets?: Record<string, unknown>, notPasswords?: string[], typed?: Iterable<string>, allowedKeys?: { kind: string, sha256: string }[] }} [given]
 *   `secrets`: the job's secrets by name. `notPasswords`: names that are no password, exactly
 *   or with a leading `*`. `typed`: what tests typed, from `typedValues`, in any file.
 *   `allowedKeys`: the keys the project declared made up or replaced, from known-keys.mjs.
 * @returns {{ tooShort: string[], unsearched: string[], searched: number, inText: (text: string) => string[], inValues: (text: string) => string[], inCoverage: (text: string) => string[], inBytes: (data: Buffer) => string[], findings: (text: string) => { kind: string, text: string, values: string[] }[], known: { kind: string, forms: string[] }[] }}
 *   `tooShort` names the secrets not searched for, `unsearched` those that are no password, and
 *   `searched` counts the others. `inText` looks for everything, `inValues` for the secrets'
 *   values only, `inCoverage` for values and real tokens only, `inBytes` for the values as
 *   written. Each answers with the kinds found, each once. `findings` gives what `inText` finds
 *   by its shape or its field, with the text itself, and `known` the values searched for in
 *   every form: both for a caller that takes them out, and never for a message. A private key
 *   is only in `inText`.
 */
export function createSearch({ secrets = {}, notPasswords = [], typed = [], allowedKeys = [] } = {}) {
  const known = [];
  const tooShort = [];
  const unsearched = [];
  for (const [name, raw] of Object.entries(secrets)) {
    const value = raw == null ? '' : String(raw).trim();
    if (value === '') continue;
    if (isListedName(name, notPasswords)) unsearched.push(name);
    else if (value.length < SHORTEST) tooShort.push(name);
    else known.push({ kind: `the value of the secret ${name}`, forms: formsOf(value) });
  }
  const typedForms = [];
  for (const value of typed) {
    if (isOrdinary(value)) continue;
    // A run of letters and digits counts only whole: 482913 is not in 14829137.
    if (/^[A-Za-z0-9]+$/.test(value)) typedForms.push(new RegExp(`(?<![A-Za-z0-9])${value}(?![A-Za-z0-9])`));
    else typedForms.push(...formsOf(value));
  }
  const holds = (text, form) => (typeof form === 'string' ? text.includes(form) : form.test(text));
  const values = (all) => known.filter(({ forms }) => forms.some((form) => all.some((text) => text.includes(form)))).map(({ kind }) => kind);
  return {
    tooShort,
    known,
    findings: (text) => [
      ...views(text).flatMap((view) => [...headersIn(view), ...tokensIn(view), ...realTokenFindings(view, allowedKeys)]),
      ...typedValues(text).filter((value) => !isMadeUp(value)).map((value) => finding(TYPED, value)),
    ],
    unsearched,
    searched: known.length,
    inValues: (text) => values(views(text)),
    inText(text) {
      const all = views(text);
      const kinds = new Set(values(all));
      for (const view of all) {
        for (const { kind } of headersIn(view)) kinds.add(kind);
        for (const { kind } of tokensIn(view)) kinds.add(kind);
        for (const kind of realTokensIn(view, allowedKeys)) kinds.add(kind);
        if (typedForms.some((form) => holds(view, form))) kinds.add(TYPED);
      }
      if (typedValues(text).some((value) => !isMadeUp(value))) kinds.add(TYPED);
      return [...kinds];
    },
    inCoverage(text) {
      const all = views(text);
      return [...new Set([...values(all), ...all.flatMap((view) => [...realTokensIn(view, allowedKeys)])])];
    },
    inBytes: (data) => known.filter(({ forms }) => forms.some((form) => data.includes(form))).map(({ kind }) => kind),
  };
}
