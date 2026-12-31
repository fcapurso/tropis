// Level: unit
/**
 * Tests which pictures, videos and PDFs `pipeline.mjs run <stage>` leaves for an upload,
 * through scripts/picture-lists.mjs and scripts/evidence-check.mjs, and the names of secrets
 * it gives a stage's script. Each case is a throwaway git repository whose stage script leaves
 * a prepared folder; the lists a project's helper would write are written here. Not installed.
 * Every secret here is made up.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { packedIn } from '../scripts/evidence-check.mjs';
import { parseList } from '../scripts/picture-lists.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const made = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const PASSWORD = 'made-Up&Pass9';
const bytes = (...parts) => Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part, 'latin1') : Buffer.from(part))));
const png = (fill) => bytes('\x89PNG\r\n\x1a\n', Buffer.alloc(60, fill));
const PNG = png(1);
const OTHER = png(2);
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0], Buffer.alloc(60, 3));
const WEBP = bytes('RIFF\x40\0\0\0WEBPVP8 ', Buffer.alloc(60, 4));
const VIDEO = bytes([0x1a, 0x45, 0xdf, 0xa3], Buffer.alloc(60, 5));
const PDF = '%PDF-1.7\nan invoice';
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const list = (pictures, more = {}) => JSON.stringify({
  version: 1, helper: 'stand-in', pictures: pictures.map((data, i) => ({ path: `shot-${i}.png`, sha256: sha256(data) })), refused: [], ...more,
});
const html = (data) => `<!DOCTYPE html><p>a report</p><img src="data:image/png;base64,${data.toString('base64')}">`;

function run(stage, files, {
  evidence = { onlyListedPictures: true }, settings, secrets = { APP_PASSWORD: PASSWORD }, env = {}, exit = 0, script = '', put: more = {}, edit,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'picture-lists-'));
  made.push(root);
  const put = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  spawnSync('git', ['init', '-q', root]);
  mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
  for (const name of ['pipeline', 'stage-secrets', 'evidence-check', 'find-secrets', 'read-archive', 'known-keys', 'log-filter', 'picture-lists']) {
    copyFileSync(resolve(here, `../scripts/${name}.mjs`), join(root, `.tropis/scripts/${name}.mjs`));
  }
  if (edit) {
    const text = readFileSync(join(root, '.tropis/scripts/picture-lists.mjs'), 'utf8');
    if (edit(text) === text) throw new Error('the edit changed nothing');
    put('.tropis/scripts/picture-lists.mjs', edit(text));
  }
  put('.tropis/project.json', settings ?? JSON.stringify({ evidence }));
  for (const [path, content] of Object.entries(more)) put(path, content);
  mkdirSync(join(root, 'made'));
  for (const [path, content] of Object.entries(files)) put(`made/${path}`, content);
  put(`pipeline/${stage}.sh`, `cp -R made/. .\n${script}\nexit ${exit}\n`);
  const clean = { ...process.env };
  for (const name of ['GITHUB_ACTIONS', 'GITHUB_ENV', 'GITHUB_EVENT_PATH', 'TROPIS_PACKAGES_READY', 'TROPIS_SECRETS', 'TROPIS_SECRET_NAMES']) delete clean[name];
  const ran = spawnSync(process.execPath, [join(root, '.tropis/scripts/pipeline.mjs'), 'run', stage], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...clean, CI: 'true', GITHUB_OUTPUT: join(root, 'output.txt'), GITHUB_STEP_SUMMARY: join(root, 'summary.md'), ...(secrets === null ? {} : { TROPIS_SECRETS: JSON.stringify(secrets) }), ...env,
    },
  });
  const read = (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '');
  const under = (folder) => (existsSync(join(root, folder))
    ? readdirSync(join(root, folder), { recursive: true }).map(String).filter((name) => statSync(join(root, folder, name)).isFile()).sort() : []);
  return {
    status: ran.status, out: ran.stdout, err: ran.stderr, summary: read('summary.md'), read, checked: read('output.txt').includes('evidence=checked'), left: (folder = `${stage}-evidence`) => under(folder),
  };
}
const E2E = (files) => Object.fromEntries(Object.entries(files).map(([name, content]) => [`end-to-end-evidence/${name}`, content]));
/** The files left of an end-to-end stage that passed and may upload. */
function kept(files, options) {
  const result = run('end-to-end', E2E(files), options);
  expect([result.status, result.checked, result.err]).toEqual([0, true, '']);
  return result.left();
}

