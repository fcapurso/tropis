// Level: unit
/**
 * Tests scripts/log-filter.mjs: what it takes out of a text, line by line, and what
 * `pipeline.mjs run <stage>` prints through it from a real script in a throwaway git
 * repository. Not installed. Every secret here is made up. The failures are in the words
 * Playwright 1.63 prints.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogFilter } from '../scripts/log-filter.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const scripts = resolve(here, '../scripts');
const made = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const PASSWORD = 'made-Up&Pass9';
const COOKIE = 'Zq8madeUpSession';
const TYPED = 'typed-Qx7-pw';
const TOKEN = 'abc123def456ghi';
const SECRETS = { APP_PASSWORD: PASSWORD };
const KEY = 'Zt93kfPq28LmVb6Yw1nC4e';
const GONE = '[removed]';

/** What one output prints of `text`, given to it whole or in pieces of `size` characters. */
function printed(text, { size, ...given } = {}) {
  const filter = createLogFilter({ secrets: SECRETS, commands: true, ...given });
  const stream = filter.stream();
  let out = '';
  for (let at = 0; at < text.length; at += size ?? text.length) out += stream.push(text.slice(at, at + (size ?? text.length)));
  return out + stream.end();
}

const REFUSED = (value) => `    Error: locator.fill: Error: Element is not an <input>
    Call log:
      - waiting for getByLabel('Password')
        - locator resolved to <div id="d" aria-label="Password">x</div>
        - fill("${value}")
      - attempting fill action
`;

