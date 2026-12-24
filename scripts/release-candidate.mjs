// Shared machinery: no part of this file is project-owned.
/**
 * A release is the last candidate staging was checked on. This names and pushes the
 * candidate tags `vX.Y.Z-rc.N`, refuses a promotion whose candidate has no passed check,
 * writes what the release tag's annotation says, and gives the backlog report its line on
 * a release under way. `pipeline.mjs staging tag` and `pipeline.mjs promote check` are its
 * command line (framework/DECISIONS.md, *Staging is checked on a tagged candidate*). Both
 * refuse a commit the main branch still owes end-to-end tests for, as `pipeline.mjs
 * release-hold` says it (*A release waits for the end-to-end tests the main branch owes*).
 *
 * Only `vX.Y.Z` is a release: a candidate tag marks what staging was given, and nothing
 * here reads one as a version that shipped.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fillIns } from './installed-files.js';
import { failedTestsAt } from './main-status.mjs';
import { owedTests, releaseTag, stagingSlot } from './pipeline.mjs';
import { VERIFICATION_DIR } from './verification.js';

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const CANDIDATE = /^v(\d+\.\d+\.\d+)-rc\.(\d+)$/;
const FULL_HASH = /^[0-9a-f]{40}$/;
const RELEASE_COMMAND = '.claude/commands/release.md';
const DEFAULT_NOTES = 'RELEASES.md';

function git(root, args) {
  return spawnSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 1 << 28,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

const why = (r) => (r.stderr ?? '').split('\n').find((l) => l.trim() !== '')?.trim()
  ?? (r.error ? r.error.message : `git exited ${r.status ?? r.signal}`);

/** Negative, zero or positive as version `a` is older than, equal to or newer than `b`. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** The highest `v<version>-rc.<N>` among `tags`, as `{ tag, number }`, or null. */
export function lastCandidate(tags, version) {
  let last = null;
  for (const tag of tags) {
    const m = CANDIDATE.exec(tag);
    if (m && m[1] === version && (last === null || Number(m[2]) > last.number)) {
      last = { tag, number: Number(m[2]) };
    }
  }
  return last;
}

/** The highest release among `tags`, without its `v`, or null. */
const lastRelease = (tags) => releaseTag(tags.map((tag) => ({ ref: `refs/tags/${tag}` })))?.slice(1) ?? null;

/**
 * The notes file `/release` keeps, relative to the root: the first Markdown or text path
 * its `notes-file` fill-in names, `RELEASES.md` when it names none. Null when the project
 * has no `/release` command.
 */
