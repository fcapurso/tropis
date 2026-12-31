// Level: unit
/**
 * Tests what `pipeline.mjs run <stage>` does with the files a stage left, through
 * scripts/evidence-check.mjs and scripts/read-archive.mjs: each case is a throwaway git
 * repository whose stage script leaves a prepared folder. Not installed. Every secret here is
 * made up. The recordings are built here in the shape Playwright 1.63 writes them.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, gzipSync } from 'node:zlib';
import YAML from 'yaml';
import { Unreadable, openArchive } from '../scripts/read-archive.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const scripts = resolve(here, '../scripts');
const made = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const PASSWORD = 'made-Up&Pass9';
const COOKIE = 'Zq8madeUpSession';
const SECRETS = { APP_PASSWORD: PASSWORD };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]);

/** A zip of `files`; `method` 0 stores, `flags` go on every entry, `gap` follows the first one. */
function zip(files, { method = 8, flags = 0, gap = Buffer.alloc(0), descriptor = false } = {}) {
  const parts = [];
  const list = [];
  let at = 0;
  Object.entries(files).forEach(([name, content], i) => {
    const data = Buffer.from(content);
    const packed = method === 8 ? deflateRawSync(data) : data;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(flags | (descriptor ? 8 : 0), 6);
    head.writeUInt16LE(method, 8);
    if (!descriptor) {
      head.writeUInt32LE(packed.length, 18);
      head.writeUInt32LE(data.length, 22);
    }
    head.writeUInt16LE(Buffer.byteLength(name), 26);
    const after = Buffer.alloc(descriptor ? 16 : 0);
    if (descriptor) {
      after.writeUInt32LE(0x08074b50, 0);
      after.writeUInt32LE(packed.length, 8);
      after.writeUInt32LE(data.length, 12);
    }
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(flags | (descriptor ? 8 : 0), 8);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(Buffer.byteLength(name), 28);
    entry.writeUInt32LE(at, 42);
    list.push(entry, Buffer.from(name));
    const whole = Buffer.concat([head, Buffer.from(name), packed, after, i === 0 ? gap : Buffer.alloc(0)]);
    parts.push(whole);
    at += whole.length;
  });
  const listed = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(list.length / 2, 8);
  end.writeUInt16LE(list.length / 2, 10);
  end.writeUInt32LE(listed.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, listed, end]);
}

