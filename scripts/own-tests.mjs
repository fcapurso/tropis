// Shared machinery: no part of this file is project-owned.
/**
 * Runs a test command of a project's own workflow with the protection a pipeline stage has: its
 * log cleaned of secrets, and the folders the workflow uploads searched first, under the same
 * settings. `pipeline.mjs run-own` calls it. It needs no installed package.
 *
 *   node .tropis/scripts/pipeline.mjs run-own --secrets <NAME,NAME | none>
 *       [--upload <folder>]... -- <command> [<argument>...]
 *
 * `--secrets` names the variables of this step's environment that hold a secret. The command
 * finds those that are not marked as no password in TROPIS_SECRET_NAMES, to cover them in a
 * picture. `--upload` names, from the project's folder, each folder the workflow uploads.
 *
 * The command runs in the project's folder. Exit status: the command's, or 1 when it passed and
 * the search found a secret or did not finish, 2 on a wrong argument, before anything runs. Once
 * the search finished and found nothing it writes `evidence=checked` to the file
 * `$GITHUB_OUTPUT` names, also when the command failed. It never does when none of the folders
 * is there to search, so an upload of a folder with another name does not run.
 */
import { existsSync, realpathSync, statSync } from 'node:fs';
import {
  dirname, join, posix, sep,
} from 'node:path';
import { isCoverage, secretsToCover } from './evidence-check.mjs';
import {
  evidenceChecked, inCi, runWithCleanLog, sayTooShort,
} from './pipeline.mjs';

const USAGE = 'usage: pipeline.mjs run-own --secrets <NAME,NAME | none> [--upload <folder>]... -- <command> [<argument>...]';

/** What keeps a folder from being searched, or null. The search moves and deletes what it judges. */
function folderProblem(folder, others) {
  if (folder === '' || posix.isAbsolute(folder) || /[\\\r\n]/.test(folder) || /^\.\.?(?:\/|$)/.test(folder)) {
    return 'must be a folder inside the project, by its path from there, such as end-to-end-evidence';
  }
  if (/[*?[\]{}]/.test(folder)) return 'must be one folder, not a pattern';
  if (/^\.(?:git|tropis)(?:\/|$)/i.test(folder)) return 'holds no test results';
  if (others.some((other) => `${folder}/`.startsWith(`${other}/`) || `${other}/`.startsWith(`${folder}/`))) {
    return 'is named twice, or lies in another one named';
  }
  return null;
}

/**
 * Whether links lead a folder out of the project, to the project itself, or into what
 * `folderProblem` refuses. A folder that is itself a link may point out: the search then
 * reads it there and replaces only the link.
 */
function leadsElsewhere(root, folder) {
  const real = (path) => join(realpathSync(path), sep);
  const [project, parent, target] = [root, dirname(join(root, folder)), join(root, folder)].map(real);
  return !parent.startsWith(project) || project.startsWith(target)
    || ['.git', '.tropis'].some((name) => target.startsWith(join(project, name) + sep));
}

/** A name as a message shows it. What does not look like one may be a value, and no filter stands before this log. */
const shownName = (name, i) => (/^[A-Z][A-Z0-9_]*$|^github_token$/.test(name) ? name : `variable for name ${i + 1} of --secrets`);

/**
 * @param {string[]} argv
 * @returns {{ names?: string[], folders?: string[], command?: string, args?: string[], error?: string }}
 */
function parse(argv) {
  const end = argv.indexOf('--');
  const options = end === -1 ? argv : argv.slice(0, end);
  const [command, ...args] = end === -1 ? [] : argv.slice(end + 1);
  let names;
  const folders = [];
  for (let i = 0; i < options.length; i += 2) {
    const [option, value] = [options[i], options[i + 1]];
    if (option !== '--secrets' && option !== '--upload') {
      return { error: `unknown argument ${/^--[a-z-]+(?==|$)/.exec(option)?.[0] ?? `${i + 1}`}. A value follows its option after a space` };
    }
    if (value === undefined || value === '') return { error: `${option} needs a value` };
    if (option === '--secrets') {
      if (names !== undefined) return { error: '--secrets is given twice' };
      names = value === 'none' ? [] : [...new Set(value.split(',').map((name) => name.trim()))];
      if (names.some((name) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name))) {
        return { error: '--secrets takes the names of variables separated by commas, never a value, or none' };
      }
    } else {
      const folder = posix.normalize(value).replace(/\/$/, '');
      const problem = folderProblem(folder, folders);
      if (problem !== null) return { error: `--upload ${value} ${problem}` };
      folders.push(folder);
    }
  }
  if (names === undefined) return { error: '--secrets is missing. Name each secret this step has, or say none: without the names their values are not searched for' };
  if (command === undefined || command === '') return { error: 'the command is missing, after --' };
  return {
    names, folders, command, args,
  };
}

/**
 * @param {string} root the project's folder
 * @param {string[]} argv
 * @returns {Promise<number>} the exit status
 */
export async function runOwn(root, argv) {
  const {
    error, names, folders, command, args,
  } = parse(argv);
  const refuse = (why) => {
    process.stderr.write(`run-own: ${why}\n`);
    return 2;
  };
  if (error) return refuse(`${error}\n${USAGE}`);
  if (process.env.TROPIS_SECRETS !== undefined) {
    return refuse('this step has TROPIS_SECRETS, which is for a step that runs a stage. Name each secret under the step\'s env instead, and in --secrets');
  }
  const missing = names.flatMap((name, i) => (process.env[name] === undefined ? [shownName(name, i)] : []));
  if (missing.length > 0 && inCi()) {
    return refuse(`this step has no ${missing.join(', ')}. Correct the name in --secrets, or add it under the step's env, as in APP_PASSWORD: \${{ secrets.APP_PASSWORD }}`);
  }
  const secrets = Object.fromEntries(names.filter((name) => process.env[name]).map((name) => [name, process.env[name]]));
  const { names: covered, tooShort } = secretsToCover(root, secrets);
  if (folders.some((folder) => !isCoverage(folder))) sayTooShort(tooShort);
  const status = runWithCleanLog(root, command, args, { ...process.env, TROPIS_SECRET_NAMES: covered.join(',') }, { secrets });
  if (status !== 0) process.stderr.write(`run-own: the command exited ${status}\n`);
  if (folders.length === 0) return status;
  const left = folders.filter((folder) => existsSync(join(root, folder)));
  for (const folder of folders.filter((name) => !left.includes(name))) {
    process.stdout.write(`run-own: the command left no ${folder}/, so nothing was searched there. The upload must name the same folder\n`);
  }
  if (left.length === 0) return status;
  const elsewhere = left.find((folder) => leadsElsewhere(root, folder));
  if (elsewhere !== undefined) {
    process.stderr.write(`run-own: ${elsewhere} leads through a link to a folder --upload does not take. Nothing is searched there, and nothing may be uploaded\n`);
    return status || 1;
  }
  const file = left.find((folder) => !statSync(join(root, folder)).isDirectory());
  if (file !== undefined) {
    process.stderr.write(`run-own: ${file} is a file. Have the command write it into a folder, and name that in --upload; nothing is uploaded\n`);
    return status || 1;
  }
  return evidenceChecked(root, 'the command', {
    folders: left, unit: 'step', secrets, tooShort, status,
  });
}