export function notesFile(root) {
  const command = join(root, RELEASE_COMMAND);
  if (!existsSync(command)) return null;
  const body = fillIns(readFileSync(command, 'utf8')).find((f) => f.name === 'notes-file')?.body ?? [];
  const text = body.join('\n').replace(/<!--[\s\S]*?-->/g, '');
  return /[\w./-]*\w\.(?:md|markdown|txt|rst)\b/.exec(text)?.[0].replace(/^\.\//, '') ?? DEFAULT_NOTES;
}

/**
 * The notes' first `## [X.Y.Z]` section outside fenced blocks: its version, and whether
 * it carries the line `/release` ends its notes with. Null when there is none.
 */
function newestSection(notes) {
  let fenced = false;
  let section = null;
  for (const line of notes.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced) continue;
    if (section && /^## /.test(line)) break;
    const m = section ? null : /^## \[?v?(\d+\.\d+\.\d+)(?:\]|\s|$)/.exec(line);
    if (m) section = { version: m[1], drafted: false };
    if (section && /^Checked on (?:staging|the release candidate)\b/.test(line)) section.drafted = true;
  }
  return section;
}

/** The version of the notes' first `## [X.Y.Z]` heading outside fenced blocks, or null. */
export const newestVersion = (notes) => newestSection(notes)?.version ?? null;

/** Tag name → the commit it points at, on origin. `{ error }` when origin cannot be read. */
function originTags(root) {
  const listed = git(root, ['ls-remote', '--tags', 'origin', 'refs/tags/v*']);
  if (listed.error || listed.status !== 0) return { error: why(listed) };
  return { tags: tagsOf(listed.stdout) };
}

/** An annotated tag is listed twice; the line ending `^{}` names the commit. */
function tagsOf(listing) {
  const tags = new Map();
  for (const line of listing.split('\n')) {
    const m = /^([0-9a-f]{40})\trefs\/tags\/(.+?)(\^\{\})?$/.exec(line);
    if (m && (m[3] || !tags.has(m[2]))) tags.set(m[2], m[1]);
  }
  return tags;
}

/**
 * One commit's part in a hold, or null for one that leaves nothing in `owed`, the tests
 * still owed: a pull request ran its tests, or they are gone since.
 */
function heldBy(root, { commit, state, run, every, tests = [], why: reason }, owed) {
  const where = commit.slice(0, 7);
  const at = run ? ` (${run})` : '';
  if (state === 'failed') {
    const failed = failedTestsAt(root, run);
    return `the end-to-end tests failed on ${where}${failed ? `: ${failed}` : ''}${at}; every test is owed until a run passes`;
  }
  const which = every ? `every end-to-end test, because ${reason}` : tests.filter((test) => owed.includes(test)).join(', ');
  if (state === 'unfinished') return `the run on ${where} has not finished${which ? `, and owes ${which}` : ''}${at}`;
  return which ? `not run on the main branch since ${where} merged: ${which}${at}` : null;
}

/**
 * Why `commit`, in full and on the main branch, may not be released yet: an end-to-end test
 * the main branch owes for it or for an earlier commit has failed or not finished, or that
 * cannot be told (owedTests). Null when nothing holds it. Only a run that passed at the
 * commit or before it lets go, so a fix merged later does not free this commit. A project
 * without pipeline/end-to-end-reach.txt is never held, and GitHub is not asked: each of its
 * pull requests ran every test. Nor is one without the stage, which no run could pass.
 * @returns {string | null}
 */
export function releaseHold(root, commit) {
  if (git(root, ['cat-file', '-e', `${commit}:pipeline/end-to-end.sh`]).status !== 0) return null;
  // Outside GitHub Actions gh fills the repository in from origin.
  const owed = owedTests(root, { head: commit, repository: process.env.GITHUB_REPOSITORY || '{owner}/{repo}' });
  if (owed === null) return null;
  const held = owed.commits.map((entry) => heldBy(root, entry, owed.tests)).filter((line) => line !== null);
  if (owed.unknown) {
    const shallow = git(root, ['rev-parse', '--is-shallow-repository']).stdout.trim() === 'true';
    held.push(`which end-to-end tests the main branch owes could not be told: ${owed.why}${
      owed.permission ? `. In GitHub Actions the step needs GH_TOKEN, and its job the permissions actions: read and pull-requests: read (this question needs ${owed.permission})` : ''}${
      shallow ? '. The checkout is shallow: fetch the whole history (fetch-depth: 0, or git fetch --unshallow)' : ''}`);
  }
  if (held.length === 0) return null;
  return [
    `${commit} may not be released yet:`,
    ...held.map((line) => `- ${line}`),
    'It may once a run of the main branch on it, or on an earlier commit, has passed them. '
      + 'Wait for a run that has not finished, and start one that was cancelled again; after a failure merge the fix, and then, or when the commit has no run, release a later commit that passed.',
  ].join('\n');
}

/** `release-hold [<commit>]`, HEAD by default: exit 1 with the reason when the commit is held. */
export function releaseHoldCommand(root, args) {
  if (args.length > 1 || args[0]?.startsWith('-')) {
    process.stderr.write('release-hold: use release-hold [<commit>]\n');
    return 2;
  }
  const commit = git(root, ['rev-parse', '--verify', '--quiet', `${args[0] ?? 'HEAD'}^{commit}`]).stdout.trim();
  if (!FULL_HASH.test(commit)) {
    process.stderr.write(`release-hold: ${args[0] ?? 'HEAD'} is not a commit here\n`);
    return 2;
  }
  const hold = releaseHold(root, commit);
  if (hold !== null) {
    process.stderr.write(`release-hold: ${hold}\n`);
    return 1;
  }
  process.stdout.write(`release-hold: no end-to-end test holds ${commit}\n`);
  return 0;
}

/**
 * Tags `HEAD` as the next candidate of `version` and pushes the tag. A commit that
 * already carries the version's highest candidate keeps it, so a run started again tags
 * nothing twice. `main` is the ref that must hold the commit, when given. A commit
 * releaseHold holds is not tagged.
 * @returns {{ tag: string, made?: boolean } | { error: string }} `tag` is empty when the staging slot is
 */
export function tagCandidate(root, { version, main }) {
  if (!VERSION.test(version)) return { error: `"${version}" is not a version of the form X.Y.Z` };
  const slot = stagingSlot(root);
  if (slot.error) return { error: slot.error.replace(/^staging: /, '') };
  if (slot.slot === 'empty') return { tag: '' };
  const head = git(root, ['rev-parse', 'HEAD']).stdout.trim();
  if (!FULL_HASH.test(head)) return { error: 'the checkout has no commit' };
  if (main !== undefined) {
    const held = git(root, ['merge-base', '--is-ancestor', head, main]);
    if (held.status === 1) return { error: `${head} is not on ${main} — a candidate is a commit the main branch holds` };
    if (held.status !== 0) return { error: `could not compare ${head} with ${main}: ${why(held)}` };
  }
  const notes = notesFile(root);
  if (notes !== null) {
    const shown = git(root, ['show', `HEAD:${notes}`]);
    if (shown.status !== 0) return { error: `${head} has no notes file ${notes}` };
    const named = newestVersion(shown.stdout);
    if (named !== version) {
      return { error: `the newest version in ${notes} is ${named ?? 'none'}, not ${version} — /release sets the version and the notes first` };
    }
  }
  const listed = originTags(root);
  if (listed.error) return { error: `could not read the tags on origin: ${listed.error}` };
  const names = [...listed.tags.keys()];
  const released = lastRelease(names);
  if (released !== null && compareVersions(version, released) <= 0) {
    return { error: `${version} is not newer than the last release, v${released}` };
  }
  const hold = releaseHold(root, head);
  if (hold !== null) return { error: hold };
  const last = lastCandidate(names, version);
  if (last && listed.tags.get(last.tag) === head) {
    const local = git(root, ['rev-parse', '--verify', '--quiet', `refs/tags/${last.tag}^{commit}`]);
    if (local.stdout.trim() !== head) {
      const fetched = git(root, ['fetch', '--quiet', 'origin', `+refs/tags/${last.tag}:refs/tags/${last.tag}`]);
      if (fetched.status !== 0) return { error: `could not fetch ${last.tag}: ${why(fetched)}` };
    }
    return { tag: last.tag, made: false };
  }
  const tag = `v${version}-rc.${(last?.number ?? 0) + 1}`;
  const tagged = git(root, ['tag', '-a', tag, head, '-m', `Release candidate ${tag}, deployed to staging`]);
  if (tagged.status !== 0) return { error: `could not tag ${tag}: ${why(tagged)}` };
  const pushed = git(root, ['push', '--quiet', 'origin', `refs/tags/${tag}`]);
  if (pushed.error || pushed.status !== 0) {
    git(root, ['tag', '-d', tag]);
    return { error: `could not push ${tag}: ${why(pushed)}. On GitHub the workflow that calls tropis-staging.yml must give its job permissions: contents: write` };
  }
  return { tag, made: true };
}

/** The candidate tag `HEAD` carries, such as `v1.5.0-rc.2`: its newest version's highest. Null for none. */
export function candidateAt(root) {
  const listed = git(root, ['tag', '--points-at', 'HEAD', '--list', 'v*']);
  if (listed.status !== 0) return null;
  const tags = listed.stdout.split('\n').filter((tag) => CANDIDATE.test(tag));
  if (tags.length === 0) return null;
  const versions = tags.map((tag) => CANDIDATE.exec(tag)[1]).sort(compareVersions);
  return lastCandidate(tags, versions.at(-1)).tag;
}

/**
 * The checks recorded for a candidate in docs/verification/: the entries whose *Change*
 * line says `` staging deploy of `<tag>` ``, each with the result of its last round.
 */
export function checksOf(root, tag) {
  const dir = join(root, VERIFICATION_DIR);
  if (!existsSync(dir)) return [];
  const found = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.md') && n !== 'README.md').sort()) {
    let fenced = false;
    const lines = readFileSync(join(dir, name), 'utf8').split(/\r?\n/).filter((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      return !fenced;
    });
    const text = lines.join('\n');
    const change = /^- \*\*Change:\*\*([\s\S]*?)(?=\n- \*\*|\n\s*\n|$(?![\s\S]))/m.exec(text)?.[1] ?? '';
    if (!change.replace(/\s+/g, ' ').includes(`staging deploy of \`${tag}\``)) continue;
    const results = [...text.matchAll(/^- \*\*Result:\*\*[ \t]*(.*)$/gm)].map((m) => m[1].trim());
    found.push({ path: `${VERIFICATION_DIR}/${name}`, result: results.at(-1) ?? 'none' });
  }
  return found;
}

