// Shared machinery: no part of this file is project-owned.
/**
 * Brings a set-up project to the version of this Tropis checkout.
 *
 * Run from a Tropis checkout that sits exactly on a release tag, never from a project:
 * `node scripts/take-version.mjs <project-root> [--from <version>] [--accept-breaking]`.
 * The tag is the target version. This file is not installed into projects.
 *
 * What the project was given (the baseline) is the fingerprints in its
 * `.tropis/installed.json`. A project with no usable record names the version it holds
 * with `--from`, and that version is set up in a scratch folder to take them from.
 * A project that holds the framework in the layout this release no longer takes is
 * refused before any write.
 * A shipped file the project left alone is replaced; one it changed is kept and the new
 * text lands beside it as `<path>.new`. A command's fill-ins (named project-owned blocks)
 * are carried into the new text by name, under a former name the new text lists, or, for
 * a block of an earlier release that had no names, moved in item by item; the report's
 * Fill-ins list names each one that is new, renamed, re-purposed, moved or gone. A changed file that already holds the new text gets
 * no `.new`. A shipped file the project lacks is listed as
 * removed by the project when a record says it was given it, and written when the
 * baseline came from `--from`. `.claude/settings.json`, the rule areas file and the
 * ignore files are merged, never replaced. Every refusal comes before any write, and
 * git is the backup: a dirty tree is refused.
 *
 * A shipped rule text the release stops shipping, which the project edited or added to
 * with a `.claude/rule-additions/` file, is kept as the project's own rule in
 * `.claude/rules/`, with the area it had, so the rule generator still finishes.
 *
 * The take that brings `.tropis/scripts/user-docs.mjs` (the release that ships versioned user
 * documentation) also writes the `docs/user/` skeleton where the project has no such folder
 * and files backlog items, once, to move the user documentation the project already has
 * there and to retire each other way it builds or publishes documentation, honouring
 * `userDocs.off` in `.tropis/project.json`. The take that brings
 * `.tropis/scripts/user-docs-search.mjs` files one item, once, to review a `docs/user/` the
 * project already had for being found by search, honouring the same setting.
 *
 * The take that brings `.tropis/scripts/evidence-check.mjs` writes the first list of
 * secrets' names that are not a password, `evidence.notPasswords` in
 * `.tropis/project.json`, unless the project has one, and lists it under Test evidence.
 * Later takes leave the list alone, so a name the project removes stays removed.
 *
 * A project that still has `docs/verification-log.md` has it moved once into
 * `docs/verification/` (framework/DECISIONS.md, FW-122): each entry becomes a file of its
 * own, named by `entryFileName` and never overwriting one already there, the folder's
 * README.md is written from this checkout's template unless the project has one, the log
 * is deleted, and the report lists the move under Moved. With no log, nothing moves.
 *
 * A project that still has docs/backlog-board/BOARD.md, the Markdown board an earlier
 * release built and committed, has it deleted (framework/DECISIONS.md, FW-129): the page,
 * docs/backlog-board/index.html, is the board. The report says so under Deleted, no
 * longer shipped; a project without the file is told nothing. A project's
 * docs/model-picks.md, the model picks an earlier release had it keep, is deleted and
 * reported the same way: agents start on a Claude Code model alias.
 *
 * A project whose `.tropis/hooks/framework-commit-check.sh` still holds the list of paths
 * that may go straight to main, a `may_go_to_main='…'` line in a project-owned block, has
 * that list carried once into `pipeline/prose.txt` (framework/DECISIONS.md, FW-133): each
 * alternative naming a file or a directory becomes a `to-main:` line unless the list
 * already lets it through, the hook is replaced with no `.new`, and the report says what
 * was carried, what could not be read, and what the list lets through that the hook did
 * not, under Paths that may go straight to main. A project whose hook holds no such
 * block is told nothing.
 *
 * The take that first brings `.tropis/scripts/criteria-covered.mjs` adds the template's
 * principle that an item ships only with every criterion covered or explained to the
 * project's docs/playbooks/test-strategy.md, at the end of its Principles section, unless
 * the page says it already (framework/DECISIONS.md, FW-136), and says so under Test
 * strategy; a page with no Principles section is named under Needs a decision instead.
 *
 * Where the project has `.github/workflows/tropis-saved-secrets.yml`, which starts by itself,
 * its entry is added to `.github/workflow-triggers.yaml`, unless one is there
 * (saved-secrets.mjs, FW-163). A record of another shape is left alone, and the entry is
 * printed under Needs a decision. A project whose settings say `"public": true` loses that
 * workflow and its entry instead, and a later take does not mention them: GitHub blocks the
 * event there. A workflow the project edited is kept, and named under Needs a decision.
 *
 * The take that brings `.tropis/scripts/workflow-uploads.mjs` writes the uploads of the
 * project's own workflows into `allowedUploads` in `.tropis/project.json`, unless the
 * project has that list, so that the check of them starts green (FW-167). It reads the
 * workflows with the `yaml` package of the project's `.tropis/node_modules`; where there is
 * none, the Next list names the command that writes the list.
 *
 * Every line of the project's entry files, README, operator guide and docs/ that still
 * names a file, folder, command or script option the take removed is listed under Needs a
 * decision (leftover-references.mjs, FW-142). The take changes none of them.
 *
 * The blocks of secrets in the workflows it installs are filled from the project's
 * `pipeline/secrets.txt`; a project whose workflows call Tropis's and has no such list is
 * told under Next how to draft one (stage-secrets.mjs).
 *
 * The report's Next list names `.tropis/scripts/optional-features.mjs`, which lists the
 * optional features the project has not decided on. The take never runs it: it reads YAML,
 * and a clone has no packages installed.
 *
 * Where the current operator guide says what the project's `.tropis/README.md` does not, and
 * the project has not left it out, the Next list also names `.tropis/scripts/operator-guide.mjs`,
 * with this checkout as the place of the earlier releases (FW-150). The take never writes
 * the guide.
 *
 * Exit 0 with a report on stdout, or exit 1 with one `take-version:` line on stderr.
 *
 * Library callers use `takeVersion()`, and `appendMissingLines()`, for the ignore files.
 * `takeVersion()` throws `Refusal` and returns the report instead of writing it. The block
 * at the bottom runs only when this file is the program.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  appendFileSync, chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync,
  renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  blocks, carryBlocks, carryFillIns, fingerprint, recordOf,
} from './installed-files.js';
import { FIRST_NOT_PASSWORDS } from './evidence-check.mjs';
import {
  BY_HAND, NOT_REQUIRED, WORKFLOW as SAVED_SECRETS, entryIn, recordTrigger, removeCheck,
} from './saved-secrets.mjs';
import { GuideError, offersIn } from './operator-guide.mjs';
import { leftoverReferences, stateOf } from './leftover-references.mjs';
import { checkStamp, joinAdditions } from './rule-areas.js';
import { projectToday } from './today.js';
import { SKELETON, adoptionFindings, settingsOf } from './user-docs.mjs';
import {
  LEGACY_LOG, VERIFICATION_DIR, entryFileName, splitLog,
} from './verification.js';
import { mayGoStraightToMain } from './pipeline.mjs';
import { KEY as UPLOADS, SETTINGS as PROJECT_SETTINGS, recordFirst, shownStep, unreadText } from './workflow-uploads.mjs';
import { SECRETS_LIST, SecretsError, fillBlocks, readSecrets } from './stage-secrets.mjs';

const tropis = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export class Refusal extends Error {
  constructor(message, kind) {
    super(message);
    if (kind !== undefined) this.kind = kind;
  }
}
const refuse = (message, kind) => {
  throw new Refusal(`take-version: ${message}`, kind);
};

// How long any one child may run before it is killed: TROPIS_STEP_TIMEOUT_MS when that is
// a positive integer, five minutes otherwise.
const stepLimit = () => {
  const given = process.env.TROPIS_STEP_TIMEOUT_MS;
  return /^[1-9]\d*$/.test(given ?? '') ? Number(given) : 300000;
};

/**
 * Runs a child to completion and returns what `spawnSync` does. A child that outlives the
 * limit is killed and the run refuses, naming `step` (default: the command and its first
 * argument), so a hung child ends the run with a message instead of blocking it.
 * `check-version.mjs` uses this too.
 */
export function run(command, args, options = {}, step = `${command} ${args[0] ?? ''}`.trim()) {
  const limit = stepLimit();
  const result = spawnSync(command, args, {
    encoding: 'utf8', maxBuffer: 1 << 28, timeout: limit, killSignal: 'SIGKILL', ...options,
  });
  if (result.error?.code === 'ETIMEDOUT') {
    refuse(`${step} did not finish within ${limit / 1000} s and was stopped.`);
  }
  return result;
}

