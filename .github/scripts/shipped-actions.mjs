// The outside actions the shipped workflows and this repository's own use, each named by a
// full commit with its version beside it: `uses: owner/name@<commit> # vX.Y.Z`. This looks
// for newer releases of them, because a commit never changes by itself. Tested by
// guards/shipped-actions.test.js, which also holds the form. Not shipped to projects.
// Reads templates/ and .github/workflows/ under the current directory, leaving out the
// installed copy of a shipped workflow, and asks the action's own repository for
// its tags, over git. It reads a `uses` only on a line of its own; the guard refuses any other.
//   node .github/scripts/shipped-actions.mjs report   exit 1 while a commit is not the
//                                                     newest release of its major version,
//                                                     or a version's tag names another commit
//   node .github/scripts/shipped-actions.mjs update   write the newest release of the same
//                                                     major version into the workflows
//   --from <address>   where the actions' repositories are, instead of https://github.com
// Exit 2: a workflow or an action's tags could not be read. When it runs and how an update
// lands is in CONTRIBUTING.md.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FOLDER = 'templates';
const OWN = '.github/workflows';
const GITHUB = 'https://github.com';
const USES = /^(\s*(?:-\s+)?uses:\s*)(\S+)(.*)$/;
const PINNED = /^([\w.-]+\/[\w.-]+)((?:\/[\w.-]+)*)@([0-9a-f]{40})$/;
const VERSION = /^v(\d+)\.(\d+)\.(\d+)$/;

/**
 * Every line of a workflow that uses something outside the project's own files.
 * @param {string} text
 * @returns {{ line: number, uses: string, action?: string, commit?: string, version?: string, problem?: string }[]}
 *   `action` is `owner/name`, without the path of a part of it
 */