/**
 * The refusal the promote pipeline runs before it tags, so it is the same in every
 * project. `HEAD` is a checkout of the main branch, with its tags. The commit must be on
 * it, and where the project deploys to staging must carry the version's last candidate,
 * whose check by hand is recorded as passed. Where it does not, releaseHold is asked here;
 * where it does, it was asked before the candidate was tagged.
 * @param {string} root
 * @param {{ commit: string, version?: string }} args
 * @returns {{ status: number, line: string, message?: string }} `message` is the release
 *   tag's annotation, when a version was given
 */
export function promoteCheck(root, { commit, version }) {
  const refuse = (line) => ({ status: 1, line: `promote: ${line}` });
  if (!FULL_HASH.test(commit)) return refuse(`"${commit}" is not a full commit hash`);
  if (version !== undefined && !VERSION.test(version)) return refuse(`"${version}" is not a version of the form X.Y.Z`);
  if (git(root, ['cat-file', '-e', `${commit}^{commit}`]).status !== 0) return refuse(`${commit} is not a commit here`);
  const held = git(root, ['merge-base', '--is-ancestor', commit, 'HEAD']).status;
  if (held === 1) return refuse(`${commit} is not on the main branch — tag only a commit main holds`);
  if (held !== 0) return refuse('could not compare with HEAD');
  const slot = stagingSlot(root);
  if (slot.error) return { status: 1, line: slot.error };
  const staging = slot.slot === 'filled';
  if (version === undefined) {
    if (staging) return refuse('this project deploys to staging — give --version <X.Y.Z>, the version being released');
    const hold = releaseHold(root, commit);
    return hold === null ? { status: 0, line: `promote: ${commit} may be tagged` } : refuse(hold);
  }
  const listed = git(root, ['tag', '--list', 'v*']);
  if (listed.status !== 0) return refuse('could not list tags');
  const tags = listed.stdout.split('\n').filter(Boolean);
  if (tags.includes(`v${version}`)) return refuse(`v${version} is already released`);
  const allowed = { status: 0, line: `promote: ${commit} may be tagged v${version}` };
  if (!staging) {
    const hold = releaseHold(root, commit);
    if (hold !== null) return refuse(hold);
    return { ...allowed, message: `${version}\n\nChecked on staging: no — this project does not deploy to staging\n` };
  }
  const last = lastCandidate(tags, version);
  if (last === null) {
    return refuse(`no candidate v${version}-rc.N in this checkout — deploy ${version} to staging first, or fetch the tags`);
  }
  const at = git(root, ['rev-parse', `refs/tags/${last.tag}^{commit}`]).stdout.trim();
  if (at !== commit) return refuse(`the last candidate of ${version} is ${last.tag} at ${at}, not ${commit} — promote that commit`);
  const checks = checksOf(root, last.tag);
  if (checks.length === 0) {
    return refuse(`no check of ${last.tag} in ${VERIFICATION_DIR}/ on the main branch — run this from the main branch once the check is recorded there`);
  }
  const open = checks.find(({ result }) => !/^pass\b/.test(result));
  if (open) return refuse(`${open.path} says "${open.result}", not pass, for ${last.tag}`);
  return {
    ...allowed,
    message: `${version}\n\nChecked on staging: pass, as ${last.tag} at ${commit}.\nThe check is recorded in ${checks.map(({ path }) => path).join(', ')}.\n`,
  };
}