const git = (cwd, ...args) => run('git', ['-C', cwd, ...args]);
const abs = (root, rel) => join(root, ...rel.split('/'));

/** Where this framework came from: the checkout's origin, or its path when it has none. */
function checkoutSource(root) {
  const remote = git(root, 'remote', 'get-url', 'origin');
  const url = remote.status === 0 ? remote.stdout.trim() : '';
  return url || realpathSync(root);
}

function readText(path) {
  try {
    return statSync(path).isFile() ? readFileSync(path, 'utf8') : null;
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  }
}

function writeText(path, text, modeFrom) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  if (modeFrom) chmodSync(path, statSync(modeFrom).mode & 0o777);
}

const readJson = (path, label) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    if (e instanceof SyntaxError) refuse(`${label} is not valid JSON: ${e.message}`);
    throw e;
  }
};

/**
 * Held versions with a suffix after the numbers (a describe string) sort after their
 * numbers and before the next release: the fourth element is 1 for a suffix.
 * @returns {number[] | null}
 */
export function parseVersion(version) {
  if (typeof version !== 'string') return null;
  const m = /^v(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), version.length > m[0].length ? 1 : 0];
}

function newer(target, held) {
  for (let i = 0; i < 4; i += 1) {
    if (target[i] !== held[i]) return target[i] > held[i];
  }
  return false;
}

export const breaking = (target, held) => (held[0] === 0
  ? target[0] > 0 || target[1] > held[1]
  : target[0] > held[0]);

function parseArgs(argv) {
  let project = null;
  let from = null;
  let acceptBreaking = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--accept-breaking') acceptBreaking = true;
    else if (arg === '--from') {
      from = argv[i + 1];
      i += 1;
      if (from === undefined) refuse('--from needs a version: --from vX.Y.Z.');
    } else if (arg.startsWith('--')) refuse(`unknown option ${arg}.`);
    else if (project === null) project = arg;
    else refuse(`unexpected argument ${arg}.`);
  }
  if (project === null) {
    refuse('usage: node scripts/take-version.mjs <project-root> [--from <version>] [--accept-breaking]');
  }
  return { project: resolve(project), from, acceptBreaking };
}

/** `git archive <version>` of this checkout, extracted and set up as a project named `name`. */
function buildVersion(version, tmp, label, name) {
  const src = join(tmp, label, 'src');
  mkdirSync(src, { recursive: true });
  // Through a file, not a pipe: tar once waited on its input after git archive had exited.
  const tarball = join(tmp, label, 'version.tar');
  const archive = run('git', ['-C', tropis, 'archive', '--format=tar', '-o', tarball, version], {}, `reading ${version}`);
  if (archive.status !== 0) refuse(`cannot read ${version} from ${tropis}: ${String(archive.stderr).trim()}`);
  const untar = run('tar', ['-x', '-f', tarball, '-C', src], {}, `unpacking ${version}`);
  if (untar.status !== 0) refuse(`cannot unpack ${version}: ${String(untar.stderr).trim()}`);
  const out = join(tmp, label, 'out', name);
  mkdirSync(out, { recursive: true });
  const init = git(out, 'init', '-q');
  if (init.status !== 0) refuse(`cannot prepare a scratch repository: ${init.stderr.trim()}`);
  const setup = run('bash', [join(src, 'scripts/set-up-project.sh'), out]);
  if (setup.status !== 0) refuse(`setting ${version} up in scratch failed: ${(setup.stderr || setup.stdout).trim()}`);
  return out;
}

const sameJson = (a, b) => {
  const canon = (v) => {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
    }
    return v;
  };
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
};

/** File names of hooks the baseline or the new version shipped. */
function shippedHookNames(paths) {
  const names = new Set();
  for (const rel of paths) {
    const match = /^\.tropis\/hooks\/([^/]+)$/.exec(rel);
    if (match) names.add(match[1]);
  }
  return names;
}

/**
 * A hook is shipped when its command names a hook file the baseline or the new version
 * shipped. A script the framework never shipped is the project's own.
 */
function isShippedHook(hook, names) {
  if (typeof hook?.command !== 'string') return false;
  for (const name of names) {
    if (hook.command.includes(`.tropis/hooks/${name}`)) return true;
  }
  return false;
}

/** The project's settings with its shipped hooks replaced by the new version's. */
function mergeSettings(projectSettings, nextSettings, names) {
  const result = { ...projectSettings };
  const hooks = {};
  for (const [event, groups] of Object.entries(projectSettings.hooks ?? {})) {
    const kept = [];
    for (const group of groups) {
      const own = (group.hooks ?? []).filter((h) => !isShippedHook(h, names));
      const removed = (group.hooks ?? []).length - own.length;
      if (removed > 0 && own.length === 0) continue;
      kept.push(removed > 0 ? { ...group, hooks: own } : group);
    }
    if (kept.length > 0 || groups.length === 0) hooks[event] = kept;
  }
  for (const [event, groups] of Object.entries(nextSettings.hooks ?? {})) {
    hooks[event] ??= [];
    for (const group of groups) {
      const { hooks: shipped, ...rest } = group;
      const match = hooks[event].find((g) => {
        const { hooks: _own, ...other } = g;
        return sameJson(other, rest);
      });
      if (match) match.hooks = [...(match.hooks ?? []), ...shipped];
      else hooks[event].push(group);
    }
  }
  if (Object.keys(hooks).length > 0 || 'hooks' in projectSettings) result.hooks = hooks;
  return result;
}

/** One key per line with string arrays inline: the layout the template has. */
function areasText(areas) {
  const lines = Object.entries(areas).map(([key, value]) => {
    const text = Array.isArray(value) && value.every((v) => typeof v === 'string')
      ? `[${value.map((v) => JSON.stringify(v)).join(', ')}]`
      : JSON.stringify(value, null, 2).replace(/\n/g, '\n  ');
    return `  ${JSON.stringify(key)}: ${text}`;
  });
  return `{\n${lines.join(',\n')}\n}\n`;
}

