// Level: unit
/**
 * Tests scripts/find-secrets.mjs on invented text: the forms a known value is found in, what
 * counts as a cookie, a sign-in header, a token or a typed password, and what does not. Not
 * installed. Every secret here is made up, and none that a scanner knows stands whole.
 */
import { createHash } from 'node:crypto';
import { inspect } from 'node:util';
import { createSearch, formsOf, typedValues } from '../scripts/find-secrets.mjs';

const kinds = (text, given = {}) => createSearch(given).inText(text);
const TYPED = 'what a test typed into a field for a password or a code';
const JWT = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiJtYWRlLXVwIn0', 'c2lnbmF0dXJlLW1hZGUtdXA'].join('.');

describe('a value the job knows', () => {
  const VALUE = 'p@ss/wörd "9" & <x>+\'z';
  const search = createSearch({ secrets: { APP_PASSWORD: VALUE } });
  const FOUND = ['the value of the secret APP_PASSWORD'];

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it.each([
    ['plain', VALUE],
    ['URL-encoded', encodeURIComponent(VALUE)],
    ['URL-encoded in lower case', encodeURIComponent(VALUE).replace(/%../g, (c) => c.toLowerCase())],
    ['form-encoded', new URLSearchParams({ a: VALUE }).toString()],
    ['in JSON', JSON.stringify({ a: VALUE })],
    ['in JSON inside JSON', JSON.stringify({ a: JSON.stringify({ b: VALUE }) })],
    ['in JSON with escaped slashes', JSON.stringify({ a: VALUE }).replaceAll('/', '\\/')],
    ['in JSON of ASCII alone', JSON.stringify({ a: VALUE }).replace(/ö/g, '\\u00f6')],
    ['in HTML', '<p>p@ss/wörd &quot;9&quot; &amp; &lt;x&gt;+&#39;z</p>'],
    ['base64 at the start', Buffer.from(`${VALUE} and more`).toString('base64')],
    ['base64 one byte in', Buffer.from(`a${VALUE} and more`).toString('base64')],
    ['base64 two bytes in, as in a Basic header', Buffer.from(`u:${VALUE}`).toString('base64')],
    ['base64url', Buffer.from(VALUE).toString('base64url')],
    ['between colour codes', `\u001b[31m${VALUE}\u001b[39m`],
  ])('is found %s', (_, text) => {
    expect(search.inText(`before ${text} after`)).toContain(FOUND[0]);
    expect(search.inCoverage(`before ${text} after`)).toEqual(FOUND);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('of several lines is found whole and by a line of it, and with the line end its store added', () => {
    const lines = createSearch({ secrets: { KEY_FILE: 'first line of the key file\nsecond line of the key file\nend\n' } });
    expect(lines.inText('x second line of the key file x')).toEqual(['the value of the secret KEY_FILE']);
    expect(lines.inText('the end')).toEqual([]);
    expect(createSearch({ secrets: { A: 'made-up-value\n' } }).inText('(made-up-value)')).toEqual(['the value of the secret A']);
  });

  it('is not found in text that lacks it, nor when a lone surrogate stands in it', () => {
    expect(search.inText('p@ss/w "9"')).toEqual([]);
    expect(formsOf('abc\ud800def')).toContain('abc\ud800def');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#7
  it('is searched for under every name but those marked as no password, and one too short is named', () => {
    const secrets = {
      QA_EMAIL: 'qa.person', SITE_HOST: 'shop.example.com', LOGIN: 'plain-login', PIN: '12345', EMPTY: '', EMAIL_KEY: 'email-key-value',
    };
    const all = Object.values(secrets).join(' ');
    const marked = createSearch({ secrets, notPasswords: ['*_EMAIL', '*_HOST', 'LOGIN'] });
    expect(marked.inText(all)).toEqual(['the value of the secret EMAIL_KEY']);
    expect(marked.tooShort).toEqual(['PIN']);
    expect(createSearch({ secrets }).inText(all)).toHaveLength(4);
  });
});

describe('cookies and sign-in headers', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#4, evidence-is-searched-before-it-is-uploaded#6
  it.each([
    ['a cookie', 'a request Playwright logs', '  - → GET https://shop.example.com/\n    - accept: */*\n    - cookie: sid=Zq8made; theme=dark\n'],
    ['a cookie', 'the same inside JSON', JSON.stringify({ error: '\n    - cookie: sid=Zq8made\n\n' })],
    ['a cookie', 'the same inside JSON inside JSON', JSON.stringify(JSON.stringify({ error: '\n    - cookie: sid=Zq8made\n\n' }))],
    ['a cookie', 'an object', "headers: { cookie: 'sid=Zq8made' }"],
    ['a cookie', 'JSON', '{"Cookie":"sid=Zq8made"}'],
    ['a cookie', 'a response', 'HTTP/1.1 200 OK\r\nSet-Cookie:sid=Zq8made; Path=/\r\n'],
    ['a cookie', 'a list of values', '{"set-cookie":["sid=Zq8made; HttpOnly"]}'],
    ['a cookie', 'a list of pairs', '[["cookie","sid=Zq8made"]]'],
    ['a cookie', 'a header pair', '{"name":"Cookie","value":"sid=Zq8made"}'],
    ['a cookie', 'a header pair turned round', '{"value":"sid=Zq8made","name":"set-cookie"}'],
    ['a cookie', 'a list of cookies', '"cookies":[{"name":"sid","value":"Zq8made"}]'],
    ['a cookie', 'a printed cookie', "{\n  name: 'sid',\n  value: 'Zq8made',\n  path: '/',\n  httpOnly: true\n}"],
    ['a cookie', 'one left of two', 'cookie: sid=[removed]; other=Zq8made'],
    ['a cookie', 'the middle of a line', 'sent cookie: sid=Zq8made to it'],
    ['a sign-in header', 'a request', '> Authorization: Bearer madeUpButReal\n'],
    ['a sign-in header', 'a Basic header', "'authorization': 'Basic bWFkZTp1cA=='"],
    ['a sign-in header', 'no scheme', '{"authorization":"a81f09bc77"}'],
    ['a sign-in header', 'a header pair', '{"name":"Authorization","value":"Bearer made-up-9"}'],
    ['a sign-in header', 'a key header', 'x-api-key: 0a9b8c7d6e5f4a3b\n'],
    ['a sign-in header', 'a call', 'setRequestHeader("Authorization", "Bearer made-up-9")'],
    ['a sign-in header', 'HTML', '{&quot;authorization&quot;:&quot;Bearer made-up-9&quot;}'],
  ])('%s counts in %s', (kind, _, text) => {
    expect(kinds(text)).toContain(kind);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#6, evidence-is-searched-before-it-is-uploaded#9
  it.each([
    ['bare words', 'const names = new Set([`cookie`,`authorization`]); // cookie, authorization'],
    ['names in a list', '["authorization","content-md5","cookie","cookie2","x-api-key","x-date-2"]'],
    ['a page setting its own cookie', "document.cookie = 'theme=dark; path=/'; document.cookie=`${n}=${v}`"],
    ['code that builds a header', 'headers:{Authorization:"Bearer "+e.token2,cookie:n=r}'],
    ['code over lines', 'const h = {\n  authorization: config.accessToken2,\n  Cookie: jar.get(url2),\n};'],
    ['a template', 'Authorization: `Bearer ${token}`, "cookie": `sid=${sid}`'],
    ['a word for a value', 'Authorization: Bearer <token>\nCookie: name=value\nauthorization: "required"'],
    ['what a cleaner replaced', 'cookie: sid=[removed]; b=***\nAuthorization: Bearer [REDACTED]\n"cookies":[{"name":"sid","value":"[removed]"}]'],
    ['a cookie being cleared', 'set-cookie: sid=; Max-Age=0; Path=/'],
    ['a quoted line in code', "body: 'cookie: a=[removed]; b=***',contentType:'text/plain'"],
    ['an empty header', 'cookie:\nauthorization:\n'],
  ])('no hit in %s', (_, text) => {
    expect(kinds(text)).toEqual([]);
  });
});

describe('the rarer forms of a header, a key and an element', () => {
  const KEY = 'Zt93kfPq28LmVb6Yw1nC4e';
  const MARK = (word) => `-----${word} ${'PRIVATE KEY'}-----`;
  const BODY = Array.from({ length: 3 }, (_, i) => `${'QmFzZTY0'.repeat(7)}made${i}`);
  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#1, log-filter-reads-the-rarer-forms-of-a-header#2, log-filter-reads-the-rarer-forms-of-a-header#3
  it.each([
    ['a sign-in header', `sent \`x-api-key: ${KEY}\` to it`],
    ['a sign-in header', `"the call with 'x-api-key: ${KEY}' failed"`],
    ['a sign-in header', `curl -H 'X-Api-Key: ${KEY}'; echo done`],
    ['a sign-in header', `"authorization: Digest username="robin", response="${KEY}""`],
    ['a sign-in header', `rawHeaders: [\n  'Host',\n  'x',\n  'X-Api-Key',\n  '${KEY}'\n]`],
    ['a sign-in header', `Host\nx\nX-Api-Key\n${KEY}\n`],
    ['a cookie', `cookie: prefs={"id":"${KEY}"}`],
    ['a cookie', `Cookie\nsid=${KEY}\n`],
    ['a sign-in header', `[(b'x-api-key', b'${KEY}')]`],
    ['a sign-in header', `['x-api-key', '/${KEY}==']`],
    ['a sign-in header', `'cookie: a=***, x-api-key: ${KEY}'`],
  ])('%s counts in %s', (kind, text) => {
    expect(kinds(text)).toEqual([kind]);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#4
  it('a private key behind a name or a time, also between another program\'s lines, and one the project allows is none', () => {
    const lines = [MARK('BEGIN'), ...BODY, MARK('END')];
    const plain = createSearch().inText(lines.join('\n'));
    expect(plain).toHaveLength(1);
    for (const text of [
      lines.map((line) => `web-1  | ${line}`).join('\n'),
      lines.map((line, i) => `2031-01-01T00:00:0${i}Z ${line}`).join('\n'),
      lines.flatMap((line, i) => [`web-1  | ${line}`, `db-1   | checkpoint ${i}`]).join('\n'),
      lines.flatMap((line, i) => [`10:00:0${i} web-1 | ${line}`, `10:00:0${i} db-1 | ready ${i}`, `10:00:0${i} web-1 | ready`]).join('\n'),
    ]) {
      expect(kinds(text)).toEqual(plain);
      const allowedKeys = [{ kind: 'private key', sha256: createHash('sha256').update(BODY.join('')).digest('hex') }];
      expect(kinds(text, { allowedKeys })).toEqual([]);
    }
    expect(kinds(`web-1  | ${MARK('BEGIN')}\n${'db-1   | checkpoint\n'.repeat(30)}web-1  | ready`)).toEqual([]);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#5
  it('a password in an element with a greater-than sign inside an attribute', () => {
    expect(typedValues('<input pattern="a>b" type="password" value="Zq8made99x">')).toEqual(['Zq8made99x']);
    expect(typedValues('<input\n  type="password"\n  title="it\'s > 1"\n  value="Zq8made99x"\n/>')).toEqual(['Zq8made99x']);
    expect(typedValues('<input pattern="a>b" type="text" value="Zq8made99x">')).toEqual([]);
  });

  // covers unit: log-filter-reads-the-rarer-forms-of-a-header#6
  it.each([
    ['names in a list', '["authorization","x-amz-content-sha256","x-ms-version-2","x-api-key","content-md5","cookie"]'],
    ['names, a path and a word in code', "['authorization', './auth-list2.js', 'x-api-key', 'accessToken2', 'x-auth-token', 'https://shop.example.com/v1']"],
    ['headings', 'Authorization\nBearer tokens are described in chapter 12\nX-Api-Key\nyour-key-1234\nCookie\nSettings = 3\n'],
    ['a cleaned cookie with quotes', 'cookie: prefs={"id":"[removed]"}; sid="***"'],
    ['cleaned forms', '`x-api-key: [removed]`; "a \'authorization: Bearer [removed]\' b"'],
    ['a cleaned digest header', 'authorization: Digest username="robin", response="[removed]"'],
  ])('no hit in %s', (_, text) => {
    expect(kinds(text)).toEqual([]);
  });
});

describe('tokens', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it.each([
    ['a JSON web token', JWT],
    ['a token in an address', 'GET https://shop.example.com/cb#access_token=ab12cd34ef&x=1'],
    ['a sign-in code in an address', '/cb?code=ab12cd34ef56&state=xyz'],
    ['a token', '{"refresh_token":"ab12cd34ef56gh78"}'],
    ['a token', 'sent Bearer ab12cd34ef56gh78 along'],
    ['a password or a code', 'name=qa&password=made-up-9&x=1'],
    ['a password or a code', '{"password":"made-up-9"}'],
    ['a password in an address', `postgres://app:made-up${'@'}db.example.com/x`],
    ['the key of a two-step code', 'otpauth://totp/Shop:qa?secret=ABCDEFGH23456789&issuer=Shop'],
  ])('%s is found', (kind, text) => {
    expect(kinds(text)).toContain(kind);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('of a known kind are found, and one of a single repeated character is not', () => {
    const start = ['gh', 'p_'].join('');
    expect(kinds(`${start}a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8`)).toEqual([expect.stringMatching(/^a known kind of key or token \(.+\)$/)]);
    expect(kinds(`${start}${'x'.repeat(36)}`)).toEqual([]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#6
  it('do not count in labels, code and addresses without one', () => {
    for (const text of [
      '{"password":"Passwort","token":"Token","api_key":"API key"}',
      'class A{constructor({password:e,token:t2}){this.password=Kt(e,t)}}',
      '/items?code=ERR_4041&page=2&token=&session=closed',
      'https://user:password@example.com and https://shop.example.com:8080/a@b',
      '{"password":"[removed]"} password=*** otp=<code>',
    ]) expect([text, kinds(text)]).toEqual([text, []]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#6
  it('are all a coverage report is searched for, beside the values', () => {
    const search = createSearch({ secrets: { A: 'made-up-value' }, typed: ['Tr0ub4dor&3'] });
    expect(search.inCoverage("cookie: 'sid=Zq8made' Authorization: Bearer made-up-9 fill Tr0ub4dor&3 {\"password\":\"made-up-9\"}")).toEqual([]);
    expect(search.inCoverage(`made-up-value ${JWT}`)).toEqual(['the value of the secret A', 'a JSON web token']);
  });
});

describe('what a test typed', () => {
  const LONG = 'Tr0ub4dor&3';
  // covers unit: evidence-is-searched-before-it-is-uploaded#5
  it.each([
    ['a recorded action', `{"method":"fill","params":{"selector":"internal:label=\\"Password\\"i","strict":true,"value":"${LONG}"}}`],
    ['a recorded step', `{"title":"Fill \\"${LONG}\\"","subtitle":"getByLabel('Password', { exact: true })"}`],
    ['a recorded page', `["INPUT",{"__playwright_value_":"${LONG}","type":"password","id":"p"}]`],
    ['a printed step', `Fill "${LONG}" getByLabel('Password')`],
    ['a test\'s own source', `await page.getByRole('dialog').getByLabel('Password').fill('${LONG}');`],
    ['a selector and a value', `await page.fill('#password', '${LONG}');`],
    ['an error about a field that cannot be typed into', `Error: Element is not an <input>\nCall log:\n  - waiting for locator('#d')\n    - locator resolved to <div id="d" aria-label="Password">x</div>\n    - fill("${LONG}")\n  - attempting fill action\n`],
    ['a page report', `- text: Password\n- textbox "Password" [active] [ref=e5]: ${LONG}\n`],
    ['a page report with the text below', `- textbox "Password" [ref=e5]:\n  - /placeholder: yours\n  - text: ${LONG}\n`],
    ['the page itself', `<input value="${LONG}" id=p type=password>`],
  ])('is found in %s', (_, text) => {
    expect(typedValues(text)).toEqual([LONG]);
    expect(kinds(text)).toContain(TYPED);
    const wrapped = JSON.stringify({ message: text });
    expect(typedValues(wrapped)).toEqual([LONG]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#5
  it('counts in a field for a code, by its label, name or autocomplete', () => {
    for (const field of ['Verification code', 'One-time code', 'Code', '6-digit code', 'PIN', 'Enter the code from your authenticator app', 'Security code']) {
      const found = typedValues(`- textbox "${field}" [ref=e1]: "482913"`);
      // "Enter the code from your authenticator app" holds the word on its own.
      expect([field, found]).toEqual([field, ['482913']]);
    }
    expect(typedValues('<input autocomplete="one-time-code" name="x" value="482913">')).toEqual(['482913']);
    expect(typedValues("page.locator('#otp').fill('482913')")).toEqual(['482913']);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#5
  it('does not count in other fields, empty or covered', () => {
    for (const text of [
      '- textbox "Postal code": 1000AB', '- textbox "Country code": BE', '- textbox "Search": Tr0ub4dor',
      '- textbox "Password": ••••••••', '- textbox "Password"\n- text: something else',
      "page.getByLabel('Password').click(); page.getByLabel('Name').fill('Robin')",
      '<input type="checkbox" name="show-password" value="yes1">', 'getByLabel(\'Password\').fill(process.env.PASSWORD)',
    ]) expect([text, typedValues(text)]).toEqual([text, []]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#5
  it('is searched for elsewhere, a run of letters and digits only whole, and an ordinary word not at all', () => {
    const search = createSearch({ typed: [LONG, '482913', 'Password', '1234'] });
    expect(search.inText(`the log says ${LONG}`)).toEqual([TYPED]);
    expect(search.inText(encodeURIComponent(LONG))).toEqual([TYPED]);
    expect(search.inText('code 482913.')).toEqual([TYPED]);
    expect(search.inText('at 14829137 ms, Password, 1234')).toEqual([]);
  });
});

describe('written over several lines, or in a field of another name', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#3, evidence-is-searched-before-it-is-uploaded#4
  it('finds a header however deep JSON or Node.js indents it, in any place of a list', () => {
    const nest = (value, depth) => (depth === 0 ? value : { in: nest(value, depth - 1) });
    for (const depth of [0, 3, 12]) {
      const written = [
        JSON.stringify(nest({ headers: [{ name: 'authorization', value: 'Bearer made-up-9' }] }, depth), null, 2),
        JSON.stringify(nest({ headers: { 'set-cookie': ['seen=[removed]', 'sid=Zq8made; Path=/'] } }, depth), null, 4),
        inspect(nest({ headers: { 'set-cookie': ['sid=Zq8made; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400', `other=1${'x'.repeat(80)}`] } }, depth), { depth: 20 }),
        JSON.stringify(nest({ headers: [{ value: 'sid=Zq8made', name: 'Cookie' }] }, depth), null, '\t'),
      ];
      expect(written.map((text) => kinds(text))).toEqual([['a sign-in header'], ['a cookie'], ['a cookie'], ['a cookie']]);
    }
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('finds a short key in a header of its own, and what a curl command is given', () => {
    expect(kinds('  x-api-key: made9up8key7')).toEqual(['a sign-in header']);
    expect(kinds("curl -s -b 'sid=Zq8made' https://shop.example.com")).toEqual(['a cookie']);
    expect(kinds('curl --user qa:made-Up9 https://shop.example.com')).toEqual(['a sign-in header']);
    expect(kinds('curl -bsid=Zq8made https://shop.example.com')).toEqual(['a cookie']);
    expect(kinds('curl -s \\\n  -uqa:made-Up9 \\\n  https://shop.example.com')).toEqual(['a sign-in header']);
    for (const line of ['curl https://shop.example.com/?a=1&b=2 -u qa:made-Up9', 'curl -sSfu qa:made-Up9 https://shop.example.com']) expect([line, kinds(line)]).toEqual([line, ['a sign-in header']]);
    expect(kinds('curl https://shop.example.com && docker run --user 1000:1000 node')).toEqual([]);
    expect(kinds('curl -b cookies.txt -u "$USER:$PASS" https://shop.example.com')).toEqual([]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#5
  it('knows the short names of a password field, and a label that is about a password from one that takes it', () => {
    for (const field of ['#user_pass', '#pass', '[name="login-pw"]', '#userPass', '#loginPw', '[name="user[pass]"]', '#pass input', '#guest-pass', '#userPW', '#testPass', '#passField', '#pinCode', '#password-label >> input[type=password]']) {
      expect([field, typedValues(`Fill "Zq8made99x" locator('${field}')`)]).toEqual([field, ['Zq8made99x']]);
    }
    for (const field of ['Password hint', 'Pin name', 'Access token name', 'Secret Santa name', 'Backup phone number', 'Bypass', 'Compass', 'Pass mark', '#boarding-pass', '#boardingPass', '#allTestsPass']) {
      expect([field, typedValues(`- textbox "${field}": Zq8made99x`)]).toEqual([field, []]);
    }
    // A failed check of the field's value prints it, in its own words and in the log of its call.
    for (const text of [
      "Error: expect(locator).toHaveValue(expected) failed\n\nLocator:  getByLabel('Password')\nExpected: \"\"\nReceived: \"Zq8made99x\"\nTimeout:  5000ms\n",
      "  - Expect \"toHaveValue\" with timeout 500ms\n  - waiting for locator('#p')\n    9 × locator resolved to <input id=\"p\" type=\"password\"/>\n      - unexpected value \"Zq8made99x\"\n",
      "Error: the field is right\n\nexpect(locator).toHaveValue(expected) failed\n\nLocator:  locator('#p')\nExpected: \"\"\nReceived: \"Zq8made99x\"\nTimeout:  300ms\n\nCall log:\n  - the field is right locator('#p') with timeout 300ms\n  - waiting for locator('#p')\n    3 × locator resolved to <input id=\"p\" type=\"password\"/>\n      - unexpected value \"Zq8made99x\"\n",
    ]) expect([text, typedValues(text)]).toEqual([text, ['Zq8made99x']]);
    expect(typedValues("Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByText('Wrong password')\nExpected: \"Try again\"\nReceived: \"Wrong password\"\n")).toEqual([]);
    for (const [field, value] of [["getByTestId('password-error')", 'Must hold 12 characters'], ["getByRole('heading', { name: 'Reset password' })", 'Reset password for shop']]) {
      expect(typedValues(`Error: expect(locator).toHaveText(expected) failed\n\nLocator: ${field}\nExpected: "Other"\nReceived: "${value}"\n\nCall log:\n  - Expect "toHaveText" ${field} with timeout 500ms\n  - waiting for ${field}\n    - locator resolved to <p data-testid="password-error">x</p>\n    - unexpected value "${value}"\n`)).toEqual([]);
    }
    // What describes a password field does not make it another field.
    for (const text of [
      '<input name="otp" aria-describedby="code-hint" value="Zq8made99x">', '- textbox "Password. Password hint 8 or more": Zq8made99x',
      'Fill "Zq8made99x" locator(\'#password-label\').getByRole(\'textbox\', { name: \'Password\' })',
      'waiting for locator(\'#f\')\n  - locator resolved to <input disabled id="login-password" aria-describedby="password-hint"/>\n  - fill("Zq8made99x")\n',
    ]) expect([text, typedValues(text)]).toEqual([text, ['Zq8made99x']]);
    expect(typedValues('Fill "a"b9c" getByLabel(\'Password\')')).toEqual(['a"b9c']);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#5, evidence-is-searched-before-it-is-uploaded#6
  it('does not stop a password that says it is made up to be refused, or words in a field called just a code', () => {
    expect(kinds('- textbox "Code": Winter sale')).toEqual([]);
    for (const value of ['wrong', 'Wrong password', 'not my password', 'wrong-password-123!', 'invalid', '000000']) expect(kinds(`Fill "${value}" getByLabel('Password')`)).toEqual([]);
    for (const value of ['4821', 'correct horse battery staple', 'hgkdmwqazzbtq', 'sunshine', 'wrong-Zq8made', 'password123']) expect([value, kinds(`Fill "${value}" getByLabel('Password')`)]).toEqual([value, [TYPED]]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('takes from a key file or a JSON secret what is secret in it, and not what every one holds', () => {
    const line = 'MADEupMADEupMADEupMADEup12345';
    const pem = `-----BEGIN PRIVATE KEY-----\n${line}\n-----END PRIVATE KEY-----`;
    const account = JSON.stringify({ type: 'service_account_of_the_shop', auth_uri: 'https://accounts.example.com/auth', private_key: pem, password: 'made-Up9' }, null, 2);
    const search = createSearch({ secrets: { SIGNING_KEY: pem, ACCOUNT: account } });
    expect(search.inCoverage("pem.includes('-----BEGIN PRIVATE KEY-----')")).toEqual([]);
    expect(search.inCoverage('"type": "service_account_of_the_shop",\n"auth_uri": "https://accounts.example.com/auth",')).toEqual([]);
    expect(search.inCoverage(`x ${line} x`)).toEqual(['the value of the secret SIGNING_KEY', 'the value of the secret ACCOUNT']);
    expect(search.inCoverage('only made-Up9 of it')).toEqual(['the value of the secret ACCOUNT']);
    expect(createSearch({ secrets: { qa_email: 'qa@example.com' }, notPasswords: ['*_EMAIL'] }).inCoverage('qa@example.com')).toEqual([]);
    const nested = createSearch({ secrets: { QA: JSON.stringify([{ passwords: { qa: 'made-Up8' }, token_type: 'Bearer', key_type: 'made-up-kind', dsn: 'db-made-up-7' }]) } });
    for (const value of ['made-Up8', 'db-made-up-7']) expect(nested.inCoverage(value)).toEqual(['the value of the secret QA']);
    expect(nested.inCoverage('Bearer made-up-kind')).toEqual([]);
    const inJson = (secret, text) => createSearch({ secrets: { QA: JSON.stringify(secret) } }).inCoverage(text).length === 1;
    for (const [secret, value] of [
      [{ smtp: { pass: 'madeupmadeupmade' } }, 'madeupmadeupmade'], [{ pin: 482913 }, '482913'],
      [{ passwords: { user: 'made-Up7', android: 'made-Up8' } }, 'made-Up7'], [{ passwords: { android: 'made-Up8' } }, 'made-Up8'],
      [{ credentials: [{ email: 'qa@example.com', password: 'made-Up9' }] }, 'made-Up9'],
      [{ password_login: 'made-Up6' }, 'made-Up6'], [{ login_pin: '482913' }, '482913'], [{ expiring_token: 'made-Up5' }, 'made-Up5'],
    ]) expect([value, inJson(secret, value)]).toEqual([value, true]);
    // What stands beside a password, and is none.
    for (const [secret, text] of [
      [{ connection: { host: '127.0.0.1', port: 543210 } }, 'http://127.0.0.1:543210'], [{ credentials: [{ email: 'qa@example.com', userName: 'qa-user-1' }] }, 'qa-user-1 qa@example.com'],
      [{ authDomain: 'shop.example.com', auth_method: 'client_credentials' }, 'shop.example.com client_credentials'], [{ token: { scope: 'read:user' } }, 'read:user'], [{ auth_host: 'login.example.com', token_expiry_ms: 3600000 }, 'login.example.com 3600000'],
      [{ secrets: { BASE_URL: 'https://shop.example.com' } }, 'https://shop.example.com'],
    ]) expect([text, inJson(secret, text)]).toEqual([text, false]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('finds a value in base64 broken into lines', () => {
    // 107 bytes before it: the value goes over the end of the second line.
    const encoded = Buffer.from(`${'x'.repeat(107)}made-up-value${' and after'.repeat(9)}`).toString('base64');
    for (const end of ['\n', '\r\n', '\n    ']) {
      const wrapped = encoded.replace(/.{76}/g, `$&${end}`);
      for (const text of [wrapped, JSON.stringify({ body: wrapped })]) expect(kinds(text, { secrets: { A: 'made-up-value' } })).toEqual(['the value of the secret A']);
    }
  });
});

// covers unit: a-saved-secret-in-a-pull-request-holds-the-merge#1, a-saved-secret-in-a-pull-request-holds-the-merge#9
it('searches for the given values only, and names the secrets it does not search for', () => {
  const search = createSearch({ secrets: { A: 'made-up-value', SITE_URL: 'https://example.com', PIN: 'abc', NONE: '' }, notPasswords: ['*_url'] });
  expect([search.searched, search.unsearched, search.tooShort]).toEqual([1, ['SITE_URL'], ['PIN']]);
  expect(search.inValues(`Authorization: Bearer made-up-9 ${JWT} https://example.com`)).toEqual([]);
  expect(search.inValues(encodeURIComponent('p=made-up-value'))).toEqual(['the value of the secret A']);
});

it('answers with kinds, never with a value', () => {
  const text = `cookie: sid=Zq8made\nAuthorization: Bearer made-up-9\n${JWT} Fill "Tr0ub4dor&3" getByLabel('Password') made-up-value`;
  const said = kinds(text, { secrets: { A: 'made-up-value' } }).join('\n');
  expect(said.split('\n').length).toBeGreaterThan(4);
  for (const value of ['Zq8made', 'made-up-9', JWT, 'Tr0ub4dor', 'made-up-value']) expect(said).not.toContain(value);
});

it('reads a long text of near misses in a few seconds', () => {
  // Sized so that a slow, busy runner needs a few seconds, and a quadratic pattern far more than the bound.
  const near = '{"cookies":{"value":"a","name":cookie: getByLabel(waiting for textbox "a" <input Fill "a" authorization:"';
  const started = Date.now();
  kinds(near.repeat(5000));
  kinds(`${'a'.repeat(3e5)}\n${'\\'.repeat(5e4)}${'"cookie":"'.repeat(5e3)}`);
  kinds('\n'.repeat(3e5));
  kinds(' \n\t'.repeat(1e5));
  kinds(`"cookie":${' '.repeat(3e5)}`);
  expect(Date.now() - started).toBeLessThan(20000);
});