/** `staging tag <X.Y.Z> [--main <ref>]`: prints `tag=<candidate>` and returns the exit status. */
export function stagingTagCommand(root, args) {
  const [version, flag, main, ...rest] = args;
  if (version === undefined || version.startsWith('--') || rest.length > 0
    || (flag !== undefined && (flag !== '--main' || !main))) {
    process.stderr.write('staging: use tag <X.Y.Z> [--main <ref>]\n');
    return 2;
  }
  const outcome = tagCandidate(root, { version, main });
  if (outcome.error) {
    process.stderr.write(`staging: ${outcome.error}\n`);
    return 1;
  }
  if (outcome.tag === '') process.stderr.write('staging: empty — no pipeline/staging/, so no candidate was tagged\n');
  else process.stderr.write(`staging: ${outcome.tag} ${outcome.made ? 'tagged and pushed' : 'already marks this commit'}\n`);
  process.stdout.write(`tag=${outcome.tag}\n`);
  return 0;
}

const PROMOTE_USAGE = 'promote: use check <commit> --version <X.Y.Z> [--message <file>] (--version may be left out where pipeline/staging/ is empty)';

/** `promote check <commit> [--version <X.Y.Z>] [--message <file>]`; returns the exit status. */
export function promoteCommand(root, args) {
  const usage = (extra = '') => {
    process.stderr.write(`${extra}${PROMOTE_USAGE}\n`);
    return 2;
  };
  if (args[0] !== 'check' || args[1] === undefined || args[1].startsWith('--')) return usage();
  const options = {};
  for (let i = 2; i < args.length; i += 2) {
    const gone = args[i] === '--staged' || (args[i] === '--allow' && stagingSlot(root).slot !== 'empty');
    if (gone) return usage('promote: --staged and --allow are gone, because a release is now the candidate\'s own commit\n');
    // A project that deploys no staging was told to pass its notes and version files here.
    // There was nothing to compare them with, so its pipeline goes on as it is.
    if (args[i] === '--allow' && args[i + 1] !== undefined) continue;
    const name = { '--version': 'version', '--message': 'message' }[args[i]];
    if (!name || args[i + 1] === undefined || name in options) return usage();
    options[name] = args[i + 1];
  }
  if (options.message !== undefined && options.version === undefined) return usage();
  const outcome = promoteCheck(root, { commit: args[1], version: options.version });
  if (outcome.status !== 0) {
    process.stderr.write(`${outcome.line}\n`);
    return outcome.status;
  }
  if (options.message !== undefined) writeFileSync(options.message, outcome.message);
  process.stdout.write(`${outcome.line}\n`);
  return 0;
}