export function outsideActions(text) {
  return text.split('\n').flatMap((raw, i) => {
    const found = USES.exec(raw);
    if (!found) return [];
    const uses = found[2].replace(/^(['"])(.*)\1$/, '$2');
    if (uses.startsWith('./')) return [];
    const one = { line: i + 1, uses };
    const pinned = PINNED.exec(uses);
    if (!pinned) return [{ ...one, problem: 'is not named by a full commit' }];
    const version = /^\s+#\s*(\S+)\s*$/.exec(found[3])?.[1];
    if (!VERSION.test(version ?? '')) {
      return [{ ...one, problem: 'does not say its whole version after the commit, as in # v1.2.3' }];
    }
    return [{ ...one, action: pinned[1], commit: pinned[3], version }];
  });
}

/** Every YAML file under a folder, sorted, as `<folder>/<path>`. */
export function yamlFiles(folder) {
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.ya?ml$/.test(entry.name))
    .map((entry) => `${entry.parentPath}/${entry.name}`)
    .sort();
}

/**
 * This repository's own workflows: every one in .github/workflows/ but the installed copies of
 * shipped ones, known by a file of the same name in templates/github/. Those change only when
 * a release is installed. A shipped workflow that templates/github/ renames or drops counts
 * as this repository's own until the release without it is installed.
 * @param {string} [root]
 */
export function ownWorkflows(root = '.') {
  const own = join(root, OWN);
  if (!existsSync(own)) return [];
  return yamlFiles(own).filter((file) => !existsSync(join(root, FOLDER, 'github', basename(file))));
}

const workflowFiles = () => [...yamlFiles(FOLDER), ...ownWorkflows()];

/**
 * @param {string} listing what `git ls-remote --tags` prints
 * @returns {Map<string, string>} the commit each whole version names; for an annotated tag
 *   that is the line ending in ^{}, not the tag's own
 */
export function versionsOf(listing) {
  const commits = new Map();
  for (const line of listing.split('\n')) {
    const found = /^([0-9a-f]{40})\trefs\/tags\/(v\d+\.\d+\.\d+)(\^\{\})?$/.exec(line);
    if (found && (found[3] || !commits.has(found[2]))) commits.set(found[2], found[1]);
  }
  return commits;
}

const numbers = (version) => VERSION.exec(version).slice(1).map(Number);
function byVersion(a, b) {
  const [x, y] = [numbers(a), numbers(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/**
 * How one pinned action stands against its repository's versions.
 * @returns {{ state: 'current' | 'behind' | 'moved', newest?: string, major?: string }}
 *   `newest` is the newest release of the same major version, `major` a newer major one.
 *   `moved` means the version's tag is gone or names another commit.
 */
export function standing({ commit, version }, versions) {
  if (versions.get(version) !== commit) return { state: 'moved' };
  const all = [...versions.keys()].sort(byVersion);
  const newest = all.filter((v) => numbers(v)[0] === numbers(version)[0]).at(-1);
  const last = all.at(-1);
  return {
    state: newest === version ? 'current' : 'behind',
    newest,
    ...(numbers(last)[0] > numbers(version)[0] ? { major: last } : {}),
  };
}

class CannotTell extends Error {}

function readPins() {
  const pins = new Map();
  for (const file of workflowFiles()) {
    for (const one of outsideActions(readFileSync(file, 'utf8'))) {
      if (one.problem) throw new CannotTell(`${file}:${one.line}: ${one.uses} ${one.problem}`);
      const known = pins.get(one.action);
      if (known && (known.commit !== one.commit || known.version !== one.version)) {
        throw new CannotTell(`${file}:${one.line}: ${one.action} is at another commit or version than elsewhere`);
      }
      pins.set(one.action, { commit: one.commit, version: one.version });
    }
  }
  if (!pins.size) throw new CannotTell(`no outside action found under ${FOLDER}/ or ${OWN}/`);
  return pins;
}

function askVersions(from, action) {
  let listing;
  try {
    listing = execFileSync('git', ['ls-remote', '--tags', `${from}/${action}`], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
  } catch (error) {
    const why = String(error.stderr || error.message).trim().split('\n')[0];
    throw new CannotTell(`could not read the tags of ${action}: ${why}`);
  }
  return versionsOf(listing);
}

function main(command, from) {
  const found = [...readPins()].map(([action, pin]) => {
    const versions = askVersions(from, action);
    return { action, pin, versions, ...standing(pin, versions) };
  });
  const say = (line) => process.stdout.write(`${line}\n`);
  const moved = found.filter((one) => one.state === 'moved');
  const behind = found.filter((one) => one.state === 'behind');
  for (const { action, pin, versions, state, newest, major } of found) {
    if (state === 'moved') {
      const now = versions.get(pin.version);
      say(`${action} ${pin.version}: the tag ${now ? `now names ${now}` : 'is gone'}, and the workflows use ${pin.commit}. `
        + 'A release is not meant to change: find out why before taking any version of it.');
    } else if (state === 'behind') {
      say(`${action} ${pin.version}: ${newest} is out. ${GITHUB}/${action}/compare/${pin.version}...${newest}`);
    } else {
      say(`${action} ${pin.version}: the newest release of its major version`);
    }
    if (major) say(`${action} ${pin.version}: ${major} is a new major version, which update does not take. ${GITHUB}/${action}/releases`);
  }
  if (command === 'report') return moved.length || behind.length ? 1 : 0;
  if (moved.length) {
    say('Nothing was updated.');
    return 1;
  }
  const next = new Map(behind.map(({ action, versions, newest }) =>
    [action, { commit: versions.get(newest), version: newest }]));
  for (const file of workflowFiles()) {
    const text = readFileSync(file, 'utf8');
    const updated = text.split('\n').map((raw) => {
      const [one] = outsideActions(raw);
      const to = one && next.get(one.action);
      return to ? raw.replace(one.commit, to.commit).replace(/#\s*\S+\s*$/, `# ${to.version}`) : raw;
    }).join('\n');
    if (updated === text) continue;
    writeFileSync(file, updated);
    say(`updated ${file}`);
  }
  if (!behind.length) say('Nothing to update.');
  return 0;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  const [command, option, from, ...rest] = process.argv.slice(2);
  if (!['report', 'update'].includes(command) || rest.length
    || (option !== undefined && !(option === '--from' && from))) {
    process.stderr.write('usage: shipped-actions.mjs report | update [--from <address>]\n');
    process.exitCode = 2;
  } else {
    try {
      process.exitCode = main(command, from ?? GITHUB);
    } catch (error) {
      if (!(error instanceof CannotTell)) throw error;
      process.stderr.write(`shipped-actions: ${error.message}\n`);
      process.exitCode = 2;
    }
  }
}
