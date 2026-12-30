// Shared machinery: no part of this file is project-owned.
/**
 * `pipeline.mjs clean`: the last step of each job of the shipped workflows on a runner of
 * the project's own, whose disk outlives the job (framework/DECISIONS.md, FW-156). It
 * returns the working folder to the commit, deleting every file the job wrote there, then
 * deletes the files outside it that the project names in pipeline/clean.txt.
 *
 * It deletes only when RUNNER_ENVIRONMENT is `self-hosted` and the project is inside
 * GITHUB_WORKSPACE: typed by hand in a checkout it would destroy uncommitted work.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const CLEAN_LIST = 'pipeline/clean.txt';

const FORM = 'expected an absolute path, or one starting with ~/ or $TMPDIR/, with * only in its last name';

const real = (path) => {
  try {
    // The native one also gives a name its case as the disk holds it, where case is ignored.
    return realpathSync.native(path);
  } catch {
    return resolve(path);
  }
};

/** Whether `outer` is `inner` or a folder above it. */
const holds = (outer, inner) => {
  const path = relative(outer, inner);
  return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path));
};

/**
 * The paths pipeline/clean.txt names. Pure. Each entry is `{ number, line, path }`, the
 * path absolute and its last name possibly a pattern, or `{ number, line, error }`.
 * @param {string} text
 * @param {{ home: string, tmp: string }} folders what `~/` and `$TMPDIR/` stand for
 */
export function cleanList(text, { home, tmp }) {
  return text.split('\n').flatMap((raw, index) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return [];
    const entry = { number: index + 1, line };
    let path = line;
    if (line.startsWith('~/')) path = join(home, line.slice(2));
    else if (line.startsWith('$TMPDIR/')) path = join(tmp, line.slice('$TMPDIR/'.length));
    if (!isAbsolute(path) || line.split(/[\\/]/).includes('..')) return [{ ...entry, error: FORM }];
    path = resolve(path);
    if (dirname(path).includes('*')) return [{ ...entry, error: FORM }];
    if (!/[\p{L}\p{N}]/u.test(basename(path))) return [{ ...entry, error: 'its last name holds no letter or digit, so it could name everything in a folder' }];
    return [{ ...entry, path }];
  });
}

/** The paths an entry stands for that exist, a link itself rather than what it leads to. */
function existing(path) {
  const name = basename(path);
  const folder = dirname(path);
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return [];
  if (!name.includes('*')) return lstatSync(path, { throwIfNoEntry: false }) ? [path] : [];
  const pattern = new RegExp(`^${name.split(/\*+/).map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 's');
  return readdirSync(folder).filter((file) => pattern.test(file)).sort().map((file) => join(folder, file));
}

/**
 * Returns a checkout to its commit and deletes every other file in it, submodules
 * included. Git's reset and clean enter no submodule, and `git submodule foreach` skips
 * one that was not fetched and stops at the first it cannot read, so each is done here.
 * @param {string} dir the checkout
 * @param {(text: string) => void} fail told of each thing that is left
 * @returns {boolean} whether nothing is left
 */
function cleanCheckout(dir, fail) {
  let whole = true;
  const left = (text) => {
    whole = false;
    fail(text);
  };
  const run = (...command) => spawnSync('git', command, { cwd: dir, encoding: 'utf8', maxBuffer: Infinity });
  const git = (...command) => {
    const ran = run(...command);
    if (ran.status !== 0) {
      left(`git ${command.join(' ')} failed, so files of this job are left in ${dir}: ${(ran.stderr || ran.error?.message || '').trim()}`);
    }
    return ran.stdout ?? '';
  };
  // The reset first: a file the project commits may hold what the job wrote into it.
  git('reset', '--quiet', '--hard', 'HEAD');
  git('clean', '--quiet', '-ffdx');
  // Mode 160000 is a submodule, listed in .gitmodules or not.
  const submodules = git('ls-files', '--stage', '-z').split('\0').filter((entry) => entry.startsWith('160000 '));
  for (const entry of submodules) {
    const path = join(dir, entry.slice(entry.indexOf('\t') + 1));
    try {
      const found = lstatSync(path, { throwIfNoEntry: false });
      if (!found) continue;
      if (!found.isDirectory()) {
        rmSync(path, { force: true });
        continue;
      }
      // Without a repository of its own, git run in the folder would act on the one above.
      const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: path, encoding: 'utf8' });
      if (top.status === 0 && real(top.stdout.replace(/\r?\n$/, '')) === real(path)) {
        if (!cleanCheckout(path, fail)) whole = false;
        continue;
      }
      for (const file of readdirSync(path)) rmSync(join(path, file), { recursive: true, force: true });
    } catch (error) {
      left(`could not delete what this job left in ${path}: ${error.message}`);
    }
  }
  return whole;
}

/**
 * @param {string} root the project root
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} env
 * @returns {number} the exit status: 1 when something is left
 */
export function cleanCommand(root, args, env = process.env) {
  const say = (text) => process.stdout.write(`clean: ${text}\n`);
  let status = 0;
  const fail = (text) => {
    process.stderr.write(`clean: ${text}\n`);
    status = 1;
  };

  if (args.length > 0) {
    process.stderr.write('usage: pipeline.mjs clean\n');
    return 2;
  }
  if (env.RUNNER_ENVIRONMENT !== 'self-hosted') {
    say('not a job on a self-hosted runner (RUNNER_ENVIRONMENT is not self-hosted), nothing deleted');
    return 0;
  }
  if (!env.GITHUB_WORKSPACE || !holds(real(env.GITHUB_WORKSPACE), real(root))) {
    fail("the project is not inside the job's working folder (GITHUB_WORKSPACE), nothing deleted");
    return status;
  }

  if (cleanCheckout(root, fail)) say('the working folder is back to its commit; every other file in it is deleted');

  const list = join(root, CLEAN_LIST);
  if (!existsSync(list)) return status;
  const folders = { home: homedir(), tmp: tmpdir() };
  const kept = [env.GITHUB_WORKSPACE, root, folders.home, folders.tmp, '/tmp', env.RUNNER_TEMP]
    .filter(Boolean).flatMap((path) => [resolve(path), real(path)]);
  for (const { number, line, path, error } of cleanList(readFileSync(list, 'utf8'), folders)) {
    const where = `${CLEAN_LIST} line ${number}, ${line}`;
    if (error) {
      fail(`${where}: ${error}`);
      continue;
    }
    try {
      const found = existing(path);
      if (found.length === 0) say(`${line}: already gone`);
      for (const file of found) {
        // A link is deleted itself, so only its own place counts, not where it leads.
        const link = lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink();
        const place = link ? join(real(dirname(file)), basename(file)) : real(file);
        if (kept.some((folder) => holds(file, folder) || holds(place, folder))) {
          fail(`${where}: ${file} is or holds the working folder, the home folder or a temporary folder, not deleted`);
          continue;
        }
        rmSync(file, { recursive: true, force: true });
        say(`deleted ${file}`);
      }
    } catch (error) {
      fail(`${where}: could not delete it: ${error.message}`);
    }
  }
  return status;
}
