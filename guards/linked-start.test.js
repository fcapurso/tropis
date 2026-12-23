// Level: unit
/**
 * A script that is both imported and started asks whether it was started by comparing
 * process.argv[1] with its own address. Node resolves links in the second and not in the
 * first, so a script that compares them as they stand does nothing, with exit 0, when its
 * folder is reached through a link. Each such script is started both ways here. Not
 * shipped.
 */
import { spawn } from 'node:child_process';
import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDERS = ['scripts', '.github/scripts'];
// The usual comparison, or any other of a script's own address with something.
const ASKS = /process\.argv\[1\][\s\S]*import\.meta|import\.meta\.main|===.*import\.meta|import\.meta\.\w+ ===/;
const SCRIPTS = FOLDERS.flatMap((folder) => readdirSync(join(ROOT, folder))
  .filter((name) => name.endsWith('.mjs'))
  .map((name) => `${folder}/${name}`)
  .filter((file) => ASKS.test(readFileSync(join(ROOT, file), 'utf8'))));

let dir;
beforeAll(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'linked-start-')));
  for (const folder of FOLDERS) cpSync(join(ROOT, folder), join(dir, 'real', folder), { recursive: true });
  symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'real/node_modules'));
  symlinkSync(join(dir, 'real'), join(dir, 'link'));
  mkdirSync(join(dir, 'empty'));
});
afterAll(() => { rmSync(dir, { recursive: true, force: true }); });

/** Start a script with an option none knows, and with no program on PATH to call. */
function start(path) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [path, '--no-such-option'], {
      cwd: join(dir, 'empty'),
      env: { ...process.env, PATH: join(dir, 'empty') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const said = { stdout: '', stderr: '' };
    for (const stream of ['stdout', 'stderr']) {
      child[stream].setEncoding('utf8').on('data', (text) => { said[stream] += text; });
    }
    child.on('error', fail);
    child.on('close', (status) => done({ status, ...said }));
  });
}

describe('a script started through a linked folder', () => {
  it('is looked for in both folders', () => {
    for (const folder of FOLDERS) {
      expect(SCRIPTS.filter((file) => dirname(file) === folder)).not.toEqual([]);
    }
  });

  // covers unit: a-script-started-through-a-link-still-runs#1, a-script-started-through-a-link-still-runs#2, a-script-started-through-a-link-still-runs#3
  it.each(SCRIPTS)('%s does what it does by its real path', async (file) => {
    const [real, linked] = await Promise.all([
      start(join(dir, 'real', file)), start(join(dir, 'link', file)),
    ]);
    // Silent by its real path, the script would give nothing to compare.
    expect(real.stdout + real.stderr).not.toBe('');
    expect(linked).toEqual(real);
  });
});