describe('what is taken out of a line', () => {
  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it.each([
    ['a secret as it is', `the password ${PASSWORD} was refused`, `the password ${GONE} was refused`],
    ['a secret in an address', `at /x?p=${encodeURIComponent(PASSWORD)}`, `at /x?p=${GONE}`],
    ['a secret in JSON in HTML', 'say made-Up&amp;Pass9.', `say ${GONE}.`],
    ['a cookie nobody saved', `  - cookie: sid=${COOKIE}; theme=dark`, `  - cookie: ${GONE}`],
    ['a cookie in an object', `{ headers: { 'set-cookie': 'sid=${COOKIE}; Path=/' } }`, `{ headers: { 'set-cookie': '${GONE}' } }`],
    ['a sign-in header nobody saved', '  - authorization: Bearer madeUpTok3nValue99', `  - authorization: ${GONE}`],
    ['a token in an address', `GET https://shop.example.com/slow?token=${TOKEN}&page=2`, `GET https://shop.example.com/slow?token=${GONE}&page=2`],
    ['a known kind of key', `key ${'glpat-'}${'aB3dE5gH7jK9mN1pQ3sT'}`, `key ${GONE}`],
    ['a password in a form', 'body: user=robin&password=Winter-2031x', `body: user=robin&password=${GONE}`],
  ])('%s', (_, line, cleaned) => {
    expect(printed(`before\n${line}\nafter\n`)).toBe(`before\n${cleaned}\nafter\n`);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it('a secret as base64, broken over lines', () => {
    const long = Array.from({ length: 12 }, (_, i) => `part${i}Zx`).join('-');
    const wrapped = Buffer.from(`user:${long}`).toString('base64').replace(/.{76}/g, '$&\n');
    const out = printed(`${wrapped}\n`, { secrets: { KEY: long } });
    const kept = out.replaceAll(GONE, '');
    for (const line of wrapped.split('\n')) expect(kept).not.toContain(line.slice(-20));
  });

  it('a name the project marked as no password stays', () => {
    const given = { secrets: { APP_USER: 'robin@example.com' } };
    expect(printed('hello robin@example.com\n', given)).toBe(`hello ${GONE}\n`);
    expect(printed('hello robin@example.com\n', { ...given, notPasswords: ['*_USER'] })).toBe('hello robin@example.com\n');
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it('a cookie as Node.js prints one, whose use comes after its value, in colour too', () => {
    const object = (paint) => `[\n  {\n    name: ${paint("'sid'")},\n    value: ${paint(`'${COOKIE}'`)},\n    domain: ${paint("'shop.example.com'")},\n    httpOnly: ${paint('true')}\n  }\n]\n`;
    expect(printed(object((text) => text))).toBe(object((text) => text).replace(COOKIE, GONE));
    const coloured = printed(object((text) => `\u001b[32m${text}\u001b[39m`));
    expect(coloured).not.toContain(COOKIE);
    expect(coloured).toContain('shop.example.com');
  });

  it('a value in an object that is no cookie stays, and its lines keep their order', () => {
    const text = "{\n  name: 'colour',\n  value: 'green-12345678',\n  size: 3\n}\nend\n";
    expect(printed(text)).toBe(text);
    const open = `  value: 'a1'\n${'  more: 1\n'.repeat(30)}`;
    expect(printed(open)).toBe(open);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it('a private key, on lines of its own and in one line', () => {
    const body = Array.from({ length: 4 }, (_, i) => `${'QmFzZTY0'.repeat(7)}made${i}`);
    const key = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
    const end = ['-----END ', 'PRIVATE KEY-----'].join('');
    const out = printed(`${key}\n${body.join('\n')}\nQmFz\n${end}\nnext line\n{"k":"${key}\\n${body.join('\\n')}\\n${end}\\n"}\n`);
    expect(out).not.toContain('QmFz');
    expect(out).toContain('\nnext line\n');
    // A blank line, a named field, quotes and a line end as a source file has them.
    const quoted = printed(`${key}\nDEK-Info: AES,1\n\n'${body.join("\\n' +\n'")}\\n' +\nshort1=\n=ab12\n${end}\n`);
    expect(quoted).toBe(`${key}\n${GONE}\n\n${`${GONE}\n`.repeat(6)}${GONE}${end}\n`);
    // A header alone, as a parser's message has it, takes nothing with it.
    expect(printed(`no ${key} found\nin the file\n`)).toBe(`no ${key} found\nin the file\n`);
    const failed = `loading ${key}\nError: could not read the key\nFAIL\n\nTests: 3 failed\n12\n at x (y)\n`;
    expect(printed(failed)).toBe(failed);
    // What follows its end on the line is read too, and colours hide no line of it.
    expect(printed(`K="${key}\n${body[0]}\n${end}" APP=${PASSWORD}\n`)).toBe(`K="${key}\n${GONE}\n${GONE}${end}" APP=${GONE}\n`);
    const green = [key, ...body, end].map((line) => `\u001b[32m+${line}\u001b[m\n`).join('');
    expect(printed(green)).not.toContain('QmFz');
    // Two keys run together.
    expect(printed(`${key}\n${body[0]}\n${end}${key}\n${body[1]}\n${end}\n`)).toBe(`${key}\n${GONE}\n${GONE}${end}${key}\n${GONE}\n${GONE}${end}\n`);
    // Cut short after its first line, it takes one short word at most.
    expect(printed(`${key}\n${body[0]}\nTests: 3 failed\n12\n`)).toBe(`${key}\n${GONE}\nTests: 3 failed\n12\n`);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#2
  it.each([
    ['a field that refused it', REFUSED(TYPED), TYPED],
    ['a short code', REFUSED('4711').replace("'Password'", "'One-time code'"), '"4711"'],
    ['a page report', `- text: Password\n- textbox "Password" [ref=e5]: ${TYPED}\n- button "Go"\n`, TYPED],
    ['a page report with its text below', `- textbox "One-time code" [ref=e5]:\n  - /placeholder: 000000\n  - text: "482913"\n`, '482913'],
    ['a failed check of the value', `    Error: expect(locator).toHaveValue(expected) failed\n\n    Locator:  getByLabel('One-time code')\n    Expected: "000001"\n    Received: "482913"\n    Timeout:  500ms\n`, '482913'],
    ['the source of a test', `    > 6 |   await page.getByLabel('Password').fill('${TYPED}');\n`, TYPED],
  ])('what was typed, in %s', (_, text, value) => {
    const out = printed(text);
    expect(out).not.toContain(value);
    expect(out.split('\n')).toHaveLength(text.split('\n').length);
    // Every other line is as it was.
    const held = (line) => line.includes(value) || line.includes('00000');
    expect(out.split('\n').filter((line) => !line.includes(GONE))).toEqual(text.split('\n').filter((line) => !held(line) || out.includes(line)));
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#2
  it('a short code goes, also where the lines before it read as holding a secret', () => {
    const filter = createLogFilter();
    const stream = filter.stream();
    // The value is printed after a second, before the line that says it is a cookie.
    let out = stream.push(`cookies: [\n  {\n    name: 'sid',\n    value: '${COOKIE}',\n`) + stream.release();
    out += stream.push("    httpOnly: true\n    - waiting for getByLabel('One-time code')\n    - fill(\"4711\")\n    - fill(\"Winter\")\n") + stream.end();
    expect(out).toContain(`- fill("${GONE}")\n`);
    expect(out).not.toMatch(/4711/);
  });

  it('what follows a cookie on its line stays', () => {
    expect(printed('  x  2 a.spec.ts:9:1 > sets cookie: theme=dark mode (735ms)\n2 failed, cookie: a=b1234567; c=d7654321 and 3 passed\n'))
      .toBe(`  x  2 a.spec.ts:9:1 > sets cookie: ${GONE} mode (735ms)\n2 failed, cookie: ${GONE} and 3 passed\n`);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it.each([
    [`set-cookie: sid=Abc12345; Path=/, auth=${COOKIE}; HttpOnly`],
    [`set-cookie: a=Abc12345; Expires=Wed, 21 Oct 2027 07:28:00 GMT, auth=${COOKIE}`],
    [`cookie: a=Abc12345, auth=${COOKIE}`],
    [`cookie: sid="Abc ${COOKIE}"; b=c`],
    [`cookie: name=Jane ${COOKIE}; b=c`],
    [`curl -H 'Cookie: sid='"${COOKIE}"'; x=1' -o out`],
    [`curl -H 'Cookie: sid=abc'\\''${COOKIE}' -o out`],
    [`"cookie: prefs={"a":"b","c":"${'x'.repeat(600)}"}; sid=${COOKIE}"`],
    [`"cookie: prefs={"id":"${COOKIE}"}; sid=${TOKEN}"`],
  ])('more than one cookie on a line, or one with a space: %s', (line) => {
    expect(printed(`${line}\n`)).not.toContain(COOKIE);
  });

  it.each([
    [`curl -H 'Cookie: sid=${COOKIE}' https://shop.example.com/x -o out`, `curl -H 'Cookie: ${GONE}' https://shop.example.com/x -o out`],
    [`{"msg":"request cookie: sid=${COOKIE}","status":500,"error":"Cannot read x"}`, `{"msg":"request cookie: ${GONE}","status":500,"error":"Cannot read x"}`],
    [`curl -H 'X-Api-Key: ${KEY}' https://shop.example.com/x`, `curl -H 'X-Api-Key: ${GONE}' https://shop.example.com/x`],
    [`curl -H 'Cookie: sid=${COOKIE}' -H 'X-Api-Key: ${KEY}' -o out`, `curl -H 'Cookie: ${GONE}' -H 'X-Api-Key: ${GONE}' -o out`],
    [`curl -H 'Cookie: theme=dark' -H 'Private-Token: ${KEY}' -o out`, `curl -H 'Cookie: ${GONE}' -H 'Private-Token: ${GONE}' -o out`],
    [`curl -H "X-Api-Key: $KEY" -H "Cookie: sid=${COOKIE}" -o out`, `curl -H "X-Api-Key: $KEY" -H "Cookie: ${GONE}" -o out`],
    [`["Set-Cookie: a=${TOKEN}; Path=/","Set-Cookie: b=${COOKIE}; Path=/"]`, `["Set-Cookie: ${GONE}","Set-Cookie: ${GONE}"]`],
    [`{"a":"request cookie: a=${TOKEN}","b":"response set-cookie: sid=${COOKIE}; Path=/"}`, `{"a":"request cookie: ${GONE}","b":"response set-cookie: ${GONE}"}`],
    [`curl -H 'Cookie: sid=${COOKIE}' -H 'Content-Type: text/html; charset=utf-8' -o out`, `curl -H 'Cookie: ${GONE}' -H 'Content-Type: text/html; charset=utf-8' -o out`],
  ])('what follows the quote that ends a header stays, but for another header: %s', (line, cleaned) => {
    expect(printed(`${line}\n`)).toBe(`${cleaned}\n`);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it.each(['set-cookie', 'authorization', 'x-api-key', 'x-vault-token', 'x-amz-security-token'])('a header whose values are in a list, one a line: %s', (name) => {
    const list = (one, two) => `{\n  "${name}": [\n    "${one}",\n    "${two}"\n  ]\n}\n`;
    const [one, two] = name === 'set-cookie' ? [`a=${COOKIE}`, `b=${TOKEN}`] : [`${COOKIE}8901234567`, `${TOKEN}1234567`];
    expect(printed(list(one, two))).toBe(list(GONE, GONE));
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#1
  it.each([
    ['in backticks', `sent \`x-api-key: ${KEY}\` to it`],
    ['in backticks, with a scheme', `sent \`authorization: Bearer ${KEY}\`, and failed`],
    ['in quotes inside a longer text', `"the call with 'x-api-key: ${KEY}' failed"`],
    ['in quotes inside a longer text, at its end', `Error: "curl -H 'X-Api-Key: ${KEY}'" failed`],
    ['in double quotes inside single ones', `'the call with "Private-Token: ${KEY}" failed, (again)'`],
    ...[';', '; echo done', '.', ':', '|', '>out', '&', '!', '?'].map((sign) => [`with ${sign} after its quote`, `curl -H 'X-Api-Key: ${KEY}'${sign}`]),
    ['with a scheme and a semicolon', `h="Authorization: Basic ${KEY}="; curl x`],
  ])('a header %s', (_, line) => {
    expect(printed(`${line}\n`)).toBe(`${line.replace(new RegExp(`(?:Bearer |Basic )?${KEY}=?`), GONE)}\n`);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#2
  it.each([
    [`authorization: Digest username="robin", realm="a b", response="${KEY}"`, `authorization: ${GONE}`],
    [`-H 'Authorization: Digest username="robin", response="${KEY}"' -o out`, `-H 'Authorization: ${GONE}' -o out`],
    [`"authorization: Digest username="robin", response="${KEY}"" sent`, `"authorization: ${GONE}" sent`],
    [`"authorization: Digest username = "robin", response = "${KEY}"" sent`, `"authorization: ${GONE}" sent`],
    [`\`Authorization: Digest username="robin", cnonce="", response="${KEY}"\` sent`, `\`Authorization: ${GONE}\` sent`],
  ])('a digest header, whose response is gone from then on: %s', (line, cleaned) => {
    expect(printed(`${line}\nlater ${KEY}, and robin\n`)).toBe(`${cleaned}\nlater ${GONE}, and robin\n`);
  });

  it('a credential with a signature beside it is gone from then on, both of them', () => {
    expect(printed(`authorization: Basic ${KEY}, signature="abcdefgh12"\nlater ${KEY} abcdefgh12\n`)).toBe(`authorization: ${GONE}\nlater ${GONE} ${GONE}\n`);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#2
  it.each([
    [`cookie: prefs={"a":"b","c":"${COOKIE}"}`, `cookie: ${GONE}`],
    [`"cookie: prefs={"a":"b","c":"${COOKIE}"}" sent`, `"cookie: ${GONE}" sent`],
    [`\`cookie: prefs={'id':'${COOKIE}'}\`; next`, `\`cookie: ${GONE}\`; next`],
    [`"cookie: p={"a": "b", "c": "${COOKIE}"}" sent`, `"cookie: ${GONE}" sent`],
    [`"cookie: a="b, c"; sid="${COOKIE}"" -o out`, `"cookie: ${GONE}" -o out`],
    [`"a 'cookie: a="b c"; sid='${COOKIE}'' b"`, `"a 'cookie: ${GONE}' b"`],
    [`cookie: sid='"${COOKIE}"'`, `cookie: ${GONE}`],
  ])('a cookie that holds quotes of its own: %s', (line, cleaned) => {
    expect(printed(`${line}\n`)).toBe(`${cleaned}\n`);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#3
  it('a list of raw headers, side by side and on lines of their own, also in a difference', () => {
    const pairs = [['Host', 'shop.example.com'], ['X-Api-Key', KEY], ['Accept', '*/*'], ['Authorization', `Bearer ${TOKEN}`], ['Cookie', `sid=${COOKIE}`]];
    const clean = pairs.map(([name, value]) => [name, /Host|Accept/.test(name) ? value : GONE]);
    for (const write of [
      (all) => `rawHeaders: [ ${all.flat().map((text) => `'${text}'`).join(', ')} ]\n`,
      (all) => `${JSON.stringify({ rawHeaders: all.flat() }, null, 2)}\n`,
      (all) => `[\n${all.flat().map((text) => `-   "${text}",\n`).join('')}]\n`,
      (all) => `[${all.map(([name, value]) => `(b'${name}', b'${value}')`).join(', ')}]\n`,
      (all) => `${all.flat().join('\n')}\n`,
      (all) => all.map(([name, value]) => `  ${name.toLowerCase()}:\n    ${value}\n`).join(''),
    ]) expect(printed(write(pairs))).toBe(write(clean));
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#4
  it.each([
    ['a container', () => 'web-1  | '], ['a container in colour', () => '\u001b[36mweb-1  |\u001b[0m '], ['a pod', () => '[pod/web-7f9/app] '],
    ['a time', (i) => `2031-01-0${i + 1}T00:00:0${i}.${i}12Z `], ['a name and a time', (i) => `web-1 | 10:00:0${i} INFO `],
  ])('a private key whose every line begins with %s', (_, before) => {
    const body = Array.from({ length: 4 }, (_each, i) => `${'QmFzZTY0'.repeat(7)}made${i}`);
    const all = [['-----BEGIN ', 'PRIVATE KEY-----'].join(''), ...body, 'QmFz', ['-----END ', 'PRIVATE KEY-----'].join(''), 'ready'];
    const out = printed(all.map((line, i) => `${before(i)}${line}\n`).join(''));
    expect(out).not.toMatch(/QmFz/);
    expect(out.split('\n')).toHaveLength(all.length + 1);
    expect(out).toMatch(/PRIVATE KEY-----\n.* ready\n$/);
    // Another program's lines in between stay, and do not end the key.
    for (const between of [
      (i) => `db says checkpoint${i}`, (i) => `${before(i)}GET /health ${i}`, (i) => `${before(i)}db-1 | checkpoint done ${i}`,
      (i) => `${before(i)}ready`, () => 'web-2  | GET /health 200', () => 'web-db | started ok', () => 'done', () => '=====',
    ]) {
      const mixed = printed(all.flatMap((line, i) => [`${before(i)}${line}\n`, `${between(i)}\n`]).join('')).split('\n');
      expect(mixed.join('\n')).not.toMatch(/QmFz/);
      expect(mixed.filter((_line, i) => i % 2 === 1)).toEqual(all.map((_line, i) => between(i)));
    }
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#4
  it('a private key after a name that only its first line has', () => {
    const [key, end] = ['BEGIN', 'END'].map((word) => `-----${word} ${'PRIVATE KEY'}-----`);
    const body = 'QmFzZTY0'.repeat(7);
    expect(printed(`web-1  | KEY="${key}\nweb-1  | ${body}\nweb-1  | QmFz\nweb-1  | ${end}"\nweb-1  | ready\n`))
      .toBe(`web-1  | KEY="${key}\nweb-1  | ${GONE}\nweb-1  | ${GONE}\nweb-1  | ${GONE}${end}"\nweb-1  | ready\n`);
    expect(printed(`KEY=${key}\n${body}\nQmFz${end}\nready\n`)).toBe(`KEY=${key}\n${GONE}\n${GONE}${end}\nready\n`);
    expect(printed(`KEY=${key}\n${body}${end}\nready\n`)).toBe(`KEY=${key}\n${GONE}${end}\nready\n`);
    expect(printed(`web-1 | ${key}\n-----END CERTIFICATE-----\nweb-1 | ${body}\nweb-1 | ${end}\n`))
      .toBe(`web-1 | ${key}\n-----END CERTIFICATE-----\nweb-1 | ${GONE}\nweb-1 | ${GONE}${end}\n`);
    for (const name of ['KEY=', 'web-1  | ', '2031-01-01T00:00:01Z ']) {
      expect(printed(`${name}${key}\n\n${body}\n${body}\n${end}\n`)).toBe(`${name}${key}\n\n${GONE}\n${GONE}\n${GONE}${end}\n`);
    }
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#5
  it('a password in an element with a greater-than sign inside an attribute', () => {
    for (const write of [
      (value) => `- locator resolved to <input pattern="a>b" type="password" value="${value}"/>\n`,
      (value) => `<input type=password onclick='() => go()' title="1 < 2" value="${value}"> and\n`,
      (value) => `<div>\n  <input\n    type="password"\n    pattern=".{8,}>"\n    placeholder="it's > 7"\n    value="${value}"\n  />\n</div>\n`,
    ]) expect(printed(write(TYPED))).toBe(write(GONE));
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#6
  it('ordinary lines like these are printed to the byte', () => {
    const header = `-----BEGIN ${'PRIVATE KEY'}-----`;
    const text = `signed headers: ["authorization", "x-amz-content-sha256", "x-amz-date", "cookie", "host"]
expose: ['X-Api-Key', 'Content-MD5', 'Authorization', './auth-list2.js', 'X-Auth-Token', 'accessToken2']
set \`x-api-key: $KEY\`; or \`Authorization: Bearer <token>\`; then "cookie: name=value".
Authorization
Basic authentication is not supported on port 8443
X-Api-Key
The key of your shop, 20 characters
Cookie
Settings = 3
web-1  | no ${header} found
web-1  | 0123456789abcdef0123456789abcdef listening
db-1   | ready
web-1  | expected ${header}
web-1  | but found 12 lines
<input placeholder="a > b" type="text" value="green 12345678">
['authorization', 'src/auth/login2.js', 'x-api-key', 'com.example.shop.KeyFilter', 'x-api-key', '2026-01-01', 'authorization', '10.0.0.1:8080']
['authorization', './__tests__/auth2.js', 'x-api-key', 'assets/auth-1a2b3c4d.js', 'x-api-key', '2031-01-01T00:00:00+00:00']
"authorization","shop:orders:read:all:items"
Authorization
src/auth/index2.ts
Authorization
2031-01-01T00:00:00Z
Authorization
=============================
Cookie
NODE_ENV=production
cookie: opts={ httpOnly: true, path: '/' }
if (a <input && b > 2) return "x";
`;
    expect(printed(text)).toBe(text);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#6
  it('reads long lines and many lines of near misses in a few seconds', () => {
    const header = `-----BEGIN ${'PRIVATE KEY'}-----`;
    const from = performance.now();
    for (const text of [
      '`x-api-key: $K` '.repeat(10000), '`cookie: p={"a":"***"}` '.repeat(5000), '`cookie: a={" '.repeat(6000), 'cookie: a=*** '.repeat(6000), '"cookie: a="b c'.repeat(10000), 'cookie: p={"a":"'.repeat(10000), '<input a="b> '.repeat(10000),
      '<input a="b>\n'.repeat(5000), 'x-api-key\nfoo bar\n'.repeat(5000), `web-1 | ${header}\nweb-1 | x\n`.repeat(1000), `"authorization", "${'a-b1-'.repeat(3000)}!"`,
    ]) printed(`${text}\n`);
    expect(performance.now() - from).toBeLessThan(30000);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it('a command that goes on over long lines, whose last names a password', () => {
    const more = Array.from({ length: 8 }, (_, i) => `  -H "x-${i}: ${'long '.repeat(200)}" \\\n`).join('');
    expect(printed(`curl https://shop.example.com \\\n${more}  -u robin:${TOKEN}\n`)).toMatch(/-u (?:robin:)?\[removed\]\n$/);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it.each([
    ['saved', { secrets: { A: 'acme-bot', B: 'acme-bot:Xy12zz9' } }, ''],
    ['masked', { secrets: {} }, '::add-mask::acme-bot\n::add-mask::acme-bot:Xy12zz9\n'],
    ['found', { secrets: {} }, 'cookie: a=acme-bot7\ncookie: b=acme-bot7:Xy12zz9\n'],
    ['found on one line', { secrets: {} }, 'cookie: a=acme-bot7; b=acme-bot7:Xy12zz9\n'],
  ])('a value that begins with another goes whole: %s', (_, given, before) => {
    const value = before.includes('cookie') ? 'acme-bot7:Xy12zz9' : 'acme-bot:Xy12zz9';
    expect(printed(`${before}login ${value} ok\n`, given)).toMatch(/\nlogin \[removed\] ok\n$|^login \[removed\] ok\n$/);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#2
  it('a password in an element printed an attribute a line', () => {
    const element = (value, colour = '') => `<div>\n  <input\n${Array.from({ length: 9 }, (_, i) => `    data-a${i}="b"\n`).join('')}    type="password"\n    value=${colour}"${value}"\n  />\n</div>\n`;
    expect(printed(element(TYPED))).toBe(element(GONE));
    // The colour goes with it.
    expect(printed(element(TYPED, '\u001b[32m'))).toBe(element(GONE));
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it('both values in the difference of a cookie go', () => {
    const out = printed(`    {\n-     "value": "Old7cookieValue",\n+     "value": "${COOKIE}",\n      "httpOnly": true,\n    }\n`);
    expect(out).toBe(`    {\n-     "value": "${GONE}",\n+     "value": "${GONE}",\n      "httpOnly": true,\n    }\n`);
  });

  it('a value found once is gone where nothing says what it is, and an ordinary word is not', () => {
    const out = printed(`${REFUSED(TYPED)}later ${TYPED}\n  - cookie: sid=${COOKIE}; theme=darkmode\nagain ${COOKIE}, in darkmode\n`);
    expect(out).toContain(`later ${GONE}\n`);
    expect(out).toContain(`again ${GONE}, in darkmode\n`);
  });

  it.each([
    [`page.fill('#password', 'corr!ect-horse') body {"password":"corr!ect-horse"}`, 'corr!ect-horse'],
    [`getByLabel('Code').fill('482913') {"otp":"482913"}`, '482913'],
    [`"set-cookie: a=${COOKIE}; b=${TOKEN}" "cookie: a=${COOKIE}; b=${TOKEN}"`, TOKEN],
  ])('a value found in two ways on one line is gone from then on: %s', (line, value) => {
    expect(printed(`${line}\nlater ${value} here\n`)).toMatch(/\nlater \[removed\] here\n$/);
  });

  it('the same text gives the same lines however it arrives', () => {
    const text = `a\n${REFUSED(TYPED)}  - cookie: sid=${COOKIE}\r\n\nüñ ${PASSWORD}\nlast`;
    const whole = printed(text);
    expect(whole).toContain(`  - cookie: ${GONE}\r\n\nüñ ${GONE}\nlast`);
    for (const size of [1, 7, 64]) expect(printed(text, { size })).toBe(whole);
  });

  it('a line it cannot clean, or that is too long, is left out whole and says so', () => {
    // The value stands only in a reading of the line, broken by colour codes and escapes.
    const split = `x ${[...PASSWORD].map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).join('')} y`;
    expect(printed(`${split}\nnext\n`)).toBe('[a line removed: it held the value of the secret APP_PASSWORD]\nnext\n');
    const long = printed(`${'a'.repeat(1024 * 1024 + 1)}${PASSWORD}\nnext\n`, { size: 65536 });
    expect(long).toBe('[a line removed: it is too long to search]\nnext\n');
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#4
  it('a failed run with nothing secret is printed to the byte', () => {
    const text = `Running 4 tests using 1 worker
  ✓  1 tests/shop.spec.ts:3:1 › signs in with a password (1.2s)
  ✘  2 tests/shop.spec.ts:9:1 › shows the basket (735ms)
  -  3 tests/shop.spec.ts:14:1 › pays

  1) tests/shop.spec.ts:9:1 › shows the basket ─────

    Error: expect(locator).toHaveValue(expected) failed

    Locator:  getByLabel('Name')
    Expected: "Marian"
    Received: "Robin"

    Call log:
      - waiting for getByLabel('Name')
        6 × locator resolved to <input id="n"/>
          - unexpected value "Robin"

       9 | test('shows the basket', async ({ page }) => {
    > 10 |   await expect(page.getByLabel('Name')).toHaveValue('Marian');
         |                                         ^
        at /w/tests/shop.spec.ts:10:41

  1 failed
    tests/shop.spec.ts:9:1 › shows the basket ─────
  1 skipped
  2 passed (4.2s)
`;
    expect(printed(text)).toBe(text);
  });

  it('lines held for what follows keep their own line ends', () => {
    const text = "  value: 'abc12345',\r\n  size: 3\n}\r\n";
    expect(printed(text)).toBe(text);
  });

  it.each([
    ['a log in JSON', (i) => `{"level":"info","time":${i},"name":"svc","msg":"served","path":"/a/${i}"}`],
    ['a log in JSON between failed calls', (i) => (i % 40 ? `{"level":"info","time":${i},"msg":"${'served '.repeat(35)}"}` : "- waiting for getByLabel('Name')")],
    ['errors that quote', (i) => `src/a${i}.ts(3,4): error TS2304: Cannot find name 'cookie${i % 2}'.`],
    ['many learned values', (i) => (i < 1500 ? `  - cookie: sid=${i}Learned${i}Value` : `plain line ${i} of a "test"`)],
  ])('reads %s, of three thousand lines, in a few seconds', (_, line) => {
    const text = Array.from({ length: 3000 }, (_each, i) => line(i)).join('\n');
    const from = performance.now();
    printed(text);
    expect(performance.now() - from).toBeLessThan(10000);
  });

  it('reads one line of thousands of headers in a few seconds, and leaves it out', () => {
    const many = (piece) => Array.from({ length: 20000 }, (_, i) => piece(i)).join(' ');
    const from = performance.now();
    expect(printed(`${many((i) => `"set-cookie: a${i}=${COOKIE}${i}; Path=/",`)}\nnext\n`)).toBe('[a line removed: it held a cookie]\nnext\n');
    const none = `${many(() => '"x-api-key: $K"')}\n`;
    expect(printed(none)).toBe(none);
    expect(performance.now() - from).toBeLessThan(20000);
  });

  it('reads ten thousand lines in a few seconds', () => {
    const lines = Array.from({ length: 10000 }, (_, i) => (i % 30 ? `    at Object.run (/w/node_modules/x/lib/y${i}.js:12:3)` : "  - waiting for getByLabel('Name')"));
    const from = performance.now();
    expect(printed(`${lines.join('\n')}\n`)).toBe(`${lines.join('\n')}\n`);
    expect(performance.now() - from).toBeLessThan(20000);
  });
});

describe('workflow commands', () => {
  const data = (text) => text.replaceAll('%', '%25').replaceAll('\n', '%0A');

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1, stage-output-is-cleaned-before-it-reaches-the-log#2
  it('an annotation is cleaned as the lines it stands for, and written back', () => {
    const line = (value, secret) => `::error file=a.spec.ts,line=3,title=a%3A b ${secret}::${data(`1) signs in 100%\n\n${REFUSED(value)}`)}\n`;
    expect(printed(line(TYPED, PASSWORD))).toBe(line(GONE, GONE));
    const clean = '::error file=a.spec.ts,title=a%3a b::100% done%0a\n::group::Install\n::endgroup::\n';
    expect(printed(clean)).toBe(clean);
    expect(printed(`##[error]${data(REFUSED(TYPED))}\n`)).toBe(`##[error]${data(REFUSED(GONE))}\n`);
  });

  it.each([
    [`::${PASSWORD}::x`, `::${GONE}::x`],
    [`  ::${PASSWORD} a=b::x`, `  ::${GONE} a=b::x`],
    [`##[${PASSWORD}] x`, `##[${GONE}] x`],
  ])('a value where a command has its name goes: %s', (line, cleaned) => {
    expect(printed(`${line}\n`)).toBe(`${cleaned}\n`);
  });

  it('a value that holds the signs a command is split at goes', () => {
    expect(printed('::notice ab1::cd2::x\n', { secrets: { S: 'ab1::cd2' } })).toBe(`::notice ${GONE}::x\n`);
    expect(printed('::ab12::cd34::x\n', { secrets: { S: 'ab12::cd34' } })).toBe(`::${GONE}::x\n`);
    expect(printed('::ab12 cd34::x\n##[ab12 cd34]x\n', { secrets: { S: 'ab12 cd34' } })).toBe(`::${GONE}::x\n##[${GONE}]x\n`);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#3
  it('a mask passes unchanged and its value is gone from then on, in every form', () => {
    const masks = '::add-mask::one time/Value\n  ::add-mask::first-line%0Asecond-line\n##[add-mask]older-Value\n::add-mask::abc\n';
    expect(printed(`${masks}one time/Value one%20time%2FValue second-line older-Value\nabcdef\n`))
      .toBe(`${masks}${GONE} ${GONE} ${GONE} ${GONE}\nabcdef\n`);
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#3
  it('a mask nobody obeys is cleaned: after stop-commands, inside an annotation, and off GitHub', () => {
    const stop = '::stop-commands::pause-9f3\n';
    expect(printed(`${stop}::add-mask::late-Value\n::pause-9f3::\n::add-mask::last-Value\nlate-Value\n`))
      .toBe(`${stop}::add-mask::${GONE}\n::pause-9f3::\n::add-mask::last-Value\n${GONE}\n`);
    expect(printed('::add-mask::some-Value\nsome-Value\n', { commands: false })).toBe(`::add-mask::${GONE}\n${GONE}\n`);
  });

  it('both outputs of a script share what either learned', () => {
    const filter = createLogFilter({ commands: true });
    const [out, err] = [filter.stream(), filter.stream()];
    out.push('::add-mask::made-Value-1\n');
    expect(err.push('it is made-Value-1\n')).toBe(`it is ${GONE}\n`);
  });
});

const INSTALLED = ['pipeline.mjs', 'stage-secrets.mjs', 'evidence-check.mjs', 'find-secrets.mjs', 'read-archive.mjs', 'known-keys.mjs', 'picture-lists.mjs', 'log-filter.mjs'];

/** A new repository whose stage runs `script`, and the environment of a job that runs it. */
function project(script, { stage = 'unit', settings, env = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'log-filter-'));
  made.push(root);
  spawnSync('git', ['init', '-q', root]);
  mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
  mkdirSync(join(root, 'pipeline'));
  for (const name of INSTALLED) copyFileSync(join(scripts, name), join(root, '.tropis/scripts', name));
  if (settings !== undefined) writeFileSync(join(root, '.tropis/project.json'), settings);
  writeFileSync(join(root, `pipeline/${stage}.sh`), script);
  const clean = { ...process.env };
  for (const name of ['GITHUB_ENV', 'GITHUB_EVENT_PATH', 'GITHUB_OUTPUT', 'TROPIS_PACKAGES_READY', 'TROPIS_FAILED_TESTS']) delete clean[name];
  return {
    root,
    command: [join(root, '.tropis/scripts/pipeline.mjs'), 'run', stage],
    env: {
      ...clean, CI: 'true', GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: join(root, 'summary.md'), TROPIS_SECRETS: JSON.stringify(SECRETS), ...env,
    },
  };
}

function run(script, { args = [], ...given } = {}) {
  const { root, command, env } = project(script, given);
  const said = spawnSync(process.execPath, [...command, ...args], { cwd: root, encoding: 'utf8', env, timeout: 30000 });
  const summary = join(root, 'summary.md');
  return {
    root, status: said.status, out: said.stdout, err: said.stderr, summary: existsSync(summary) ? readFileSync(summary, 'utf8') : '',
  };
}

describe('a stage run through the filter', () => {
  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#4, stage-output-is-cleaned-before-it-reaches-the-log#1
  it('both outputs are cleaned, the script\'s status stays, and the run says what was removed', () => {
    const said = run(`printf '%s\\n' "$APP_PASSWORD" '1 failed, 2 skipped'\necho "  - cookie: sid=${COOKIE}" > /dev/stderr\nprintf 'no line end'\nexit 7\n`);
    expect(said.status).toBe(7);
    expect(said.out).toContain(`${GONE}\n1 failed, 2 skipped\nno line end\nlog: removed from this output: the value of the secret APP_PASSWORD (1 line), a cookie (1 line)\n`);
    expect(said.err).toContain(`  - cookie: ${GONE}\n`);
    expect(said.err).toContain('unit: pipeline/unit.sh exited 7\n');
    expect(`${said.out}${said.err}`).not.toMatch(new RegExp(`${COOKIE}|made-Up`));
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#1
  it('the summary page and the names of failed tests are cleaned', () => {
    const said = run(`echo "- signed in as ${PASSWORD}" >> "$GITHUB_STEP_SUMMARY"\necho "signs in with ${PASSWORD}" >> "$TROPIS_FAILED_TESTS"\nexit 1\n`, {
      stage: 'end-to-end', args: ['--summary', 'summary.md'],
    });
    expect(said.summary).toContain(`- signed in as ${GONE}\n`);
    expect(said.summary).toContain(`- \`signs in with ${GONE}\``);
    expect(said.err).toContain(`end-to-end: failed tests: signs in with ${GONE}`);
    expect(`${said.out}${said.err}${said.summary}`).not.toContain(PASSWORD);
  });

  it('a script that is killed leaves nothing of its summary uncleaned', () => {
    const said = run(`echo "${PASSWORD}" >> "$GITHUB_STEP_SUMMARY"\nkill -9 $PPID\nsleep 5\n`);
    expect(said.status).not.toBe(0);
    expect(said.summary).toBe('');
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#4
  it('a line is printed while the script still runs', async () => {
    const { root, command, env } = project('echo first\nwhile [ ! -f go ]; do sleep 0.05; done\necho second\n');
    const child = spawn(process.execPath, command, { cwd: root, env, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    await new Promise((done) => {
      child.stdout.on('data', (chunk) => {
        out += chunk;
        if (out.includes('first\n')) done();
      });
      child.on('close', done);
    });
    expect(out).toContain('first\n');
    expect(out).not.toContain('second');
    writeFileSync(join(root, 'go'), '');
    const status = await new Promise((done) => { child.on('close', done); });
    expect([status, out.includes('second\n')]).toEqual([0, true]);
  });

  it('a value held back for what follows is printed when nothing does', async () => {
    const { root, command, env } = project("echo \"  value: 'plain'\"\nwhile [ ! -f go ]; do sleep 0.05; done\n");
    const child = spawn(process.execPath, command, { cwd: root, env, stdio: ['ignore', 'pipe', 'ignore'] });
    await new Promise((done) => {
      child.stdout.on('data', (chunk) => { if (String(chunk).includes("value: 'plain'")) done(); });
      child.on('close', () => done());
    });
    expect(child.exitCode).toBeNull();
    writeFileSync(join(root, 'go'), '');
    await new Promise((done) => { child.on('close', done); });
  });

  // covers unit: stage-output-is-cleaned-before-it-reaches-the-log#5
  it('it ends with the script, not with a loop the script left behind, and loses nothing the script printed', () => {
    const said = run('(while true; do echo tick; sleep 0.02; done) &\necho $! > loop.pid\nseq 1 20000\necho the end\nexit 4\n');
    try {
      expect(said.status).toBe(4);
      // The loop can print between two pieces of a line of the script's.
      const own = said.out.replaceAll('tick\n', '').split('\n');
      expect(own.slice(own.indexOf('1'), own.indexOf('the end') + 1)).toEqual([...Array.from({ length: 20000 }, (_, i) => String(i + 1)), 'the end']);
    } finally {
      spawnSync('kill', ['-9', readFileSync(join(said.root, 'loop.pid'), 'utf8').trim()]);
    }
  });

  it.each(['SIGTERM', 'SIGINT'])('a script that cleans up when the job is cancelled finishes and is heard: %s', async (signal) => {
    const { root, command, env } = project(`trap 'echo cleaning $APP_PASSWORD; sleep 0.3; echo cleaned > done.txt; echo cleaned up; exit 3' TERM INT\necho ready\nwhile true; do sleep 0.05; done\n`);
    const child = spawn(process.execPath, command, { cwd: root, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true });
    let out = '';
    child.stdout.on('data', (chunk) => {
      if (!out.includes('ready\n') && `${out}${chunk}`.includes('ready\n')) process.kill(-child.pid, signal);
      out += chunk;
    });
    await new Promise((done) => { child.stdout.on('close', done); });
    expect(existsSync(join(root, 'done.txt'))).toBe(true);
    expect(out).toContain(`cleaning ${GONE}\ncleaned up\n`);
  });

  it('its files are kept in the folder the runner empties, and are gone once it ends', () => {
    const temp = mkdtempSync(join(tmpdir(), 'log-filter-temp-'));
    made.push(temp);
    const said = run('dirname "$GITHUB_STEP_SUMMARY"\n', { env: { RUNNER_TEMP: temp } });
    expect(said.out.split('\n')[0].startsWith(join(temp, 'tropis-log-'))).toBe(true);
    expect(existsSync(said.out.split('\n')[0])).toBe(false);
  });

  it('a helper the script prints through has its last words', () => {
    const said = run('exec > >(sleep 0.1; tee copy.txt)\necho through tee\n');
    expect([said.status, said.out.includes('through tee\n')]).toEqual([0, true]);
  });

  it('settings it cannot use make it remove every secret, and stop nothing', () => {
    const said = run('echo "$APP_USER"\n', { settings: '{"evidence": {"notPasswords": "*_USER"}}', env: { TROPIS_SECRETS: '{"APP_USER": "robin@example.com"}' } });
    expect([said.status, said.out.startsWith(`${GONE}\n`)]).toEqual([0, true]);
    expect(said.err).toContain('log: "notPasswords" under "evidence" in .tropis/project.json must be a list');
  });

  it('outside CI the script keeps the terminal', () => {
    const said = run(`echo "${PASSWORD}"\n`, { env: { CI: '' } });
    expect(said.out).toContain(PASSWORD);
  });

  it('the script does not receive what the filter was given', () => {
    const said = run('env | grep -c "TROPIS_LOG_FILTER\\|TROPIS_SECRETS" || true\n');
    expect(said.out).toBe('0\n');
  });
});