/**
 * The backlog report's line on a release under way: the notes on origin's main branch name
 * a version newer than the last `vX.Y.Z` tag there, in a section `/release` drafted, which
 * says how it is checked. A project's older versions, released under other tags, do not.
 * Null when none does, or when the project has no `/release` command or no notes file on its main branch.
 * @param {string} root
 * @returns {string | null}
 */
export function releaseLine(root) {
  const notes = notesFile(root);
  if (notes === null) return null;
  const unknown = (reason) => `Release: could not tell (${reason}).`;
  const listed = git(root, ['ls-remote', '--symref', 'origin', 'HEAD', 'refs/tags/v*']);
  if (listed.error || listed.status !== 0) return unknown(why(listed));
  const branch = /^ref: (refs\/heads\/\S+)\tHEAD$/m.exec(listed.stdout)?.[1];
  const head = /^([0-9a-f]{40})\tHEAD$/m.exec(listed.stdout)?.[1];
  if (!branch || !head) return unknown('origin names no main branch');
  if (git(root, ['cat-file', '-e', `${head}^{commit}`]).status !== 0) {
    const fetched = git(root, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin', branch]);
    if (fetched.error || fetched.status !== 0) return unknown(why(fetched));
  }
  const shown = git(root, ['show', `${head}:${notes}`]);
  const newest = shown.status === 0 ? newestSection(shown.stdout) : null;
  if (!newest?.drafted) return null;
  const { version } = newest;
  const released = lastRelease([...tagsOf(listed.stdout).keys()]);
  if (released !== null && compareVersions(version, released) <= 0) return null;
  const where = stagingSlot(root).slot === 'empty' ? 'in the notes' : 'on staging';
  return `Release: ${version} is ${where}, not released yet.`;
}