function tar(files) {
  const blocks = Object.entries(files).flatMap(([name, content]) => {
    const data = Buffer.from(content);
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write('0000644\0', 100);
    header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write('        ', 148);
    header.write('0', 156);
    header.write('ustar\0', 257);
    header.write(`${header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148);
    return [header, data, Buffer.alloc((512 - (data.length % 512)) % 512)];
  });
  return Buffer.concat([...blocks, Buffer.alloc(1024)]);
}

const lines = (...items) => `${items.map((item) => JSON.stringify(item)).join('\n')}\n`;
/** A Playwright trace: a filled field, and the page's requests. */
const trace = ({ field = 'Name', value = 'Robin', cookie } = {}) => zip({
  '0-trace.trace': lines(
    { version: 8, type: 'context-options', browserName: 'chromium' },
    { type: 'before', callId: 'call@13', class: 'Frame', method: 'fill', params: { selector: `internal:label="${field}"i`, strict: true, value } },
    { type: 'log', callId: 'call@13', message: `  fill("${value}")` },
  ),
  '0-trace.network': lines({
    type: 'resource-snapshot',
    snapshot: {
      request: {
        method: 'GET', url: 'https://shop.example.com/', headers: [{ name: 'Accept', value: '*/*' }, ...(cookie ? [{ name: 'Cookie', value: `sid=${cookie}` }] : [])],
      },
    },
  }),
  'resources/page.html': '<p>hello</p>',
});
const HAR = JSON.stringify({ log: { version: '1.2', creator: { name: 'x' }, entries: [] } });
const SIGN_IN = JSON.stringify({ cookies: [{ name: 'sid', value: COOKIE, domain: 'shop.example.com', path: '/' }], origins: [] });
/** Playwright's HTML report: one page with its data packed inside. */
const report = (step = 'Navigate') => {
  const packed = zip({ 'report.json': JSON.stringify({ files: [{ tests: [{ steps: [{ title: step, subtitle: "getByLabel('Password')" }] }] }] }) }, { descriptor: true });
  return `<!DOCTYPE html><script>const own=["cookie","authorization"];x({password:e})</script><template id="playwrightReportBase64">data:application/zip;base64,${packed.toString('base64')}</template>`;
};
const TIMED_OUT = `TimeoutError: apiRequestContext.get: Timeout 500ms exceeded.\nCall log:\n  - → GET https://shop.example.com/slow\n    - accept: */*\n    - cookie: sid=${COOKIE}\n`;
const REFUSED = `Error: locator.fill: Error: Element is not an <input>\nCall log:\n  - waiting for locator('#d')\n    - fill("${PASSWORD}")\n  - attempting fill action\n`;

/**
 * Runs one stage in a new repository whose script copies `files` in, by path from the root.
 * `edit` changes the installed evidence-check.mjs, to stop the check or make it crash.
 */
function run(stage, files, {
  secrets = SECRETS, settings, env = {}, exit = 0, args = [], script = '', edit, links = {},
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'evidence-check-'));
  made.push(root);
  const put = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  spawnSync('git', ['init', '-q', root]);
  for (const name of ['pipeline.mjs', 'stage-secrets.mjs', 'evidence-check.mjs', 'find-secrets.mjs', 'read-archive.mjs', 'known-keys.mjs', 'picture-lists.mjs', 'log-filter.mjs']) {
    mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
    copyFileSync(join(scripts, name), join(root, '.tropis/scripts', name));
  }
  if (edit) {
    const at = join(root, '.tropis/scripts/evidence-check.mjs');
    const text = readFileSync(at, 'utf8');
    const changed = edit(text);
    if (changed === text) throw new Error('the edit changed nothing');
    writeFileSync(at, changed);
  }
  if (settings !== undefined) put('.tropis/project.json', typeof settings === 'string' ? settings : JSON.stringify(settings));
  for (const [path, content] of Object.entries(files)) put(`made/${path}`, content);
  mkdirSync(join(root, 'made'), { recursive: true });
  for (const [path, target] of Object.entries(links)) {
    mkdirSync(dirname(join(root, 'made', path)), { recursive: true });
    symlinkSync(target, join(root, 'made', path));
  }
  put(`pipeline/${stage}.sh`, `cp -RP made/. .\n${script}\nexit ${exit}\n`);
  const clean = { ...process.env };
  for (const name of ['GITHUB_ACTIONS', 'GITHUB_ENV', 'GITHUB_EVENT_PATH', 'TROPIS_PACKAGES_READY']) delete clean[name];
  const said = spawnSync(process.execPath, [join(root, '.tropis/scripts/pipeline.mjs'), 'run', stage, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...clean, CI: 'true', GITHUB_OUTPUT: join(root, 'output.txt'), GITHUB_STEP_SUMMARY: join(root, 'summary.md'), TROPIS_SECRETS: JSON.stringify(secrets), ...env,
    },
  });
  const read = (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '');
  const under = (path) => (existsSync(join(root, path))
    ? readdirSync(join(root, path), { recursive: true }).map(String).filter((name) => statSync(join(root, path, name)).isFile()).sort() : null);
  return {
    root,
    status: said.status,
    out: said.stdout,
    err: said.stderr,
    summary: read('summary.md'),
    checked: /^evidence=checked$/m.test(read('output.txt')),
    left: (folder = `${stage}-evidence`) => under(folder),
    hidden: () => readdirSync(root, { recursive: true }).map(String).filter((name) => name.startsWith('.tropis-')),
  };
}

const said = ({ out, err, summary }) => `${out}${err}${summary}`;
/** Nothing is uploaded, the stage fails, and no message holds a value. */
function stopped(result, file, kind, folder = 'end-to-end-evidence') {
  expect(result.err).toContain(`evidence: ${folder}/${file} holds `);
  expect(result.err.split('\n').find((line) => line.startsWith(`evidence: ${folder}/${file} holds `))).toContain(kind);
  expect(result.summary).toContain(`${folder}/${file} holds `);
  expect([result.status === 0, result.checked, result.left(folder), result.hidden()]).toEqual([false, false, null, []]);
  for (const value of [PASSWORD, COOKIE, encodeURIComponent(PASSWORD)]) expect(said(result)).not.toContain(value);
}
const TYPED = 'what a test typed into a field for a password or a code';
const E2E = (files) => Object.fromEntries(Object.entries(files).map(([name, content]) => [`end-to-end-evidence/${name}`, content]));
const ALLOWED = { evidence: { recordings: true } };

describe('the four planted secrets', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#13, evidence-is-searched-before-it-is-uploaded#3
  it('a password in a trace: left out by default, and stopped where traces are allowed', () => {
    const files = E2E({ 'trace.zip': trace({ field: 'Password', value: PASSWORD }), 'log.txt': 'ran\n' });
    const byDefault = run('end-to-end', files);
    expect([byDefault.status, byDefault.checked, byDefault.left()]).toEqual([0, true, ['log.txt']]);
    expect(byDefault.out).toContain('  end-to-end-evidence/trace.zip: a trace\n');
    expect(said(byDefault)).not.toContain(PASSWORD);
    stopped(run('end-to-end', files, { settings: ALLOWED }), 'trace.zip', 'the value of the secret APP_PASSWORD');
    stopped(run('end-to-end', files, { settings: ALLOWED, secrets: {} }), 'trace.zip', TYPED);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#13
  it('a cookie in a trace started after sign-in', () => {
    const files = E2E({ 'trace.zip': trace({ cookie: COOKIE }) });
    expect(run('end-to-end', files).left()).toBe(null);
    stopped(run('end-to-end', files, { settings: ALLOWED }), 'trace.zip', 'a cookie');
    expect(run('end-to-end', E2E({ 'trace.zip': trace({ cookie: '[removed]' }) }), { settings: ALLOWED }).left()).toEqual(['trace.zip']);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#13
  it('a password quoted in an error about a field that cannot be typed into', () => {
    stopped(run('end-to-end', E2E({ 'errors/one.md': REFUSED }), { exit: 1 }), 'errors/one.md', 'the value of the secret APP_PASSWORD');
    stopped(run('end-to-end', E2E({ 'junit.xml': `<failure>${REFUSED.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')}</failure>` })), 'junit.xml', 'APP_PASSWORD');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#13
  it('a cookie printed by a timed-out call through a signed-in browser', () => {
    stopped(run('end-to-end', E2E({ 'error-context.md': TIMED_OUT }), { secrets: {} }), 'error-context.md', 'a cookie');
    stopped(run('end-to-end', E2E({ 'results.json': JSON.stringify({ error: { message: TIMED_OUT } }) }), { secrets: {} }), 'results.json', 'a cookie');
  });
});

describe('which stages and folders', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#2
  it('searches coverage of every stage, and the evidence of integration, end-to-end and the one-test run', () => {
    for (const stage of ['sanity', 'unit', 'integration', 'end-to-end']) {
      const folder = `coverage/${stage}`;
      stopped(run(stage, { [`${folder}/lcov.info`]: `SF:${PASSWORD}\n` }), 'lcov.info', 'APP_PASSWORD', folder);
      const clean = run(stage, { [`${folder}/lcov.info`]: 'SF:/a.js\nend_of_record\n', [`${folder}/index.html`]: "<pre>cookie: 'sid=abc'</pre>" });
      expect([stage, clean.status, clean.checked, clean.left(folder)]).toEqual([stage, 0, true, ['index.html', 'lcov.info']]);
    }
    stopped(run('integration', { 'integration-evidence/response.txt': TIMED_OUT }, { exit: 3 }), 'response.txt', 'a cookie', 'integration-evidence');
    const one = run('end-to-end', { ...E2E({ 'a.txt': TIMED_OUT }), 'e2e/one.spec.js': '' }, { args: ['--file', 'pipeline/end-to-end.sh'] });
    stopped(one, 'a.txt', 'a cookie');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#2, evidence-is-searched-before-it-is-uploaded#9
  it('a secret in one folder of a stage keeps the other from being uploaded too', () => {
    const result = run('end-to-end', { ...E2E({ 'a.txt': 'fine' }), 'coverage/end-to-end/lcov.info': PASSWORD });
    stopped(result, 'lcov.info', 'APP_PASSWORD', 'coverage/end-to-end');
    expect(result.left()).toBe(null);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#10
  it('says checked when a stage left nothing, and when it failed with clean files, keeping its status', () => {
    const empty = run('unit', {});
    expect([empty.status, empty.checked, said(empty)]).toEqual([0, true, '']);
    const failed = run('end-to-end', E2E({ 'log.txt': 'a test failed\n' }), { exit: 7 });
    expect([failed.status, failed.checked, failed.left()]).toEqual([7, true, ['log.txt']]);
    const both = run('end-to-end', E2E({ 'log.txt': PASSWORD }), { exit: 7 });
    expect([both.status, both.checked]).toEqual([7, false]);
  });
});

describe('recordings', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#3
  it('of each kind are left out and named, whatever they are called and however they are packed, and the stage passes', () => {
    const files = {
      'a/trace.zip': trace(),
      'renamed.bin': trace(),
      'packed.zip': zip({ 'inner/attachment': trace() }),
      'plain.txt': lines({ version: 8, type: 'context-options' }),
      'requests.json': HAR,
      'requests.har.gz': gzipSync(HAR),
      'state.json': SIGN_IN,
      'cookies.txt': '# Netscape HTTP Cookie File\nshop.example.com\tTRUE\t/\tFALSE\t0\tsid\tabc\n',
      'attached.json': JSON.stringify({ attachments: [{ name: 'trace', body: trace().toString('base64') }] }),
      'log.txt': 'ran\n',
    };
    const result = run('end-to-end', E2E(files));
    expect([result.status, result.checked, result.left()]).toEqual([0, true, ['log.txt']]);
    for (const [name, kind] of [['a/trace.zip', 'a trace'], ['renamed.bin', 'a trace'], ['packed.zip', 'a trace'], ['plain.txt', 'a trace'],
      ['requests.json', 'a network recording'], ['requests.har.gz', 'a network recording'], ['state.json', 'saved sign-ins'],
      ['cookies.txt', 'saved sign-ins'], ['attached.json', 'a trace']]) {
      expect(result.out).toContain(`  end-to-end-evidence/${name}: ${kind}\n`);
      expect(result.summary).toContain(`end-to-end-evidence/${name}: ${kind}`);
    }
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#3, evidence-is-searched-before-it-is-uploaded#4
  it('take the HTML report that shows them along, and leave its pictures', () => {
    const files = E2E({
      'html/index.html': report(), 'html/data/one.zip': trace(), 'html/data/two.png': PNG, 'html/trace/viewer.js': 'x', 'html/trace/a/b.js': 'y', 'other/index.html': '<p>x</p>',
    });
    const result = run('end-to-end', files);
    expect([result.status, result.left()]).toEqual([0, ['html/data/two.png', 'other/index.html']]);
    expect(result.out).toContain('  end-to-end-evidence/html/index.html: an HTML report with a recording inside\n');
    expect(result.out).toContain('  end-to-end-evidence/html/trace/: an HTML report with a recording inside\n');
    expect(run('end-to-end', files, { settings: ALLOWED }).left()).toHaveLength(6);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#3
  it('do not spare another file that holds a secret, and allowed ones are searched inside', () => {
    stopped(run('end-to-end', E2E({ 'trace.zip': trace(), 'log.txt': PASSWORD })), 'log.txt', 'APP_PASSWORD');
    stopped(run('end-to-end', E2E({ 'state.json': SIGN_IN }), { settings: ALLOWED }), 'state.json', 'a cookie');
  });
});

describe('what is read', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#4, evidence-is-searched-before-it-is-uploaded#1
  it('includes archives of every kind to any depth, packed reports, inline files, other encodings and links', () => {
    const packings = {
      'a.zip': zip({ 'b/c.txt': PASSWORD }),
      'stored.zip': zip({ 'c.txt': PASSWORD }, { method: 0 }),
      'streamed.zip': zip({ 'c.txt': PASSWORD }, { descriptor: true }),
      'deep.zip': zip({ 'x.tgz': gzipSync(tar({ 'y.zip': zip({ 'z.txt': PASSWORD }) })) }),
      'a.tar': tar({ 'c.txt': PASSWORD }),
      'log.gz': gzipSync(PASSWORD),
      'named.zip': zip({ [`${PASSWORD}.txt`]: 'x' }),
      'index.html': report(`Fill "${PASSWORD}"`),
      'inline.html': `<img src="data:text/plain;base64,${Buffer.from(`an attachment that says ${TIMED_OUT}`).toString('base64')}">`,
      'utf16.log': Buffer.from(`\ufeff${PASSWORD}`, 'utf16le'),
      'latin1.log': Buffer.concat([Buffer.from([0xe9, 0x0a]), Buffer.from(PASSWORD)]),
      'picture.png': Buffer.concat([PNG, Buffer.from(PASSWORD)]),
      'attached.json': JSON.stringify({ body: Buffer.from(`<p>${zip({ 'a.txt': `it says ${PASSWORD}` }).toString('base64')}</p>`).toString('base64') }),
      'attached-tar.json': JSON.stringify({ body: tar({ 'a.txt': PASSWORD }).toString('base64') }),
    };
    for (const [name, content] of Object.entries(packings)) {
      stopped(run('end-to-end', E2E({ [name]: content })), name, name === 'inline.html' ? 'a cookie' : 'the value of the secret APP_PASSWORD');
    }
    const linked = run('end-to-end', { 'real/log.txt': PASSWORD }, { links: { 'end-to-end-evidence': 'real' } });
    stopped(linked, 'log.txt', 'APP_PASSWORD');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('includes base64 with a word on the next line, and does not judge a line of it alone', () => {
    const request = (value, pad = '') => Buffer.from(`${pad}GET /account HTTP/1.1, from the test of the account page, Cookie: sid=${value}; and more after it`).toString('base64');
    for (const pad of ['', '.', '..']) {
      const line = request(COOKIE, pad).replace(/=+$/, '');
      const texts = { 'a.txt': `${line}\nDone with it`, 'b.json': JSON.stringify({ log: `${line}\nDone with it` }), 'c.log': `\u001b[32m${line}\u001b[0m\nDone with it` };
      for (const [name, content] of Object.entries(texts)) stopped(run('end-to-end', E2E({ [name]: content })), name, 'a cookie');
    }
    const cleaned = Array.from({ length: 60 }, (_, i) => [`${i}.eml`, request('[removed]', '.'.repeat(i)).replace(/.{76}/g, '$&\r\n')]);
    expect(run('end-to-end', E2E(Object.fromEntries(cleaned))).left()).toHaveLength(60);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('includes base64 right after a padded run, or on the lines after a picture, an archive or a text', () => {
    const packed = (data) => Buffer.from(data).toString('base64');
    const wrapped = (data) => packed(data).replace(/.{76}(?=.)/g, '$&\n');
    const request = `GET /account HTTP/1.1 from the test, Cookie: sid=${COOKIE}; and more`;
    const secret = packed(request);
    const picture = (size) => Buffer.concat([PNG.subarray(0, 8), Buffer.alloc(size, 0xfb)]);
    const files = {
      'name.txt': `session_token_for_the_account_page_of_shop=${secret}`,
      'padded.txt': packed('a text of one line whose base64 ends with padding..') + packed('one more text whose base64 ends with its padding') + secret,
      'padded-once.txt': `${packed('a text of one line, whose base64 ends with one =')}${packed('a'.repeat(47))}${secret}`,
      'picture.txt': `${packed(picture(58))}\n${secret}`,
      'wrapped.txt': `${wrapped(picture(277))}\n${secret}`,
      'wrapped-both.eml': `${wrapped(picture(277))}\n  ${wrapped(`${'.'.repeat(30)}${request}`).replace(/\n/g, '\n  ')}`,
      'archive.txt': `${packed(gzipSync('some text, long enough to fill a line of base64 and more')).replace(/=+$/, '')}\n${secret}`,
      'text.txt': `${packed('a text of one line whose base64 ends with its own padding')}\n${secret}`,
      'picture-then-tar.txt': `${packed(picture(58))}\n${packed(tar({ 'a.txt': request }))}`,
      'texts.txt': [packed('a'.repeat(60)), packed('b'.repeat(46)).replace(/=+$/, ''), secret].join('\n'),
    };
    for (const [name, content] of Object.entries(files)) stopped(run('end-to-end', E2E({ [name]: content })), name, 'a cookie');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4
  it('keeps an HTML report without a recording, byte for byte', () => {
    const files = { 'index.html': report(), 'data/one.png': PNG, 'data/two.md': '# Error\n' };
    const result = run('end-to-end', E2E(files));
    expect([result.status, result.left()]).toEqual([0, Object.keys(files).sort()]);
    for (const [name, content] of Object.entries(files)) {
      expect(readFileSync(join(result.root, 'end-to-end-evidence', name)).equals(Buffer.from(content))).toBe(true);
    }
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#1
  it('leaves out and names what it cannot read whole, and the stage passes', () => {
    const files = {
      'program.bin': Buffer.from([1, 2, 0, 3]),
      'locked.zip': zip({ 'a.txt': 'x' }, { flags: 1 }),
      'odd.zip': zip({ 'a.txt': 'x' }, { method: 0, gap: Buffer.from('between') }),
      'late.zip': Buffer.concat([zip({ 'a.txt': 'x' }), Buffer.from('after')]),
      'cut.zip': zip({ 'a.txt': 'x'.repeat(99) }).subarray(0, 60),
      'inner.zip': zip({ 'a.txt': 'x', 'font.woff2': Buffer.from([0x77, 0x4f, 0x46, 0x32, 0, 1]) }),
      'other.json': JSON.stringify({ body: Buffer.from(`7z\xbc\xaf\x27\x1c${'x'.repeat(60)}`, 'latin1').toString('base64') }),
      'tail.gz': Buffer.concat([gzipSync('x'), Buffer.from('after')]),
      'log.txt': 'ran\n',
    };
    const result = run('end-to-end', E2E(files), { links: { 'end-to-end-evidence/gone.txt': 'nowhere', 'end-to-end-evidence/itself.txt': 'itself.txt' } });
    expect([result.status, result.checked, result.left()]).toEqual([0, true, ['log.txt']]);
    for (const name of [...Object.keys(files).filter((file) => file !== 'log.txt'), 'gone.txt', 'itself.txt']) expect(result.out).toContain(`  end-to-end-evidence/${name}: it`);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#8
  it('names the pictures, videos and PDFs it kept as not searched, judged by content and not by name', () => {
    const files = {
      'a.png': PNG,
      'b.jpg': Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(9)]),
      'c.webm': Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(9)]),
      'd.pdf': '%PDF-1.7\nx',
      'e.txt': 'text',
      'f.zip': zip({ 'shot.png': PNG }),
    };
    const result = run('end-to-end', E2E(files));
    expect(result.left()).toEqual(Object.keys(files));
    const [, named] = /Kept and not searched[^\n]*\n((?: {2}[^\n]*\n)+)/.exec(result.out);
    expect(named.trim().split('\n').map((line) => line.trim())).toEqual([
      ...['a.png', 'b.jpg', 'c.webm', 'd.pdf'].map((name) => `end-to-end-evidence/${name}`), 'those inside end-to-end-evidence/f.zip',
    ]);
    expect(result.summary).toContain('- `end-to-end-evidence/a.png`');
    stopped(run('end-to-end', E2E({ 'login.png': TIMED_OUT })), 'login.png', 'a cookie');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#5
  it('looks everywhere for what a recording shows was typed, also in one it leaves out', () => {
    const typed = trace({ field: 'Verification code', value: '482913' });
    stopped(run('end-to-end', E2E({ 'trace.zip': typed, 'run.log': 'sent 482913 at 10:02\n' }), { secrets: {} }), 'run.log', TYPED);
    stopped(run('end-to-end', E2E({ 'error-context.md': '- textbox "Verification code": "482913"\n' }), { secrets: {} }), 'error-context.md', TYPED);
    expect(run('end-to-end', E2E({ 'trace.zip': typed, 'run.log': 'took 14829137 ms\n' }), { secrets: {} }).left()).toEqual(['run.log']);
  });
});

describe('the settings', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#7
  it('mark names as no password, and a value too short to search for is named', () => {
    const secrets = { QA_EMAIL: 'qa.person.made.up', PIN: '1234', APP_PASSWORD: PASSWORD };
    const files = E2E({ 'log.txt': 'signed in as qa.person.made.up with 1234\n' });
    stopped(run('end-to-end', files, { secrets }), 'log.txt', 'the value of the secret QA_EMAIL');
    const marked = run('end-to-end', files, { secrets, settings: { evidence: { notPasswords: ['*_EMAIL'] } } });
    expect([marked.status, marked.left()]).toEqual([0, ['log.txt']]);
    expect(marked.out).toMatch(/too short to search for safely:\n {2}PIN\n/);
    expect(said(marked)).not.toContain('1234');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#4, evidence-is-searched-before-it-is-uploaded#7
  it('say when a step was given no secrets, so that a clean result is not taken for more than it is', () => {
    const none = 'evidence: the step has no TROPIS_SECRETS, so the values of secrets were not searched for\n';
    expect(run('end-to-end', E2E({ 'log.txt': 'x' }), { env: { TROPIS_SECRETS: undefined } }).out).toContain(none);
    expect(run('end-to-end', E2E({ 'log.txt': 'x' }), { secrets: {} }).out).not.toContain(none);
    expect(run('end-to-end', E2E({ 'log.txt': 'x' }), { env: { TROPIS_SECRETS: undefined, GITHUB_ACTIONS: 'true' } }).err).toContain('::warning::The step that ran this stage has no TROPIS_SECRETS');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#9
  it('that cannot be used fail the check, saying which', () => {
    for (const [settings, why] of [
      ['{', '.tropis/project.json is not valid JSON'],
      [{ evidence: [] }, '"evidence" in .tropis/project.json takes "recordings", "notPasswords", "onlyListedPictures", "videos" and "pdfs", and nothing else'],
      [{ evidence: { recording: true } }, '"evidence" in .tropis/project.json takes "recordings", "notPasswords", "onlyListedPictures", "videos" and "pdfs", and nothing else'],
      [{ evidence: { recordings: 'yes' } }, '"recordings" under "evidence" in .tropis/project.json must be true or false'],
      [{ evidence: { notPasswords: ['*'] } }, '"notPasswords" under "evidence" in .tropis/project.json must be a list of secrets\' names'],
    ]) {
      const result = run('end-to-end', E2E({ 'log.txt': 'x' }), { settings });
      expect(result.err).toContain(`evidence: ${why}`);
      expect([result.status, result.checked, result.left()]).toEqual([1, false, null]);
    }
  });
});

describe('a recognisable key', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#4, evidence-is-searched-before-it-is-uploaded#6
  it('stops evidence and coverage, unless the project declared that one made up', () => {
    // From parts, so that this file holds none.
    const key = ['ghp', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('_');
    const files = { ...E2E({ 'log.txt': `answered ${key}` }), 'coverage/end-to-end/index.html': `<pre>${key}</pre>` };
    const result = run('end-to-end', files);
    stopped(result, 'log.txt', 'a known kind of key or token (GitHub token)');
    stopped(result, 'index.html', 'a known kind of key or token (GitHub token)', 'coverage/end-to-end');
    expect(said(result)).not.toContain(key);
    const sha256 = createHash('sha256').update(key).digest('hex');
    const allowed = [{ file: 'src/a.js', kind: 'GitHub token', sha256, reason: 'made up for a test' }];
    expect(run('end-to-end', files, { settings: { allowedKeys: allowed } }).left()).toEqual(['log.txt']);
  });
});

describe('a check that does not finish', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#9, evidence-is-searched-before-it-is-uploaded#10
  it('that crashes says the type and the place of the error, never its message, and uploads nothing', () => {
    const result = run('end-to-end', E2E({ 'log.txt': PASSWORD }), {
      edit: (text) => text.replace('const search = createSearch(', 'throw new TypeError(`${PASSWORD_HERE}\\n    at x (evidence-check.mjs:1:1)`); const search = createSearch(')
        .replace('${PASSWORD_HERE}', PASSWORD),
    });
    expect(result.err).toMatch(/evidence: the check itself failed: TypeError at evidence-check\.mjs:\d+\n/);
    expect(result.err).toContain('nothing end-to-end left is uploaded, and the stage fails');
    expect(said(result)).not.toContain(PASSWORD);
    expect([result.status, result.checked, result.left(), result.hidden()]).toEqual([1, false, null, []]);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#10
  it('that is killed halfway leaves nothing where an upload looks, and does not say checked', () => {
    for (const place of ['const typed = typedIn(', 'if (hits.length > 0) {']) {
      const result = run('end-to-end', E2E({ 'log.txt': 'fine' }), { edit: (text) => text.replace(place, `process.kill(process.pid, 'SIGKILL'); ${place}`) });
      expect([result.status, result.checked, result.left()]).toEqual([null, false, null]);
    }
  });
});

describe('messages and places', () => {
  // covers unit: evidence-is-searched-before-it-is-uploaded#9
  it('never show a file name that holds a secret, or one that would break a line', () => {
    const named = run('end-to-end', E2E({ [`${PASSWORD}.txt`]: 'x' }));
    expect(named.err).toContain('evidence: the name of a file in end-to-end-evidence/ holds the value of the secret APP_PASSWORD\n');
    expect(said(named)).not.toContain(PASSWORD);
    expect([named.status, named.left()]).toEqual([1, null]);
    const broken = run('end-to-end', E2E({ 'a\n::error::x.png': PNG }));
    expect(broken.out).toContain('  end-to-end-evidence/a?::error::x.png\n');
  });

  it('says on a failed run in GitHub Actions why it failed, in the annotation, without the value', () => {
    const result = run('end-to-end', E2E({ 'log.txt': PASSWORD }), { env: { GITHUB_ACTIONS: 'true' } });
    const annotation = result.err.split('\n').find((line) => line.startsWith('::error'));
    expect(annotation).toContain('end-to-end-evidence/log.txt holds the value of the secret APP_PASSWORD');
    expect(annotation).not.toContain(PASSWORD);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#9
  it('outside CI moves and removes nothing, and still fails on a hit', () => {
    const files = E2E({ 'log.txt': PASSWORD, 'trace.zip': trace() });
    for (const CI of ['', 'false']) {
      const hit = run('end-to-end', files, { env: { CI } });
      expect([hit.status, hit.left(), hit.checked]).toEqual([1, ['log.txt', 'trace.zip'], false]);
    }
    const clean = run('end-to-end', E2E({ 'trace.zip': trace() }), { env: { CI: '' } });
    expect([clean.status, clean.left(), clean.hidden()]).toEqual([0, ['trace.zip'], []]);
    expect(clean.out).toContain('A run would leave out');
  });

  it('clears what a stopped run left beside the folder before it starts', () => {
    const result = run('end-to-end', { ...E2E({ 'log.txt': 'fine' }), '.tropis-searched-end-to-end-evidence/old.txt': PASSWORD, '.tropis-unsearched-end-to-end-evidence/old.txt': PASSWORD });
    expect([result.status, result.left(), result.hidden()]).toEqual([0, ['log.txt'], []]);
  });
});

describe('what a project is told', () => {
  const plain = (path) => readFileSync(resolve(here, '..', path), 'utf8').replace(/\s+/g, ' ');
  const guide = plain('templates/README.md');

  // covers unit: evidence-is-searched-before-it-is-uploaded#1, evidence-is-searched-before-it-is-uploaded#12
  it('has the rule, what may be kept and how in the operator guide, and no advice to keep a trace', () => {
    expect(guide).toContain('apart from pictures, videos and PDFs, upload only files that a check in the same job has read and found free of passwords, codes, tokens, cookies and sign-in headers. Clean a recording before that check. A compressed file counts as read only when everything in it was read. Leave out a file that should be readable and isn\'t. Pictures, videos and PDFs can\'t be read by a check: keep them only if they show no readable password, key, token or QR code of a key, and no code that still works.');
    expect(guide).toContain('Write there what a person will look at: a log, the errors and a screenshot for a failure,');
    expect(guide).not.toMatch(/a log or a trace/);
    expect(guide).toContain('"evidence": { "recordings": true, "notPasswords": ["*_EMAIL", "*_USER", "*_HOST"] }');
    expect(guide).toContain("if: ${{ !cancelled() && steps.stage.outputs.evidence == 'checked' }}");
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#2, evidence-is-searched-before-it-is-uploaded#10
  it('every upload of what a stage left waits for the check, in the pipeline and the one-test run', () => {
    let uploads = 0;
    for (const file of ['tropis-pipeline.yml', 'tropis-one-test.yml']) {
      for (const [name, { steps }] of Object.entries(YAML.parse(readFileSync(resolve(here, '../templates/github', file), 'utf8')).jobs)) {
        for (const step of steps ?? []) {
          if (!/^(?:coverage\/|integration-evidence|end-to-end-evidence)/.test(step.with?.path ?? '')) continue;
          uploads += 1;
          const stage = steps.find(({ id }) => id === 'stage');
          expect([file, name, stage?.run]).toEqual([file, name, expect.stringContaining('pipeline.mjs run ')]);
          expect([file, name, step.if]).toEqual([file, name, expect.stringMatching(/ && steps\.stage\.outputs\.evidence == 'checked' \}\}$/)]);
        }
      }
    }
    expect(uploads).toBe(11);
  });
});

describe('an archive', () => {
  const names = (data) => openArchive(data, { left: 1e6 }).entries.map((entry) => [entry.name, entry.read().toString()]);

  // covers unit: evidence-is-searched-before-it-is-uploaded#1
  it('gives each entry, and null for a file that is none', () => {
    const files = { 'a.txt': 'one', 'b/c.txt': 'two'.repeat(400) };
    for (const data of [zip(files), zip(files, { method: 0 }), zip(files, { descriptor: true }), tar(files)]) expect(names(data)).toEqual(Object.entries(files));
    expect(names(gzipSync('one'))).toEqual([['its content', 'one']]);
    expect(names(zip({}))).toEqual([]);
    expect(openArchive(Buffer.from('plain text'), { left: 9 })).toBe(null);
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#1
  it('that unpacks past the limit is not read', () => {
    const big = Buffer.alloc(5000, 'a');
    for (const data of [zip({ a: big }), zip({ a: big }, { method: 0 }), gzipSync(big)]) {
      expect(() => openArchive(data, { left: 4000 }).entries[0].read()).toThrow(Unreadable);
    }
  });

  it('cut short, or changed in any of its bytes, never throws anything but Unreadable', () => {
    for (const data of [zip({ 'a.txt': 'one', 'b.txt': 'two' }), tar({ 'a.txt': 'one' }), gzipSync('one')]) {
      for (let at = 0; at < data.length; at += data.length > 600 ? 13 : 1) {
        for (const changed of [data.subarray(0, at), Buffer.from(data.map((byte, i) => (i === at ? byte ^ 0xff : byte)))]) {
          try {
            openArchive(changed, { left: 1e6 })?.entries.forEach((entry) => entry.read());
          } catch (error) {
            expect(error).toBeInstanceOf(Unreadable);
          }
        }
      }
    }
  });
});