/** A pattern line's path without its leading slash, and its attributes. */
function patternOf(line) {
  const [pattern = '', ...attributes] = line.trim().split(/\s+/);
  return { path: pattern.replace(/^\//, ''), attributes };
}

/** The ignore lines that must lose to a project's own `!` line, as setup's `prepend_once` writes them. */
const IGNORED_FIRST = ['.env', '.env.*'];

/**
 * The project's text with the lines of `nextText` it lacks appended, or put first for one of
 * IGNORED_FIRST: in an ignore file the last match wins, and the project's own must. A line with a leading
 * slash and the same line without one count as the same line, but not for IGNORED_FIRST,
 * where the project's /.env covers no .env deeper in it. With `attributes`, an
 * export-ignore line is also skipped when the project has any line for that path that
 * sets, unsets (-export-ignore) or unspecifies (!export-ignore) the attribute: a later
 * line wins, so appending would undo a path the project keeps in its exports.
 */
export function appendMissingLines(projectText, nextText, { attributes = false } = {}) {
  const lines = (projectText ?? '').split('\n');
  const unanchored = (line) => line.replace(/^\//, '');
  const have = new Set(lines.map(unanchored));
  const decided = new Set(attributes
    ? lines.map(patternOf)
      .filter(({ attributes: a }) => a.some((attr) => /^[-!]?export-ignore$/.test(attr)))
      .map(({ path }) => path)
    : []);
  const missing = [];
  for (const line of nextText.split('\n')) {
    const held = !attributes && IGNORED_FIRST.includes(line) ? lines.includes(line) : have.has(unanchored(line));
    if (line === '' || held || missing.includes(line)) continue;
    if (attributes) {
      const { path, attributes: a } = patternOf(line);
      if (a.includes('export-ignore') && decided.has(path)) continue;
    }
    missing.push(line);
  }
  if (missing.length === 0) return projectText;
  const first = attributes ? [] : missing.filter((line) => IGNORED_FIRST.includes(line));
  const last = missing.filter((line) => !first.includes(line));
  const base = `${first.map((line) => `${line}\n`).join('')}${projectText ?? ''}`;
  if (last.length === 0) return base;
  const lead = base !== '' && !base.endsWith('\n') ? '\n' : '';
  return `${base}${lead}${last.join('\n')}\n`;
}

/**
 * The name the project was set up under. Setup names the framework package
 * `<slug>-framework` after the folder it ran in, so the slug is read back from that
 * package, and an update run in a worktree or a renamed folder builds its scratch copies
 * under the same name. The folder's name when the package is missing or names nothing.
 */
function setupName(project, folder) {
  let name = '';
  try {
    name = String(JSON.parse(readFileSync(join(project, folder, 'package.json'), 'utf8')).name ?? '');
  } catch {
    name = '';
  }
  const slug = name.replace(/-framework$/, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug || basename(project);
}

export function takeVersion({ project, from = null, acceptBreaking = false, packages = join(resolve(project), '.tropis') }) {
  project = resolve(project);

  const exact = git(tropis, 'describe', '--tags', '--exact-match', 'HEAD');
  if (exact.status !== 0) {
    const where = git(tropis, 'describe', '--tags', '--always');
    const label = where.status === 0 ? where.stdout.trim() : 'not a git checkout';
    refuse(`check out a release tag first (git checkout vX.Y.Z); this checkout is ${label}.`);
  }
  const target = exact.stdout.trim();

  const top = git(project, 'rev-parse', '--show-toplevel');
  let isRoot = false;
  if (top.status === 0) {
    try {
      isRoot = realpathSync(top.stdout.trim()) === realpathSync(project);
    } catch {
      isRoot = false;
    }
  }
  if (!isRoot) refuse(`${project} is not the root of a git repository.`);

  if (git(project, 'status', '--porcelain').stdout.trim() !== '') {
    refuse(`${project} has uncommitted changes. Commit or stash them first; git is this command's backup.`);
  }

  const hasTropis = existsSync(join(project, '.tropis'));
  if (existsSync(join(project, '.framework'))) {
    refuse(`${project} holds the framework in .framework/, a layout this release no longer takes. Remove .framework/, commit, and set the project up again with scripts/set-up-project.sh.`);
  }
  if (!hasTropis) {
    refuse(`${project} has no .tropis/. Set it up with scripts/set-up-project.sh first.`);
  }

  const recordPath = join(project, '.tropis', 'installed.json');
  const record = existsSync(recordPath) ? readJson(recordPath, `${project}/.tropis/installed.json`) : null;
  let held;
  let heldParts = parseVersion(record?.version);
  const fromRecord = heldParts !== null;
  if (fromRecord) {
    held = record.version;
  } else {
    if (from === null) {
      refuse(record === null
        ? `${project} has no .tropis/installed.json. Say which version it holds: --from vX.Y.Z.`
        : `${project}'s .tropis/installed.json holds no usable version (${JSON.stringify(record.version)}). Say which version it holds: --from vX.Y.Z.`);
    }
    heldParts = parseVersion(from);
    if (!heldParts) refuse(`--from ${from} is not a version like vX.Y.Z.`);
    held = from;
  }
  const targetParts = parseVersion(target);
  if (!targetParts) refuse(`${target} is not a version like vX.Y.Z.`);
  const targetBreaks = breaking(targetParts, heldParts);
  if (!newer(targetParts, heldParts)) {
    refuse(`${project} already holds ${held}; ${target} is not newer.`, 'not-newer');
  }
  if (targetBreaks && !acceptBreaking) {
    refuse(`${target} is a breaking release for a project on ${held}. Read its section in RELEASES.md, then run again with --accept-breaking.`);
  }

  const projectSettingsPath = join(project, '.claude/settings.json');
  const projectSettings = existsSync(projectSettingsPath)
    ? readJson(projectSettingsPath, `${project}/.claude/settings.json`)
    : {};
  const areasPath = join(project, '.claude/rule-areas.json');
  const projectAreas = existsSync(areasPath) ? readJson(areasPath, `${project}/.claude/rule-areas.json`) : null;

  const move = settingsToMove(project);
  // The settings as they will stand after the take: the moved file's keys included.
  const settingsText = move.settings !== null
    ? JSON.stringify(move.settings)
    : readText(join(project, '.tropis/project.json'));
  const userDocs = settingsOf(settingsText);
  if (userDocs.error) refuse(userDocs.error);
  const isPublic = JSON.parse(settingsText ?? '{}')?.public === true;

  let secrets;
  try {
    secrets = readSecrets(project);
  } catch (e) {
    if (e instanceof SecretsError) refuse(`${e.message}. Correct it first: the take fills the workflows from it.`);
    throw e;
  }

  const tmp = mkdtempSync(join(tmpdir(), 'take-version-'));
  try {
    const name = setupName(project, '.tropis');
    const baseline = fromRecord
      ? record.files
      : recordOf(buildVersion(from, tmp, 'from', name), 'scratch').files;
    const next = buildVersion(target, tmp, 'to', name);
    const nextFiles = recordOf(next, target).files;
    // The day the project got the test replay: kept once recorded, set by the take that
    // brings replay-tests.mjs to a project without it (the review-record check reads it).
    const replayPath = '.tropis/scripts/replay-tests.mjs';
    const keptDay = /^\d{4}-\d{2}-\d{2}$/.test(record?.replayFrom ?? '') ? record.replayFrom : null;
    const replayDayNew = keptDay === null && replayPath in nextFiles && !(replayPath in baseline);
    const replayDay = keptDay ?? (replayDayNew ? projectToday(project) : null);
    const applied = apply({
      project, target, held, fromRecord, baseline, next, nextFiles, projectSettings,
      projectAreas, move, userDocsOff: userDocs.off, replayDay, replayDayNew, secrets, packages, isPublic,
    });
    return {
      status: applied.status,
      text: applied.text,
      held,
      target,
      breaking: targetBreaks,
      result: applied.result,
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * What the update moves from `.claude/` into `.tropis/`: the project's own settings and
 * worktree setup, which releases before FW-045 kept under `.claude/`. Refuses, before
 * anything is written, when the old and new files disagree or are not what they should be.
 * @returns {{ settings: object | null, setup: boolean }} `settings` is the merged object,
 *   the new file's keys first; null when there is no old file.
 */
function settingsToMove(project) {
  const oldPath = join(project, '.claude/project.json');
  const currentPath = join(project, '.tropis/project.json');
  let settings = null;
  if (existsSync(oldPath)) {
    const objectAt = (path, label) => {
      const value = readJson(path, label);
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        refuse(`${label} is not a JSON object. Fix it, commit, and run the update again.`);
      }
      return value;
    };
    const old = objectAt(oldPath, `${project}/.claude/project.json`);
    const current = existsSync(currentPath) ? objectAt(currentPath, `${project}/.tropis/project.json`) : {};
    const clash = Object.keys(old).find((k) => k in current && JSON.stringify(old[k]) !== JSON.stringify(current[k]));
    if (clash !== undefined) {
      refuse(`${project}/.claude/project.json and ${project}/.tropis/project.json both set "${clash}", differently. Keep one value in .tropis/project.json, delete the key from .claude/project.json, commit, and run the update again.`);
    }
    settings = { ...current };
    for (const [k, v] of Object.entries(old)) if (!(k in current)) settings[k] = v;
  }
  const oldSetup = join(project, '.claude/worktree-setup.txt');
  const currentSetup = join(project, '.tropis/worktree-setup.txt');
  if (existsSync(oldSetup) && existsSync(currentSetup) && readText(oldSetup) !== readText(currentSetup)) {
    refuse(`${project}/.claude/worktree-setup.txt and ${project}/.tropis/worktree-setup.txt both exist, with different commands. Keep the one you want in .tropis/worktree-setup.txt, delete the other, commit, and run the update again.`);
  }
  return { settings, setup: existsSync(oldSetup) };
}

/** True when CLAUDE.md is the single line `@AGENTS.md`, with or without one trailing newline. */
function isEntryPointer(text) {
  if (text === null) return false;
  const stripped = text.endsWith('\n') ? text.slice(0, -1) : text;
  return stripped === '@AGENTS.md';
}

/**
 * Leaves `path` a regular file or nothing, so no write below goes through a link: a
 * symlink that leads to a file becomes a regular file holding that file's text, and one
 * that leads nowhere — missing target or a cycle — is removed. A link to anything else
 * is left alone. Returns the line to report, or null when nothing changed.
 * @param {string} path
 * @param {string} name
 */
function unlinkEntryFile(path, name) {
  let link;
  try {
    link = lstatSync(path);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  if (!link.isSymbolicLink()) return null;
  let target;
  try {
    target = statSync(path);
  } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ELOOP' && e.code !== 'ENOTDIR') throw e;
    unlinkSync(path);
    return `Removed the dangling symlink ${name}.`;
  }
  if (!target.isFile()) return null;
  const text = readFileSync(path, 'utf8');
  unlinkSync(path);
  writeFileSync(path, text);
  return `Replaced the symlink ${name} with a regular file holding the text it pointed at.`;
}

/**
 * The entry pair is the project's own text, not a shipped file. An update points
 * CLAUDE.md at AGENTS.md when the two are identical or one is missing, and changes
 * neither when they differ — which lines win is the developer's call. A symlinked entry
 * file is first made a regular file (or removed when it leads nowhere), and the report says so.
 * @param {string} project
 */
function entryFiles(project) {
  const claudePath = join(project, 'CLAUDE.md');
  const agentsPath = join(project, 'AGENTS.md');
  const reports = [];
  for (const [path, name] of [[claudePath, 'CLAUDE.md'], [agentsPath, 'AGENTS.md']]) {
    const line = unlinkEntryFile(path, name);
    if (line) reports.push(line);
  }
  const claude = readText(claudePath);
  const agents = readText(agentsPath);
  const pointer = '@AGENTS.md\n';

  if (isEntryPointer(claude)) return { reports };
  if (claude !== null && agents !== null && claude === agents) {
    writeText(claudePath, pointer);
    return { reports: [...reports, 'Pointed CLAUDE.md at AGENTS.md, which keeps the entry instructions.'] };
  }
  if (claude !== null && agents === null) {
    writeText(agentsPath, claude);
    writeText(claudePath, pointer);
    return { reports: [...reports, 'Moved the entry instructions from CLAUDE.md to AGENTS.md, and pointed CLAUDE.md at it.'] };
  }
  if (claude === null && agents !== null) {
    writeText(claudePath, pointer);
    return { reports: [...reports, 'Wrote CLAUDE.md as the single line @AGENTS.md.'] };
  }
  if (claude === null) return { reports };

  const diff = run(
    'git',
    ['diff', '--no-index', '--no-color', '-U0', '--', 'AGENTS.md', 'CLAUDE.md'],
    { cwd: project },
  );
  // Shipped files are already written by now, so a failed diff is reported, not refused.
  const lines = diff.status === 1
    ? diff.stdout.split('\n').filter(
      (line) => line !== '' && !line.startsWith('diff --git ') && !line.startsWith('index '),
    )
    : [`(could not list them: ${(diff.stderr || '').trim() || diff.error?.message || `git diff exited ${diff.status}`})`];
  const decision = [
    "CLAUDE.md and AGENTS.md differ, so neither was changed. Merge CLAUDE.md's lines",
    '  into AGENTS.md, then make CLAUDE.md the single line @AGENTS.md. The lines that differ:',
    ...lines.map((line) => `    ${line}`),
  ].join('\n');
  return { reports, decision };
}

const SETTINGS = 'userDocs.off in .tropis/project.json';

/** A catalog id from a path: lower-cased, each run outside a-z0-9 one `-`, trimmed. */
const slugOf = (path) => path.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** One backlog item as the catalog's YAML, `value` as a JSON string so no `: ` breaks it. */
function catalogItem(id, title, value, today, brings = 'versioned user documentation') {
  return [
    `# Filed by /update on ${today}, taking the Tropis release that brings`,
    `# ${brings}. "migration" in ${SETTINGS} stops it.`,
    `- id: ${id}`,
    `  title: ${title}`,
    '  status: idea',
    `  value: ${JSON.stringify(value)}`,
    '  acceptanceCriteria: []',
    '  type: chore',
    '  layer: product',
    '  modules: []',
    '  refs: []',
    '',
  ].join('\n');
}

/**
 * Appends to feature-catalog.yaml each item, the arguments of `catalogItem` without the
 * day, whose id the catalog lacks. Returns the ids it appended.
 */
function fileItems(project, items) {
  const catalogPath = join(project, 'feature-catalog.yaml');
  const catalog = readText(catalogPath) ?? '';
  const have = new Set([...catalog.matchAll(/^- id: *(\S+)/gm)].map((m) => m[1]));
  const today = new Date().toISOString().slice(0, 10);
  const filed = items.filter(([id]) => !have.has(id));
  if (filed.length) {
    const lead = catalog === '' ? '' : `${catalog.endsWith('\n') ? '' : '\n'}\n`;
    appendFileSync(catalogPath, `${lead}${filed.map(([id, title, value, brings]) => catalogItem(id, title, value, today, brings)).join('\n')}`);
  }
  return filed.map(([id]) => id);
}

const SEARCH_REVIEW = 'user-docs-are-reviewed-for-search';

/**
 * Run on the take that brings user-docs-search.mjs, and only then, in a project that had
 * docs/user/ before it: files one item to review the whole documentation against the
 * guidance on search, which until then reaches only the pages a plan touches. Returns the
 * report's lines.
 * @param {string} project
 * @param {string[]} off The names in userDocs.off.
 */
function askForSearchReview(project, off) {
  if (off.includes('all')) return [];
  if (off.includes('migration')) return [`filed no item to review docs/user/ for search: "migration" is in ${SETTINGS}.`];
  const filed = fileItems(project, [[SEARCH_REVIEW,
    'Review the whole user documentation for being found by search',
    "Many people first find a product through its published documentation. Tropis now has guidance on being found by search, at the end of .tropis/rules/user-docs.md, and an agent gets it with each page it changes, so pages nobody changes are never held to it. Every page of docs/user/, in each language, is reviewed against it once: `node .tropis/scripts/user-docs.mjs check` names what a check can see, and the guidance's last point says what to read each page for.",
    'guidance on being found by search']]);
  return filed.length ? [`filed in feature-catalog.yaml: ${filed.join(', ')}`]
    : [`filed no item to review docs/user/ for search: feature-catalog.yaml already holds ${SEARCH_REVIEW}.`];
}

/**
 * Run on the take that brings user-docs.mjs, and only then, so a project that removed
 * docs/user/ or kept another delivery path on purpose is not asked again. Writes the
 * skeleton from this checkout's templates/user-docs/ where docs/user/ is absent, and
 * appends to feature-catalog.yaml an item per finding of `adoptionFindings` whose id the
 * catalog lacks. Returns the report's lines.
 * @param {string} project
 * @param {string[]} off The names in userDocs.off.
 */
function adoptUserDocs(project, off) {
  if (off.includes('all')) {
    return [`the user documentation is off ("all" in ${SETTINGS}): no docs/user/ and no backlog items.`];
  }
  const lines = [];
  const docsDir = join(project, 'docs/user');
  if (existsSync(docsDir)) {
    lines.push('docs/user/ already exists, so it was left as it is.');
  } else {
    const wrote = [];
    for (const { name, path } of SKELETON) {
      if (off.includes(name)) continue;
      cpSync(join(tropis, 'templates/user-docs', path), join(docsDir, path), { recursive: true });
      wrote.push(path === 'guides' ? 'guides/' : path);
    }
    lines.push(`wrote the docs/user/ skeleton: ${wrote.join(', ')}`);
    const sectionsOff = SKELETON.filter((p) => off.includes(p.name)).map((p) => p.name);
    if (sectionsOff.length) lines.push(`sections off, not written: ${sectionsOff.join(', ')}`);
  }
  if (off.includes('migration')) {
    lines.push(`filed no backlog items: "migration" is in ${SETTINGS}.`);
  } else {
    const { docs, paths } = adoptionFindings(project);
    const items = [];
    if (docs.length) {
      items.push(['user-docs-move-into-docs-user',
        "Move the product's existing user documentation into docs/user",
        `The product's user documentation is published from docs/user/ alone, one build per version. This project already has pages for its users elsewhere: ${docs.join(', ')}. Each page for the product's users moves into the section of docs/user/ that carries it, so one build publishes it per version, and any such page this list missed moves too.`]);
    }
    for (const path of paths) {
      items.push([`user-docs-retire-${slugOf(path)}`,
        `Retire ${path} as a way to deliver user documentation`,
        `Only docs/user/ publishes the product's user documentation. ${path} builds or publishes documentation another way. Once its pages are in docs/user/, it is removed, or this item says why it stays.`]);
    }
    const filed = fileItems(project, items);
    if (filed.length) {
      lines.push(`filed in feature-catalog.yaml: ${filed.join(', ')}`);
    } else if (items.length) {
      lines.push('filed no backlog items: feature-catalog.yaml already holds each one.');
    } else {
      lines.push('found no user documentation to move and no other way of delivering it: filed no backlog items.');
    }
  }
  if (off.length) lines.push(`off (${SETTINGS}): ${off.join(', ')}`);
  return lines;
}

/**
 * The report's lines for the take's fill-in notes (`carryFillIns`, each with its `rel`),
 * one string per line. A fill-in whose text the new version no longer holds is followed
 * by that text, each line indented four spaces. `check-version.mjs` prints the same.
 * @param {{ rel: string, kind: string }[]} fillIns
 * @returns {string[]}
 */
export function fillInLines(fillIns) {
  const out = [];
  for (const n of fillIns) {
    if (n.kind === 'renamed') out.push(`${n.rel}: ${n.name} was ${n.from}; your text was carried`);
    else if (n.kind === 'purpose') {
      out.push(`${n.rel}: ${n.name} now asks for: ${n.now} (was: ${n.was}). Check that your text still answers it.`);
    } else if (n.kind === 'new') out.push(`${n.rel}: ${n.name} is new and holds the shipped text — ${n.purpose}`);
    else if (n.kind === 'moved') {
      out.push(`${n.rel}: ${n.from === 'the block' ? n.from : `"${n.from}"`} moved into ${n.name}`);
    } else if (n.kind === 'removed') {
      out.push(`${n.rel}: ${n.name} is no longer a fill-in; your text is not in the new version:`);
      out.push(...n.lines.map((l) => `    ${l}`));
    } else if (n.kind === 'unplaced') {
      out.push(`${n.rel}: not placed in any fill-in; your text is not in the new version:`);
      out.push(...n.lines.map((l) => `    ${l}`));
    }
  }
  return out;
}

/** `text` with `change` applied to each project-owned block's lines and nothing else. */
const inBlocks = (text, change) => carryBlocks(
  blocks(text).map((inner) => ['<!-- project-owned: begin -->', ...inner.map(change), '<!-- project-owned: end -->'].join('\n')).join('\n'),
  text,
).text;

/**
 * After the log has moved: the backticked old log path becomes the folder in the text
 * the project owns, so its own framework check does not name a file the move deleted.
 * A command's fill-ins are the project's; each rule addition and AGENTS.md is
 * the project's whole. Returns one report line per file changed.
 */
function pointLogAtFolder(project) {
  const from = `\`${LEGACY_LOG}\``;
  const to = `\`${VERIFICATION_DIR}/\``;
  const swap = (t) => t.split(from).join(to);
  const lines = [];
  const rewrite = (rel, change) => {
    const file = join(project, rel);
    if (!existsSync(file)) return;
    const before = readFileSync(file, 'utf8');
    const after = change(before);
    if (after === before) return;
    writeFileSync(file, after);
    lines.push(`${LEGACY_LOG} → ${VERIFICATION_DIR}/ in ${rel}`);
  };
  const commands = join(project, '.claude/commands');
  if (existsSync(commands)) {
    for (const f of readdirSync(commands).filter((n) => n.endsWith('.md')).sort()) {
      rewrite(`.claude/commands/${f}`, (t) => inBlocks(t, swap));
    }
  }
  const additions = join(project, '.claude/rule-additions');
  if (existsSync(additions)) {
    for (const f of readdirSync(additions).filter((n) => n.endsWith('.md')).sort()) {
      rewrite(`.claude/rule-additions/${f}`, swap);
    }
  }
  rewrite('AGENTS.md', swap);
  return lines;
}

const STRATEGY_PAGE = 'docs/playbooks/test-strategy.md';
const SHIP_LINE_START = '- **An item ships only';
const SHIP_LINE_MARK = 'An item ships only with every acceptance criterion';

/**
 * The take that brings criteria-covered.mjs adds the strategy template's principle that
 * an item ships only with every criterion covered or explained to the project's own test
 * strategy page (FW-136): after the last line of its `## Principles` section, unless the
 * page already says it. Once only, so a developer who removes it is not overruled.
 * Returns `{ lines, decision }` for the report.
 */
function addShipLine(project, next) {
  const page = readText(join(project, STRATEGY_PAGE));
  if (page === null || page.includes(SHIP_LINE_MARK)) return { lines: [], decision: null };
  const template = readText(join(next, '.tropis/templates/test-strategy.md')) ?? '';
  const tLines = template.split('\n');
  const at = tLines.findIndex((l) => l.startsWith(SHIP_LINE_START));
  if (at < 0) return { lines: [], decision: null };
  let end = at + 1;
  while (end < tLines.length && tLines[end].startsWith('  ')) end += 1;
  const bullet = tLines.slice(at, end);
  const title = /\*\*(.+?)\*\*/.exec(bullet[0])?.[1] ?? SHIP_LINE_MARK;
  const lines = page.split('\n');
  const heading = lines.findIndex((l) => l.trim() === '## Principles');
  if (heading < 0) {
    return {
      lines: [],
      decision: `${STRATEGY_PAGE} has no Principles section: add the line "${title}" where your principles are, as .tropis/templates/test-strategy.md words it`,
    };
  }
  let nextHeading = lines.findIndex((l, i) => i > heading && l.startsWith('## '));
  if (nextHeading < 0) nextHeading = lines.length;
  let last = nextHeading - 1;
  while (last > heading && lines[last].trim() === '') last -= 1;
  lines.splice(last + 1, 0, ...bullet);
  writeFileSync(join(project, STRATEGY_PAGE), lines.join('\n'));
  return { lines: [`added "${title}" to ${STRATEGY_PAGE}, under Principles`], decision: null };
}

/**
 * Marks the first secrets' names as not a password in `.tropis/project.json`, keeping
 * every other setting, unless the project already lists names there or holds something
 * under `evidence` that is no object. Returns the lines for the report.
 */
function markFirstNames(project) {
  const path = join(project, '.tropis/project.json');
  const settings = JSON.parse(readText(path) ?? '{}');
  const evidence = settings.evidence ?? {};
  if (typeof evidence !== 'object' || Array.isArray(evidence) || evidence.notPasswords !== undefined) return [];
  writeFileSync(path, `${JSON.stringify({ ...settings, evidence: { ...evidence, notPasswords: FIRST_NOT_PASSWORDS } }, null, 2)}\n`);
  return [`marked secrets named ${FIRST_NOT_PASSWORDS.join(', ')} as not a password, in .tropis/project.json: the search of test evidence ignores their values. Remove an ending that names a password in this project, and add the names of others that are none`];
}

/**
 * Records what starts the saved secrets check, which every project that has its workflow
 * owes the framework checks. Returns the report's lines, and what is left to a person.
 */
function recordSavedSecrets(project, next) {
  const template = readText(join(next, '.tropis/templates/workflow-triggers.yaml'));
  if (template === null) return { lines: [], decision: null };
  const done = recordTrigger(project, template);
  if (done === 'added') {
    return {
      lines: ['added the entry of .github/workflows/tropis-saved-secrets.yml, which starts by itself on every pull request, to .github/workflow-triggers.yaml'],
      decision: null,
    };
  }
  return {
    lines: [],
    decision: done === 'cannot'
      ? `.github/workflow-triggers.yaml has a shape this cannot add to, and the framework checks fail until its list holds this entry:\n${entryIn(template).trimEnd()}`
      : null,
  };
}

const SAVED_SECRETS_PATH = `.github/workflows/${SAVED_SECRETS}`;

/**
 * Takes the saved secrets check out of a public project, where GitHub blocks the event that
 * starts it and its script compares nothing. A workflow the project edited is kept. Returns
 * whether the take has nothing more to do with the workflow, the report's lines, and what is
 * left to a person.
 */
function dropSavedSecrets(project, baseline, nextFiles) {
  const text = readText(join(project, SAVED_SECRETS_PATH));
  const shipped = [baseline[SAVED_SECRETS_PATH], nextFiles[SAVED_SECRETS_PATH]];
  const why = 'GitHub blocks the event that starts it in a public repository';
  if (text !== null && !shipped.includes(fingerprint(text))) {
    return {
      dropped: false,
      lines: [],
      decision: `${SAVED_SECRETS_PATH} — kept because you changed it, but ${why}. To take it and its entry out: node .tropis/scripts/saved-secrets.mjs remove`,
    };
  }
  const { workflow, entry } = removeCheck(project);
  const done = [...(workflow ? [SAVED_SECRETS_PATH] : []), ...(entry === 'removed' ? ['its entry in .github/workflow-triggers.yaml'] : [])];
  return {
    dropped: true,
    lines: done.length > 0 ? [`removed ${done.join(' and ')}: ${why}`, NOT_REQUIRED] : [],
    decision: entry === 'cannot' ? BY_HAND : null,
  };
}

const UPLOADS_SCRIPT = '.tropis/scripts/workflow-uploads.mjs';

/**
 * Records the uploads of the project's own workflows as they stand, for the check this take
 * brings. `packages` is the folder that holds the project's `node_modules`. Returns the
 * report's lines, and the Next lines where no `yaml` package could be loaded.
 */
function recordUploads(project, packages, version) {
  let YAML;
  try {
    YAML = createRequire(join(packages, 'package.json'))('yaml');
  } catch {
    return {
      lines: [],
      next: [
        `  node ${UPLOADS_SCRIPT} record`,
        "    Once the packages are installed. The framework's packages were not there for the take,",
        "    so it could not read which steps of this project's own workflows upload files. This",
        `    records them in ${PROJECT_SETTINGS}; without it the checks fail on each.`,
      ],
    };
  }
  const recorded = recordFirst(project, YAML, `there before ${version} brought this check; nobody has looked at it yet`);
  if (recorded === null) return { lines: [], next: [] };
  const { steps, unread } = recorded;
  if (steps.length === 0) return { lines: unread.map(unreadText), next: [] };
  return {
    lines: [
      ...unread.map(unreadText),
      ...steps.map(shownStep),
      `Each is recorded under "${UPLOADS}" in ${PROJECT_SETTINGS}, so the checks pass. Look at what its files can hold: write your own reason for one that is right, and take out the step and its entry for one that is not`,
    ],
    next: [],
  };
}

/** `record` with `replayFrom` between `source` (or `version`) and `files`; unchanged for no day. */
function withReplayFrom(record, day) {
  if (day === null) return record;
  const { version, source, files } = record;
  return { version, ...(source === undefined ? {} : { source }), replayFrom: day, files };
}

const MARKDOWN_BOARD = 'docs/backlog-board/BOARD.md';
const CURSOR_RULES = '.cursor/rules';

/**
 * Deletes the `.mdc` files directly under the project's `.cursor/rules/` that end in the
 * rule generator's hash line, then `.cursor/rules/` and `.cursor/` if that left them
 * empty. A file without the hash line was written by a person and stays. Returns how many
 * were deleted.
 * @param {string} project
 * @returns {number}
 */
function deleteGeneratedCursorRules(project) {
  const dir = join(project, CURSOR_RULES);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return 0;
  let count = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (!name.endsWith('.mdc') || !statSync(path).isFile()) continue;
    if (checkStamp(readFileSync(path, 'utf8')).generated) {
      rmSync(path);
      count += 1;
    }
  }
  for (const folder of [dir, dirname(dir)]) {
    if (readdirSync(folder).length === 0) rmSync(folder, { recursive: true });
  }
  return count;
}
const MODEL_PICKS = 'docs/model-picks.md';

const COMMIT_HOOK = '.tropis/hooks/framework-commit-check.sh';
const PROSE_LIST = 'pipeline/prose.txt';

/** The value of the `may_go_to_main='…'` line inside a project-owned block of `text`, or null. */
function hookListOf(text) {
  for (const inner of blocks(text)) {
    for (const line of inner) {
      const found = /^\s*may_go_to_main='(.*)'\s*$/.exec(line);
      if (found) return found[1];
    }
  }
  return null;
}

/**
 * The commit hook's old list as prose patterns. `value` has the shape `^(a|b|c)`; an
 * alternative of letters, digits, `_`, `-`, `/` and escaped dots ending in `$` is that
 * file, one ending in `/` that directory. Every other alternative is kept as written,
 * and a value without the `^( … )` shape is kept whole.
 * @param {string} value
 * @returns {{ patterns: string[], kept: string[] }}
 */
export function translateHookList(value) {
  const group = /^\^\((.*)\)$/.exec(value);
  if (!group) return { patterns: [], kept: [value] };
  const patterns = [];
  const kept = [];
  const plain = /^(?:[A-Za-z0-9_\-/]|\\\.)+$/;
  for (const alternative of group[1].split('|')) {
    if (alternative.endsWith('$') && plain.test(alternative.slice(0, -1)) && !alternative.slice(0, -1).endsWith('/')) {
      patterns.push(alternative.slice(0, -1).replace(/\\\./g, '.'));
    } else if (alternative.endsWith('/') && alternative.length > 1 && plain.test(alternative)) {
      patterns.push(alternative.replace(/\\\./g, '.'));
    } else {
      kept.push(alternative);
    }
  }
  return { patterns, kept };
}

/**
 * Which translated `patterns` `proseText` does not already let straight to main (`carry`),
 * and which prose lines of `proseText` are neither one of `patterns` nor under one of its
 * directories (`newlyLetThrough`), in the order each was given.
 * @param {string[]} patterns
 * @param {string | null} proseText
 * @returns {{ carry: string[], newlyLetThrough: string[] }}
 */
export function compareHookList(patterns, proseText) {
  const carry = patterns.filter((p) => !mayGoStraightToMain(p.replace(/\/$/, ''), proseText));
  const dirs = patterns.filter((p) => p.endsWith('/'));
  const newlyLetThrough = [];
  for (const raw of (proseText ?? '').split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('!') || line.startsWith('to-main:')) continue;
    if (patterns.includes(line) || dirs.some((d) => line.startsWith(d))) continue;
    newlyLetThrough.push(line);
  }
  return { carry, newlyLetThrough };
}

/**
 * Carries the commit hook's old list into pipeline/prose.txt. Returns the report's lines
 * and whether something needs a decision; null when the project's hook holds no list or
 * the release's hook still has a block.
 */
function carryHookList(project, hookText, nextHookText, version) {
  if (hookText === null || nextHookText === null || blocks(nextHookText).length > 0) return null;
  const value = hookListOf(hookText);
  if (value === null) return null;
  const { patterns, kept } = translateHookList(value);
  const prosePath = join(project, PROSE_LIST);
  const proseText = readText(prosePath);
  const { carry, newlyLetThrough } = compareHookList(patterns, proseText);
  if (carry.length > 0) {
    const carried = [
      `# Carried from the commit hook's own list by the update to ${version}.`,
      ...carry.map((p) => `to-main: ${p}`),
    ].join('\n');
    if (proseText === null) {
      mkdirSync(dirname(prosePath), { recursive: true });
      writeFileSync(prosePath, [
        '# The files this project counts as prose, one pattern per line.',
        '# The operator guide, .tropis/README.md, says how each kind of line is read.',
        '',
        carried,
        '',
      ].join('\n'));
    } else {
      const lead = proseText === '' || proseText.endsWith('\n') ? '' : '\n';
      writeFileSync(prosePath, `${proseText}${lead}\n${carried}\n`);
    }
  }
  const lines = [
    'The commit hook\'s own list is gone: the hook now reads pipeline/prose.txt and the pipeline\'s framework paths, and counts only on a main branch that is not gated.',
    ...carry.map((p) => `carried into pipeline/prose.txt as to-main: ${p}`),
    ...kept.map((k) => `could not be read as a pattern, and is not carried: ${k}`),
    ...(kept.length > 0 ? ['write it in pipeline/prose.txt as a pattern'] : []),
    ...newlyLetThrough.map((p) => `pipeline/prose.txt counts as prose, and the hook's list did not let through: ${p}`),
  ];
  if (carry.length === 0 && kept.length === 0 && newlyLetThrough.length === 0) {
    lines.push('It let through nothing that pipeline/prose.txt and the framework paths do not.');
  }
  const decision = kept.length > 0
    ? `${PROSE_LIST} — the commit hook's list held what could not be read as a pattern (Paths that may go straight to main); write it there as a pattern`
    : null;
  return { lines, decision };
}

/** A leftover reference as the report prints it, the document's line cut to 100 characters. */
export function leftoverLine({ file, line, names, text }) {
  const shown = text.length > 100 ? `${text.slice(0, 99)}…` : text;
  return `${file}:${line} — names ${names.join(', ')}, now gone: ${shown}`;
}

/** The Next lines that ask for the project's first list of secrets; none where it has one, or calls none of Tropis's workflows. */
function secretsLines(project) {
  if (existsSync(join(project, SECRETS_LIST))) return [];
  const folder = join(project, '.github/workflows');
  const calls = existsSync(folder) && readdirSync(folder)
    .some((name) => /\.ya?ml$/.test(name) && !name.startsWith('tropis-')
      && /(^|\/)(tropis|project)-(pipeline|staging|one-test|docs)\.yml/m.test(readFileSync(join(folder, name), 'utf8')));
  if (!calls) return [];
  return [
    '  node .tropis/scripts/stage-secrets.mjs propose --secrets <NAME,NAME>',
    '    Until this project has pipeline/secrets.txt, each of its pipeline scripts receives every',
    '    secret of the repository, and each run warns. This drafts the list from what the scripts',
    "    use and says what to ask. Give it the names of the repository's secrets (on GitHub,",
    "    gh api 'repos/{owner}/{repo}/actions/secrets?per_page=100' --jq '.secrets[].name', and",
    '    .../actions/organization-secrets for those of the organization), or leave --secrets out',
    '    when they cannot be read. Do what it says before committing.',
  ];
}

/** The Next lines that send the reader to the operator guide's offer; none when nothing is on offer. */
function guideLines(project) {
  const command = `  node .tropis/scripts/operator-guide.mjs --releases ${JSON.stringify(tropis)}`;
  let offers;
  try {
    offers = offersIn(project, tropis);
  } catch (e) {
    if (!(e instanceof GuideError)) throw e;
    return [command, `    .tropis/README.md could not be compared with the current operator guide: ${e.message}`, '    Put that right, then run this and do what it says.'];
  }
  if (offers.length === 0) return [];
  return [
    command,
    `    .tropis/README.md differs from the current operator guide in: ${offers.map((s) => s.name).join('; ')}.`,
    '    It says how to offer each section. Do what it says before committing, while that',
    '    Tropis checkout is still there.',
  ];
}

function apply(input) {
  const {
    project, target, held, fromRecord, baseline, next, nextFiles, projectSettings,
  } = input;
  const projectAreas = input.projectAreas ?? {};
  const move = input.move ?? { settings: null, setup: false };
  // Before the state is read: the operator guide goes on naming the workflow, rightly.
  const check = input.isPublic ? dropSavedSecrets(project, baseline, nextFiles) : null;
  const before = stateOf(project);
  const replaced = [];
  const added = [];
  const deleted = [];
  const newFiles = [];
  const blockMismatch = [];
  const fillIns = [];
  const removedByProject = [];
  const keptButGone = [];
  const alreadyNew = [];
  let packageChanged = false;
  let lockfileChanged = false;

  // The commit hook's old list, read before the loop replaces the hook.
  const hookList = COMMIT_HOOK in nextFiles
    ? carryHookList(project, readText(abs(project, COMMIT_HOOK)), readFileSync(abs(next, COMMIT_HOOK), 'utf8'), target)
    : null;

  // The project's text of each shipped rule the release drops, read before the loop deletes
  // any of them: a dropped rule the project edited or added to becomes its own rule below.
  const ruleTextPath = /^\.tropis\/rules\/[^/]+\.md$/;
  const droppedRuleText = {};
  for (const rel of Object.keys(baseline)) {
    if (ruleTextPath.test(rel) && !(rel in nextFiles)) {
      droppedRuleText[basename(rel, '.md')] = readText(abs(project, rel));
    }
  }

  const paths = [...new Set([...Object.keys(baseline), ...Object.keys(nextFiles)])].sort();
  for (const rel of paths) {
    if (rel === SAVED_SECRETS_PATH && check?.dropped) continue;
    const inB = rel in baseline;
    const inN = rel in nextFiles;
    const dest = abs(project, rel);
    const source = abs(next, rel);
    const projectText = readText(dest);
    // A workflow's blocks of secrets come from the project's list, never from the old text.
    const isWorkflow = rel.startsWith('.github/workflows/');
    const shipped = inN ? readFileSync(source, 'utf8') : null;
    const nextText = isWorkflow && shipped !== null ? fillBlocks(shipped, input.secrets ?? null) : shipped;
    const carry = () => (isWorkflow
      ? { text: nextText, mismatch: false, notes: [] }
      : carryFillIns(projectText, nextText));

    const writeNew = (text) => {
      writeText(`${dest}.new`, text, source);
      newFiles.push(rel);
      if (rel === '.tropis/package.json') packageChanged = true;
    };

    if (inB && inN) {
      if (projectText === null) {
        // A record lists what the project was given, so a missing file was removed by it.
        // A --from baseline lists only what that version ships: the project may never
        // have had the file, so it is written rather than left out.
        if (fromRecord) {
          removedByProject.push(rel);
        } else {
          writeText(dest, nextText, source);
          added.push(rel);
          if (rel === '.tropis/package.json') packageChanged = true;
        }
      } else if (fingerprint(projectText) === baseline[rel]) {
        const carried = carry();
        // No blocks means the fingerprint is the whole file, so a count change is the
        // new version adding its first block and there is nothing of the project's to
        // carry. A file that already has blocks may hold a fill-in the fingerprint
        // cannot see, and a count change is written beside it.
        // The commit hook's list was carried into pipeline/prose.txt above, so its block
        // needs no .new.
        if (carried.mismatch && blocks(projectText).length > 0 && !(rel === COMMIT_HOOK && hookList !== null)) {
          writeNew(nextText);
          blockMismatch.push(rel);
        } else {
          const text = carried.mismatch ? nextText : carried.text;
          fillIns.push(...carried.notes.map((note) => ({ rel, ...note })));
          writeText(dest, text, source);
          if (text !== projectText) {
            replaced.push(rel);
            if (rel === '.tropis/package.json') packageChanged = true;
          }
        }
      } else if (nextFiles[rel] !== baseline[rel]) {
        const carried = carry();
        if (!carried.mismatch && carried.text === projectText) {
          alreadyNew.push(rel);
        } else {
          fillIns.push(...carried.notes.map((note) => ({ rel: `${rel}.new`, ...note })));
          writeNew(carried.text);
          if (carried.mismatch) blockMismatch.push(rel);
        }
      }
    } else if (inN) {
      if (projectText === null) {
        writeText(dest, nextText, source);
        added.push(rel);
        if (rel === '.tropis/package.json') packageChanged = true;
      } else if (nextText === projectText) {
        alreadyNew.push(rel);
      } else {
        writeNew(nextText);
      }
    } else if (projectText !== null) {
      if (fingerprint(projectText) === baseline[rel]) {
        unlinkSync(dest);
        deleted.push(rel);
      } else {
        keptButGone.push(rel);
      }
    }
  }

  // The lockfile follows the package file: while the project's is the release's, the
  // release's lockfile is what matches it. A project that changed its package file owns
  // its lockfile.
  const projectPackage = readText(join(project, '.tropis/package.json'));
  const nextPackage = readText(join(next, '.tropis/package.json'));
  const nextLock = readText(join(next, '.tropis/package-lock.json'));
  const packageIsRelease = projectPackage !== null && projectPackage === nextPackage;
  if (nextLock !== null && packageIsRelease) {
    const lockPath = join(project, '.tropis/package-lock.json');
    const projectLock = readText(lockPath);
    if (projectLock !== nextLock) {
      writeText(lockPath, nextLock, join(next, '.tropis/package-lock.json'));
      (projectLock === null ? added : replaced).push('.tropis/package-lock.json');
      lockfileChanged = true;
    }
  }

  const hookNames = shippedHookNames([...Object.keys(baseline), ...Object.keys(nextFiles)]);
  const nextSettings = JSON.parse(readFileSync(join(next, '.claude/settings.json'), 'utf8'));
  writeFileSync(
    join(project, '.claude/settings.json'),
    `${JSON.stringify(mergeSettings(projectSettings, nextSettings, hookNames), null, 2)}\n`,
  );

  const nextAreas = JSON.parse(readFileSync(join(next, '.claude/rule-areas.json'), 'utf8'));
  const areas = {};
  const areasAdded = [];
  const areasRemoved = Object.keys(projectAreas).filter((k) => !(k in nextAreas));
  for (const [key, value] of Object.entries(projectAreas)) if (key in nextAreas) areas[key] = value;
  for (const [key, value] of Object.entries(nextAreas)) {
    if (!(key in projectAreas)) {
      areas[key] = value;
      areasAdded.push(key);
    }
  }
  if (areasAdded.length > 0 || areasRemoved.length > 0) {
    writeFileSync(join(project, '.claude/rule-areas.json'), areasText(areas));
  }

  const ownRules = [];
  for (const name of areasRemoved) {
    const text = droppedRuleText[name] ?? null;
    if (text === null) continue;
    const textPath = `.tropis/rules/${name}.md`;
    const additionsPath = join(project, `.claude/rule-additions/${name}.md`);
    const additions = readText(additionsPath);
    if (!keptButGone.includes(textPath) && additions === null) continue;
    const ruleAreas = projectAreas[name];
    if (!Array.isArray(ruleAreas) || ruleAreas.length === 0) continue;
    writeText(
      join(project, `.claude/rules/${name}.md`),
      `---\npaths: ${JSON.stringify(ruleAreas)}\n---\n${joinAdditions(text, additions).trimEnd()}\n`,
    );
    rmSync(join(project, textPath), { force: true });
    rmSync(additionsPath, { force: true });
    const at = keptButGone.indexOf(textPath);
    if (at >= 0) keptButGone.splice(at, 1);
    ownRules.push(name);
  }

  const moved = [];
  if (move.settings !== null) {
    writeFileSync(join(project, '.tropis/project.json'), `${JSON.stringify(move.settings, null, 2)}\n`);
    rmSync(join(project, '.claude/project.json'));
    moved.push('.claude/project.json → .tropis/project.json');
  }
  if (move.setup) {
    if (existsSync(join(project, '.tropis/worktree-setup.txt'))) rmSync(join(project, '.claude/worktree-setup.txt'));
    else renameSync(join(project, '.claude/worktree-setup.txt'), join(project, '.tropis/worktree-setup.txt'));
    moved.push('.claude/worktree-setup.txt → .tropis/worktree-setup.txt');
  }
  const log = join(project, LEGACY_LOG);
  if (existsSync(log)) {
    const folder = join(project, VERIFICATION_DIR);
    mkdirSync(folder, { recursive: true });
    const taken = new Set(readdirSync(folder));
    const entries = splitLog(readFileSync(log, 'utf8'));
    for (const { heading, text } of entries) {
      const name = entryFileName(heading, taken);
      taken.add(name);
      writeFileSync(join(folder, name), text);
    }
    if (!existsSync(join(folder, 'README.md'))) {
      writeFileSync(join(folder, 'README.md'), readFileSync(join(tropis, 'templates/verification/README.md'), 'utf8'));
    }
    rmSync(log);
    moved.push(`${LEGACY_LOG} → ${VERIFICATION_DIR}/ (${entries.length} entries; its head is now ${VERIFICATION_DIR}/README.md)`);
    moved.push(...pointLogAtFolder(project));
  }

  if (existsSync(join(project, MARKDOWN_BOARD))) {
    rmSync(join(project, MARKDOWN_BOARD));
    deleted.push(`${MARKDOWN_BOARD} — the Markdown board is no longer built; docs/backlog-board/index.html is the board`);
  }
  if (existsSync(join(project, MODEL_PICKS))) {
    rmSync(join(project, MODEL_PICKS));
    deleted.push(`${MODEL_PICKS} — model picks are no longer kept; agents start on a Claude Code model alias`);
  }

  const cursorRules = deleteGeneratedCursorRules(project);
  if (cursorRules > 0) {
    deleted.push(`${CURSOR_RULES}/ — ${cursorRules} generated rule ${cursorRules === 1 ? 'file' : 'files'}; Tropis writes its rules for Claude Code only`);
  }

  for (const file of ['.gitignore', '.gitattributes']) {
    const nextText = readText(join(next, file));
    if (nextText === null) continue;
    const before = readText(join(project, file));
    const after = appendMissingLines(before, nextText, { attributes: file === '.gitattributes' });
    if (after !== before) writeFileSync(join(project, file), after);
  }

  const hadUserDocs = existsSync(join(project, 'docs/user'));
  const userDocs = [
    ...(added.includes('.tropis/scripts/user-docs.mjs') ? adoptUserDocs(project, input.userDocsOff ?? []) : []),
    ...(hadUserDocs && added.includes('.tropis/scripts/user-docs-search.mjs') ? askForSearchReview(project, input.userDocsOff ?? []) : []),
  ];
  const shipLine = added.includes('.tropis/scripts/criteria-covered.mjs')
    ? addShipLine(project, next)
    : { lines: [], decision: null };

  const trigger = recordSavedSecrets(project, next);

  const firstNames = added.includes('.tropis/scripts/evidence-check.mjs') ? markFirstNames(project) : [];

  const uploads = added.includes(UPLOADS_SCRIPT)
    ? recordUploads(project, input.packages, target)
    : { lines: [], next: [] };

  const entry = entryFiles(project);

  const result = {
    replaced,
    added,
    deleted,
    newFiles,
    blockMismatch,
    fillIns,
    removedByProject,
    keptButGone,
    alreadyNew,
    areasAdded,
    areasRemoved,
    ownRules,
    moved,
    packageChanged,
    lockfileChanged,
    entry,
  };

  const generated = run('node', ['.tropis/scripts/generate-rules.mjs'], { cwd: project });
  if (generated.status !== 0) {
    return {
      status: 1,
      text: `${generated.stdout}${generated.stderr}take-version: generating the rules failed. The tree can be restored with: git restore . && git clean -fd\n`,
      result,
    };
  }

  // After the rules are generated: that is what deletes a dropped rule's generated file.
  const leftovers = leftoverReferences(project, before);
  result.leftovers = leftovers;

  writeFileSync(
    join(project, '.tropis/installed.json'),
    `${JSON.stringify(withReplayFrom(recordOf(next, target, checkoutSource(tropis)), input.replayDay), null, 2)}\n`,
  );

  const lines = [`take-version: ${project} now holds ${target} (was ${held}).`, ''];
  const list = (title, items) => {
    if (items.length === 0) return;
    lines.push(`${title}:`, ...items.map((i) => `  ${i}`), '');
  };
  list('Replaced', replaced);
  list('Added', added);
  list('Deleted, no longer shipped', deleted);
  list('Already the new version\'s text, left as it is', alreadyNew);
  list('Rule areas added', areasAdded);
  list('Rule areas removed', areasRemoved);
  list('Moved', moved);
  list('Paths that may go straight to main', hookList?.lines ?? []);
  list('User documentation', userDocs);
  list('Test strategy', shipLine.lines);
  list('Test evidence', firstNames);
  list('Workflow triggers', trigger.lines);
  list('Check for saved secrets', check?.lines ?? []);
  list('Uploads in your own workflows', uploads.lines);
  list('Fill-ins', fillInLines(fillIns));
  list('Needs a decision', [
    ...removedByProject.map((p) => `${p} — removed by the project, not restored`),
    ...newFiles.map((p) => `${p}.new — ${blockMismatch.includes(p)
      ? 'project-owned blocks differ in number'
      : `the new version's text; merge it into ${p}`}`),
    ...keptButGone.map((p) => `${p} — no longer shipped, kept because you changed it`),
    ...ownRules.map((name) => `.claude/rules/${name}.md — rule ${name} is no longer shipped; your text is kept as your own rule, with the area it had. Delete it if you no longer want it.`),
    ...(entry.decision ? [entry.decision] : []),
    ...(hookList?.decision ? [hookList.decision] : []),
    ...(shipLine.decision ? [shipLine.decision] : []),
    ...(trigger.decision ? [trigger.decision] : []),
    ...(check?.decision ? [check.decision] : []),
    ...leftovers.map(leftoverLine),
  ]);
  if (entry.reports.length > 0) lines.push(...entry.reports, '');
  if (input.replayDayNew) {
    lines.push(`Replay lines are owed for plans dated from ${input.replayDay}, the day this project took the test replay.`, '');
  }
  lines.push('Next:');
  if (packageIsRelease && (packageChanged || lockfileChanged)) lines.push('  npm --prefix .tropis ci');
  else if (packageChanged) lines.push('  npm --prefix .tropis install');
  lines.push(...uploads.next);
  lines.push(
    '  npm --prefix .tropis test',
    '  node .tropis/scripts/optional-features.mjs',
    '    It lists each optional feature this project has not decided on, whichever release',
    '    brought it, and says how to offer them. Do what it says before committing. It takes the',
    '    place of every other offer of a feature in the text of the update command you are',
    '    following.',
    ...secretsLines(project),
    ...guideLines(project),
  );
  if (newFiles.length > 0) {
    lines.push(
      '  Resolve each .new file: merge it into the file beside it and delete it. Until then the',
      '  installed-files check fails for that file.',
    );
  }
  if (entry.decision) {
    lines.push('  Merge CLAUDE.md into AGENTS.md as above. Until then the entry-file check fails.');
  }
  if (fillIns.some((n) => ['purpose', 'removed', 'unplaced'].includes(n.kind))) {
    lines.push('  Read Fill-ins: put back any text it printed where it belongs, and check each fill-in whose purpose changed.');
  }
  if (leftovers.length > 0) {
    lines.push('  Correct each line that names what is gone: the checks catch few of them.');
  }
  lines.push('  Commit.');
  return { status: 0, text: `${lines.join('\n')}\n`, result };
}

// A symlink or a relative path still counts as this file. A missing argv[1]
// (the module was imported) does not.
const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  try {
    const { project, from, acceptBreaking } = parseArgs(process.argv.slice(2));
    const outcome = takeVersion({ project, from, acceptBreaking });
    const stream = outcome.status === 0 ? process.stdout : process.stderr;
    stream.write(outcome.text);
    process.exitCode = outcome.status;
  } catch (e) {
    if (!(e instanceof Refusal)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
  }
}