describe('a picture', () => {
  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#3
  it('of each kind stays when its content is listed, whatever its name, and goes otherwise', () => {
    const files = {
      'safe-pictures-1.json': list([PNG, JPEG, WEBP]),
      'a.png': PNG, 'report/data/0f3b.txt': PNG, 'b.jpg': JPEG, 'c.webp': WEBP,
      'd.png': OTHER, 'no-ending': OTHER, 'shot-0.png': OTHER,
    };
    const result = run('end-to-end', E2E(files));
    expect([result.status, result.checked]).toEqual([0, true]);
    expect(result.left()).toEqual(['a.png', 'b.jpg', 'c.webp', 'report/data/0f3b.txt', 'safe-pictures-1.json']);
    for (const name of ['d.png', 'no-ending', 'shot-0.png']) {
      expect(result.out).toContain(`  end-to-end-evidence/${name}: a picture no list names\n`);
      expect(result.summary).toContain(`- \`end-to-end-evidence/${name}: a picture no list names\``);
    }
    expect(kept(Object.fromEntries(Object.entries(files).slice(1)))).toEqual([]);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#3
  it('of any other kind goes, also when it is listed', () => {
    const others = {
      'a.gif': bytes('GIF89a', Buffer.alloc(60, 1)),
      'b.avif': bytes('\0\0\0\x1cftypavif', Buffer.alloc(60, 1)),
      'c.bmp': bytes('BM\x46\0\0\0\0\0\0\0\x36\0\0\0', Buffer.alloc(60, 1)),
      'd.tiff': bytes('II*\0', Buffer.alloc(60, 1)),
      'e.ico': bytes([0, 0, 1, 0, 1, 0, 16, 16, 0, 0], Buffer.alloc(60, 1)),
    };
    expect(kept({ 'safe-pictures-1.json': list(Object.values(others)), ...others })).toEqual(['safe-pictures-1.json']);
    for (const data of Object.values(others)) expect(kept({ 'safe-pictures-1.json': list([data]), 'page.html': html(data) })).toEqual(['safe-pictures-1.json']);
  });

  it('of one pixel shows nothing and stays, as in a page that fills a space with it', () => {
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    const pixel = bytes('\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01', Buffer.alloc(40, 1));
    expect(kept({ 'a.html': html(gif), 'b.png': pixel })).toEqual(['a.html', 'b.png']);
    expect(kept({ 'c.html': html(bytes(gif, Buffer.alloc(300))), 'd.png': bytes(pixel, Buffer.alloc(300)) })).toEqual([]);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it("that is Playwright's own, in the page of its HTML report, counts as listed", () => {
    // The real one is 68 kB, so its place is taken here by a picture whose hash stands in the rule.
    const edit = (text) => text.replace(/'[0-9a-f]{64}'/, `'${sha256(PNG)}'`);
    expect(kept({ 'html/index.html': html(PNG) }, { edit })).toEqual(['html/index.html']);
    expect(kept({ 'html/index.html': html(PNG) + html(OTHER) }, { edit })).toEqual([]);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#3
  it('drawn as an SVG is searched as text', () => {
    expect(kept({ 'chart.svg': '<svg><text>12 orders</text></svg>' })).toEqual(['chart.svg']);
    const hit = run('end-to-end', E2E({ 'chart.svg': `<svg><text>${PASSWORD.replace('&', '&amp;')}</text></svg>` }));
    expect([hit.status, hit.checked, hit.left()]).toEqual([1, false, []]);
    expect(kept({ 'chart.svg': `<svg><image href="data:image/png;base64,${PNG.toString('base64')}"/></svg>` })).toEqual([]);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#3
  it('that is left out changes no result, and one that holds a secret in its bytes still stops the stage', () => {
    expect([0, 7].map((exit) => run('end-to-end', E2E({ 'a.png': PNG }), { exit }).status)).toEqual([0, 7]);
    const secret = bytes(PNG, PASSWORD);
    const hit = run('end-to-end', E2E({ 'safe-pictures-1.json': list([secret]), 'a.png': secret }));
    expect([hit.status, hit.checked, hit.left()]).toEqual([1, false, []]);
  });

  it('is judged in integration evidence too, and an icon of a coverage report is left alone', () => {
    const result = run('integration', {
      'integration-evidence/safe-pictures-1.json': list([PNG]), 'integration-evidence/a.png': PNG, 'integration-evidence/b.png': OTHER, 'coverage/integration/favicon.png': OTHER,
    });
    expect(result.left()).toEqual(['a.png', 'safe-pictures-1.json']);
    expect(result.left('coverage/integration')).toEqual(['favicon.png']);
  });
});

describe('the lists', () => {
  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#2
  it('of every worker, retry and job are joined, from the top of the folder only', () => {
    expect(kept({
      'safe-pictures-w1.json': list([PNG]), 'safe-pictures-w2-retry1.json': list([JPEG]), 'deep/safe-pictures-3.json': list([OTHER]), 'pictures.json': list([WEBP]),
      'a.png': PNG, 'b.jpg': JPEG, 'c.png': OTHER, 'd.webp': WEBP,
    })).toEqual(['a.png', 'b.jpg', 'deep/safe-pictures-3.json', 'pictures.json', 'safe-pictures-w1.json', 'safe-pictures-w2-retry1.json']);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#2
  it('that cannot be used are named, and only their own pictures count as not listed', () => {
    const sum = { path: 'a.png', sha256: sha256(OTHER) };
    for (const [content, problem] of [
      [list([OTHER]).slice(0, -9), 'it is not valid JSON'],
      ['', 'it is not valid JSON'],
      ['[]', 'it is not a JSON object'],
      [list([OTHER], { version: 2 }), 'its version is not 1'],
      [JSON.stringify({ pictures: [sum] }), 'its version is not 1'],
      [JSON.stringify({ version: 1, pictures: [sum, { path: 'b.png' }] }), 'its "pictures" is not a list of paths, each with a SHA-256'],
      [list([OTHER], { refused: ['b.png'] }), 'its "refused" is not a list of paths, each with a reason'],
    ]) {
      const result = run('end-to-end', E2E({ 'safe-pictures-bad.json': content, 'safe-pictures-good.json': list([PNG]), 'a.png': OTHER, 'b.png': PNG }));
      expect([problem, result.status, result.left()]).toEqual([problem, 0, ['b.png', 'safe-pictures-bad.json', 'safe-pictures-good.json']]);
      for (const text of [result.out, result.summary]) expect(text).toContain(`end-to-end-evidence/safe-pictures-bad.json: ${problem}`);
    }
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#2
  it('may write a hash in capitals', () => {
    expect(kept({ 'safe-pictures-1.json': list([PNG]).replace(sha256(PNG), sha256(PNG).toUpperCase()), 'a.png': PNG })).toEqual(['a.png', 'safe-pictures-1.json']);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#2
  it("say what the helper did not take, which the run repeats on one line each", () => {
    const refused = [{ path: 'sign-in.png', reason: 'a page for\nsigning in' }];
    expect(run('end-to-end', E2E({ 'safe-pictures-1.json': list([], { refused }) })).out).toContain('Pictures the helper did not take:\n  sign-in.png: a page for?signing in\n');
  });
});

describe('a file with a picture inside', () => {
  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it('goes whole unless every picture in it is listed', () => {
    const files = {
      'a.png.gz': gzipSync(PNG), 'report.html': html(PNG), 'cucumber.json': JSON.stringify({ data: JPEG.toString('base64') }).replaceAll('/', '\\/'), 'two.html': html(PNG) + html(OTHER), 'plain.html': '<p>no picture</p>',
    };
    const result = run('end-to-end', E2E(files));
    expect([result.status, result.left()]).toEqual([0, ['plain.html']]);
    for (const name of ['a.png.gz', 'report.html', 'cucumber.json', 'two.html']) expect(result.out).toContain(`  end-to-end-evidence/${name}: it holds a picture no list names\n`);
    expect(kept({ ...files, 'safe-pictures-1.json': list([PNG]) })).toEqual(['a.png.gz', 'plain.html', 'report.html', 'safe-pictures-1.json']);
    expect(kept({ 'video.gz': gzipSync(VIDEO), 'pdf.gz': gzipSync(PDF) })).toEqual([]);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it('is found with its base64 escaped or broken into lines, and stays once the picture is listed', () => {
    const photo = bytes([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xfb, 0xef, 0xbe], Buffer.alloc(80, 0xfb));
    const base64 = photo.toString('base64');
    expect(base64).toMatch(/^\/9j\/.*\+/);
    const written = (slash, plus) => base64.replaceAll('/', slash).replaceAll('+', plus);
    const files = {
      'json.json': `{"data":"${written('\\/', '+')}"}`,
      'unicode.json': `{"data":"${written('\\u002F', '\\u002B')}"}`,
      'twice.json': JSON.stringify({ inner: `{"data":"${written('\\/', '\\u002b')}"}` }),
      'entities.html': `<img src="data:image/jpeg;base64,${written('&#x2F;', '&#43;')}">`,
      'percent.txt': `data:image/jpeg;base64,${written('%2F', '%2B')}`,
      'lines.txt': base64.replace(/.{76}/g, '$&\n'),
    };
    // Cut at its first slash, this one still starts as a picture does.
    const shot = bytes(PNG, [0xff, 0xff, 0xff], Buffer.alloc(30, 9));
    expect(shot.toString('base64').indexOf('/')).toBeGreaterThan(40);
    files['cut.json'] = `{"data":"${shot.toString('base64').replaceAll('/', '\\u002F')}"}`;
    expect(kept(files)).toEqual([]);
    expect(kept({ ...files, 'safe-pictures-1.json': list([photo, shot]) })).toEqual([...Object.keys(files), 'safe-pictures-1.json'].sort());
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it('is judged by what it is, when a word or another picture is on the next line', () => {
    const [one, two] = [png(6), png(7)].map((data) => data.toString('base64').replace(/=+$/, ''));
    const files = {
      'word.txt': `${one}\nDone with it`, 'word.json': JSON.stringify({ log: `${one}\nDone with it` }), 'both.txt': `${one}\n${two}\n`, 'both.json': JSON.stringify({ log: `${one}\n${two}` }),
      'archive.json': JSON.stringify({ log: `${gzipSync('some text, long enough to fill a line of base64 and more').toString('base64').replace(/=+$/, '')}\nDone with it` }),
    };
    expect(kept(files)).toEqual(['archive.json']);
    expect(kept({ ...files, 'safe-pictures-1.json': list([png(6)]) })).toEqual(['archive.json', 'safe-pictures-1.json', 'word.json', 'word.txt']);
    expect(kept({ ...files, 'safe-pictures-1.json': list([png(6), png(7)]) })).toEqual([...Object.keys(files), 'safe-pictures-1.json'].sort());
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it('is judged by what it is, whatever other lines are around it', () => {
    const packed = (data) => data.toString('base64');
    const listed = bytes(PNG, Buffer.alloc(300 - PNG.length, 0xfb));
    const longer = bytes(PNG, Buffer.alloc(333 - PNG.length, 0xfb));
    const [wrapped, wrappedLonger] = [listed, longer].map((data) => packed(data).replace(/.{76}(?=.)/g, '$&\n'));
    const pixel = bytes('\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01', Buffer.alloc(165, 1));
    const bitmap = bytes('BM', [90, 0, 0, 0, 0, 0, 0, 0], Buffer.alloc(80, 0xfb));
    const gzip = packed(gzipSync('some text, long enough to fill a line of base64 and more')).replace(/=+$/, '');
    const line = '-'.repeat(72);
    const files = {
      'bitmap.txt': `${packed(listed)}\n${packed(bitmap)}`, 'glued.txt': `${packed(bytes(listed, [1]))}${packed(OTHER)}`, 'one-line.txt': `${packed(listed)}\n${line}\nDone`,
      'wrapped.txt': `${wrapped}\n${line}\nDone`, 'archive.txt': `${gzip}\n${line}\nDone`, 'archive-then.txt': `${gzip}\n${packed(OTHER)}`,
      'then-archive.txt': `${packed(listed)}\n${packed(gzipSync(OTHER))}`, 'wrapped-longer.txt': `  ${wrappedLonger.replaceAll('\n', '\n  ')}\n  ${'x'.repeat(76)}\n  Done`,
      'indented.yml': `data: |\n  ${wrapped.replaceAll('\n', '\n  ')}\n`, 'pixel.txt': `${packed(pixel)}\n${line}\nDone`,
    };
    expect(kept({ ...files, 'safe-pictures-1.json': list([listed, longer, bytes(listed, [1])]) })).toEqual(['archive.txt', 'indented.yml', 'one-line.txt', 'pixel.txt', 'safe-pictures-1.json', 'wrapped-longer.txt', 'wrapped.txt']);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it('is found in base64 of any length', () => {
    const large = bytes(PNG, Buffer.alloc(8_000_000, 0xfb));
    const base64 = large.toString('base64');
    for (const text of [base64, `{"data":"${base64.replaceAll('/', '\\/')}"}`]) expect(packedIn(text).some(({ data }) => data.equals(large))).toBe(true);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it('may be a cleaned recording, which goes too while it holds one', () => {
    const recording = (picture) => `${JSON.stringify({ version: 8, type: 'context-options' })}\n${JSON.stringify({ type: 'frame', body: picture })}\n`;
    const evidence = { onlyListedPictures: true, recordings: true };
    expect(kept({ 'with.trace.gz': gzipSync(recording(PNG.toString('base64'))), 'without.trace.gz': gzipSync(recording('')) }, { evidence })).toEqual(['without.trace.gz']);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4
  it("may not be Playwright's HTML report without a recording, which keeps its listed pictures", () => {
    const files = {
      'safe-pictures-1.json': list([PNG]), 'html/index.html': '<!DOCTYPE html><p>the report</p>', 'html/data/9ab1.png': PNG, 'html/data/77fe.png': OTHER,
    };
    expect(kept(files)).toEqual(['html/data/9ab1.png', 'html/index.html', 'safe-pictures-1.json']);
  });
});

describe('a video or a PDF', () => {
  const names = ['shop-basket-chromium', 'shop-basket-chromium-retry1', 'shop-basket-chromium-extra'];
  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#9
  it('goes, and a video of one named test stays with its retries and its copies', () => {
    const videos = Object.fromEntries(names.map((name, i) => [`results/${name}/video.webm`, bytes(VIDEO, [i])]));
    const files = { ...videos, 'html/data/1c.webm': bytes(VIDEO, [1]), 'html/data/2c.webm': bytes(VIDEO, [2]) };
    const result = run('end-to-end', E2E(files));
    expect([result.status, result.left()]).toEqual([0, []]);
    expect(result.out).toContain(`  end-to-end-evidence/results/${names[0]}/video.webm: a video of no test the project allows\n`);
    const evidence = { onlyListedPictures: true, videos: [{ test: names[0], reason: 'opens no page with a secret' }] };
    expect(kept(files, { evidence })).toEqual(['html/data/1c.webm', `results/${names[1]}/video.webm`, `results/${names[0]}/video.webm`].sort());
    expect(kept({ [`${names[0]}/shot.png`]: PNG }, { evidence })).toEqual([]);
    expect(kept({ [`results/${names[0]}/attachments/a.webm`]: VIDEO, [`${names[0]}/${names[2]}/b.webm`]: bytes(VIDEO, [9]) }, { evidence })).toEqual([`results/${names[0]}/attachments/a.webm`]);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#10
  it('stays when it is a PDF from a folder the project names, with its copies', () => {
    const files = { 'invoices/a.pdf': PDF, 'invoices-other/b.pdf': `${PDF} 2`, 'html/data/77.pdf': PDF };
    const result = run('end-to-end', E2E(files));
    expect(result.left()).toEqual([]);
    expect(result.out).toContain('  end-to-end-evidence/invoices/a.pdf: a PDF from no folder the project allows\n');
    const evidence = { onlyListedPictures: true, pdfs: [{ folder: 'end-to-end-evidence/invoices', reason: 'made-up orders' }] };
    expect(kept(files, { evidence })).toEqual(['html/data/77.pdf', 'invoices/a.pdf']);
    evidence.pdfs[0].folder += '/';
    expect(kept(files, { evidence })).toEqual(['html/data/77.pdf', 'invoices/a.pdf']);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#9, pictures-of-a-test-are-checked-as-they-are-taken#10
  it('is allowed by no entry without a reason, or for more than one test or folder', () => {
    for (const evidence of [
      { videos: [{ test: 'shop' }] }, { videos: [{ test: 'shop', reason: ' ' }] }, { videos: [{ test: 'shop*', reason: 'x' }] }, { videos: [{ test: 'a/b', reason: 'x' }] }, { videos: [{ test: 'data', reason: 'x' }] }, { videos: [{ test: 'attachments', reason: 'x' }] }, { videos: 'shop' },
      { pdfs: [{ folder: 'end-to-end-evidence/invoices' }] }, { pdfs: [{ folder: 'end-to-end-evidence', reason: 'x' }] }, { pdfs: [{ folder: 'end-to-end-evidence/../x', reason: 'x' }] }, { pdfs: [{ folder: 'invoices', reason: 'x' }] },
      { onlyListedPictures: 'yes' },
    ]) {
      const result = run('end-to-end', E2E({ 'log.txt': 'x' }), { evidence });
      expect([evidence, result.status, result.left()]).toEqual([evidence, 1, []]);
      expect(result.err).toContain(`evidence: "${Object.keys(evidence)[0]}" under "evidence" in .tropis/project.json must be`);
    }
  });
});

describe('the setting', () => {
  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#11
  it('off or absent, keeps every picture and warns of those no list names', () => {
    const files = E2E({ 'safe-pictures-1.json': list([PNG]), 'a.png': PNG, 'b.png': OTHER, 'c.html': html(OTHER), 'd.webm': VIDEO });
    for (const evidence of [undefined, {}, { onlyListedPictures: false }]) {
      const result = run('end-to-end', files, { settings: JSON.stringify({ evidence }), env: { GITHUB_ACTIONS: 'true' } });
      expect([result.status, result.left()]).toEqual([0, ['a.png', 'b.png', 'c.html', 'd.webm', 'safe-pictures-1.json']]);
      expect(result.err).toContain('::warning::Nothing says that secrets were covered in 2 pictures this stage kept: end-to-end-evidence/b.png, end-to-end-evidence/c.html. ');
    }
    for (const clean of [E2E({ 'safe-pictures-1.json': list([PNG]), 'a.png': PNG }), E2E({ 'safe-pictures-1.json': list([PNG]), 'a.txt': `${PNG.toString('base64').replace(/=+$/, '')}\nDone` }), E2E({ 'pixel.txt': `${bytes('GIF89a\x01\0\x01\0', Buffer.alloc(176)).toString('base64')}\n${'-'.repeat(72)}\nDone` }), { 'coverage/end-to-end/icon.png': PNG }]) {
      expect(run('end-to-end', clean, { settings: '{}', env: { GITHUB_ACTIONS: 'true' } }).err).not.toContain('Nothing says');
    }
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#11
  it('outside CI removes nothing and says what a run would do', () => {
    const result = run('end-to-end', E2E({ 'a.png': PNG }), { env: { CI: '' } });
    expect([result.status, result.left()]).toEqual([0, ['a.png']]);
    expect(result.out).toContain('A run would leave out, because nothing says that secrets were covered in it');
  });
});

describe('the names of the secrets a stage gets', () => {
  const script = 'printf "%s" "${TROPIS_SECRET_NAMES-unset}" > names.txt';
  const names = (options, stage = 'end-to-end') => run(stage, {}, { script, ...options }).read('names.txt');
  const secrets = { APP_PASSWORD: PASSWORD, QA_EMAIL: 'qa.made.up', EMPTY: '', API_KEY: 'k-made-up-1' };

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#5
  it('are the ones not marked as no password, with commas and no spaces, and no values', () => {
    expect(names({ secrets })).toBe('APP_PASSWORD,QA_EMAIL,API_KEY');
    expect(names({ secrets, evidence: { notPasswords: ['*_EMAIL'] } }, 'unit')).toBe('APP_PASSWORD,API_KEY');
    expect(names({ secrets, evidence: { notPasswords: ['*_EMAIL', 'APP_PASSWORD', 'API_KEY'] } })).toBe('');
    expect(names({ secrets: {} })).toBe('');
    expect(names({ secrets, settings: '{' })).toBe('APP_PASSWORD,QA_EMAIL,API_KEY');
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#5
  it('are those the project lists for the stage, also where the step was given no TROPIS_SECRETS', () => {
    const put = { 'pipeline/secrets.txt': 'end-to-end: APP_PASSWORD\nunit: API_KEY\n' };
    expect(names({ secrets, put })).toBe('APP_PASSWORD');
    expect(names({ secrets: null, put, env: { APP_PASSWORD: PASSWORD, API_KEY: 'k-made-up-1' } }, 'unit')).toBe('API_KEY');
    expect(names({ secrets: null, env: { TROPIS_SECRET_NAMES: 'OWN' } })).toBe('OWN');
    expect(names({ secrets: null })).toBe('unset');
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#6
  it('with an unmarked value shorter than 6 characters mean no picture is kept, and change no result', () => {
    const files = E2E({ 'safe-pictures-1.json': list([PNG]), 'a.png': PNG, 'log.txt': 'ran' });
    const short = { APP_PASSWORD: PASSWORD, DOOR_PIN: 'q7#zx' };
    for (const exit of [0, 5]) {
      const result = run('end-to-end', files, { secrets: short, exit, env: { GITHUB_ACTIONS: 'true' } });
      expect([result.status, result.checked, result.left()]).toEqual([exit, true, ['log.txt', 'safe-pictures-1.json']]);
      expect(result.err).toContain('::warning::No picture of this run is kept, because the value of DOOR_PIN is too short to be covered in one.');
      expect(result.out).toContain('end-to-end-evidence/a.png: a picture, and the value of DOOR_PIN is too short to be covered in one\n');
      expect(result.out + result.err + result.summary).not.toContain('q7#zx');
    }
    expect(run('end-to-end', {}, { secrets: short }).out).toContain('the value of DOOR_PIN is too short');
    expect(run('unit', {}, { secrets: short }).out).not.toContain('DOOR_PIN');
    const off = run('end-to-end', files, { secrets: short, evidence: {} });
    expect([off.out.includes('No picture of this run'), off.left().includes('a.png')]).toEqual([false, true]);
    expect(kept({ 'safe-pictures-1.json': list([PNG]), 'a.png': PNG }, { secrets: short, evidence: { onlyListedPictures: true, notPasswords: ['DOOR_PIN'] } })).toEqual(['a.png', 'safe-pictures-1.json']);
  });
});

describe('a value too short to cover', () => {
  const files = { 'safe-pictures-1.json': list([PNG]), 'a.png': PNG };
  const env = { DOOR_PIN: 'q7#zx' };
  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#6
  it('counts when the script received it, by whichever way, and not otherwise', () => {
    for (const options of [
      { secrets: null, env, put: { 'pipeline/secrets.txt': 'end-to-end: DOOR_PIN\n' } },
      { secrets: null, env: { ...env, TROPIS_SECRET_NAMES: 'DOOR_PIN' } },
    ]) {
      const result = run('end-to-end', E2E(files), options);
      expect([result.status, result.left()]).toEqual([0, ['safe-pictures-1.json']]);
      expect(result.out).toContain('No picture of this run is kept, because the value of DOOR_PIN');
    }
    const other = { secrets: { APP_PASSWORD: PASSWORD, ...env }, put: { 'pipeline/secrets.txt': 'end-to-end: APP_PASSWORD\n' } };
    expect(kept(files, other)).toEqual(['a.png', 'safe-pictures-1.json']);
  });
});

describe('what a project is told', () => {
  const text = (path) => readFileSync(resolve(here, '..', path), 'utf8');
  const plain = (path) => text(path).replace(/\s+/g, ' ');
  const guide = plain('templates/README.md');

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#1
  it('has what a helper must do in the operator guide', () => {
    for (const part of [
      'search the page, its embedded frames and its input fields for the values of the secrets named in `TROPIS_SECRET_NAMES` and for tokens, and cover what it finds',
      'Always cover password, code and key fields', 'look again. On an error, or when a value appeared meanwhile, keep no picture',
      '**On a page for signing in, making a token or setting up two-step codes**, take none. Decide that by the page\'s address',
    ]) expect(guide).toContain(part);
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#2
  it('has an example of the list that the check itself reads', () => {
    const [, example] = /```json\n(\{\n {2}"version": 1,[^]*?)```/.exec(text('templates/README.md'));
    expect(parseList(example)).toEqual({ pictures: [expect.stringMatching(/^[0-9a-f]{64}$/)], refused: [{ path: 'end-to-end-evidence/sign-in.png', reason: 'a page for signing in' }] });
  });

  // covers unit: pictures-of-a-test-are-checked-as-they-are-taken#4, pictures-of-a-test-are-checked-as-they-are-taken#7, pictures-of-a-test-are-checked-as-they-are-taken#8, pictures-of-a-test-are-checked-as-they-are-taken#12
  it('has the advice on names, on Playwright and on what no helper can cover', () => {
    for (const part of [
      "drop the images the page loaded as well as Playwright's own pictures",
      'Before you turn it on, check the names under `notPasswords`: every secret not marked there is covered in every picture',
      "set `screenshot` to `'off'`: its automatic screenshot of a failure covers nothing. Let the helper take that picture",
      'switch its pictures off too, with `screenshots: false` under `trace`; the recorded page stays in it as text',
      'a secret drawn as an image on any other page, such as a QR code, and a password the job does not know that a page shows as ordinary text',
    ]) expect(guide).toContain(part);
  });
});
