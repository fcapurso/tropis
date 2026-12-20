#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * The sprint: a proposal of about 20 story points from the top of the backlog's ranking,
 * the agreed sprint kept on origin, a team member's wait for what blocks it, and
 * where the sprint stands (framework/workflow.md, *Delivering a backlog item*; the /sprint
 * command; decisions FW-055 and the one that follows it).
 *
 * The sprint's record is the file `sprint.json` in the last commit of the branch
 * `tropis/sprint` on origin, so a session in a new cloud container or on another machine
 * finds the sprint under way, and a team member's `mark` or `note` from its own checkout
 * reaches it. Each change is a commit on the one before, pushed with a lease on the commit
 * it read; a push refused because another session got there first reads again and
 * applies the same change again. The branch is never deleted (a cloud session cannot
 * delete one): an ended sprint is a commit with an empty tree. Without a remote named
 * origin the record is the local file `<git common dir>/tropis/sprint.json`, as before,
 * and a record an earlier release left there is carried to the branch by the next change
 * and the file removed. The team folder below stays on this machine.
 *
 * Every command that reads the backlog first fetches origin and reads `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` at
 * origin/main, so a team member in a worktree and the sprint session see one backlog.
 *
 *   sprint.mjs propose [--points <n>]            the proposal; exit 0
 *   sprint.mjs start <id> ... [--points <n>] [--way session|here] [--archive yes|no]
 *       [--model <id>=<model> ...]               writes the record; exit 1 when
 *                                                one exists or an id is unknown
 *   sprint.mjs add <id> [--model <model>] | drop <id>   change the sprint; exit 1 on a bad id
 *       --model records the model the developer agreed for a team member, refused unless
 *       the developer's subscriptions include it (FW-053), in the record's
 *       `models: { <team member id>: <model> }`; drop removes the entry's. For a `session`
 *       sprint, start and add name the model each team member starts on: the agreed one,
 *       else the most capable included one (.claude/framework/included-models.md).
 *   sprint.mjs mark <id> planning|parked|stopped|clear [<reason> ...]
 *   sprint.mjs note <id> <text> ...              a decision a team member reports
 *   sprint.mjs archive <id>   records that the team member carrying <id> (a backlog item
 *       alone, or a bundle's first) is archived; exit 1 unless the sprint archives, all it
 *       carried shipped on main and none is parked or stopped
 *   sprint.mjs wait <id> [--interval <seconds>] | [--once]  exit 0 when what the entry is
 *       blocked by or after has shipped, 3 (`PARKED: depends on <id>`) when a blocker
 *       was dropped, parked or stopped, 1 for an id not in the backlog. No time limit; works with no
 *       sprint. With --once it checks one time and, where the wait would go on, exits 5
 *       with `Still waiting: ...`, for a session that wakes itself on a schedule.
 *   sprint.mjs brief <id>     the team member's brief; for a bundle, named by its first
 *       backlog item, it names every one the bundle carries. Exit 1 for an id another
 *       team member carries, naming that one
 *   sprint.mjs status | report | end             where it stands, the report, the report
 *                                                and then the sprint ended. status gives
 *       each team member shown as building or merging the time since it last moved (its
 *       last mark or the last push of an origin branch whose name holds its id, whichever
 *       is later, else the sprint's start), and shows apart those idle over IDLE_MINUTES
 *       (60), after the stopped and parked ones. `mark` records the time in the record's
 *       `moved: { <id>: <ISO time> }`; `drop` removes it.
 *
 * A record an earlier release wrote may hold a way not in WAYS, one that started team
 * members in a tool's command line, and a `launched` entry for each it started. Every
 * command reads it as a record of the way `here` with no `launched`: `launched` is
 * carried along by each change and read by nothing, and the team folder that release
 * kept under the git common directory is neither read nor removed.
 *
 * Every command except propose, start and wait exits 1 with one line when no sprint is
 * under way; an unknown command exits 2 with the usage line. Every line is on stdout,
 * except the notes of `brief`, which go to stderr so the brief stays whole.
 * TROPIS_SPRINT_NOW (an ISO 8601 time) replaces the clock, for tests. No other file
 * imports this one. Never runs gh unless origin is on GitHub.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { bandBundles, bandLetters, bandScores } from './board-bands.js';
import { mergesAfterIds } from './plan-binding.js';
import { bandOf, inRankOrder, isClosed } from './next-work.js';
import { readSubscriptions } from './subscriptions.js';
import {
  INCLUDED_MODELS, checkModel, modelChoice, modelLine,
} from './included-models.js';
import { originOnGitHub } from './main-status.mjs';
import { tokenStatus } from './merge-token.mjs';

const DEFAULT_BUDGET = 20;
// A team member shown as building or merging that has not moved for longer is shown as idle.
const IDLE_MINUTES = 60;
const WAYS = ['session', 'here'];
const COMMANDS = ['propose', 'start', 'add', 'drop', 'mark', 'note', 'archive', 'wait', 'brief',
  'status', 'report', 'end'];
const PLANS_DIR = 'docs/superpowers/plans/';
const USAGE = 'usage: sprint.mjs propose [--points <n>] | start <id> ... [--points <n>] [--way session|here] [--archive yes|no] '
  + '[--model <id>=<model> ...] | add <id> [--model <model>] | drop <id> | mark <id> planning|parked|stopped|clear [<reason>] | note <id> <text> | archive <id> | '
  + 'wait <id> [--interval <seconds> | --once] | brief <id> | status | report | end';
const NONE_UNDER_WAY = 'Sprint: none under way; run propose, then start.';

const firstLine = (text) => String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean);
const isoSeconds = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const hours = (ms) => (ms / 3600000).toFixed(1);
/** An age: whole minutes under an hour, hours to one decimal from an hour up; never negative. */
const ago = (ms) => {
  const age = Math.max(ms, 0);
  const minutes = Math.floor(age / 60000);
  return minutes < 60 ? `${minutes} min` : `${hours(age)} h`;
};

function clock(env) {
  const fake = env.TROPIS_SPRINT_NOW ? Date.parse(env.TROPIS_SPRINT_NOW) : NaN;
  return Number.isNaN(fake) ? Date.now() : fake;
}

/** A failure to report to the developer: the line to print and the exit status. */
class Refusal extends Error {
  constructor(line, exit = 1) {
    super(line);
    this.exit = exit;
  }
}

// ---------------------------------------------------------------- reading the backlog

const git = (root, env, args) => spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });

// Two sprint commands in one checkout — a team member's wait and the sprint session's
// status — fetch the same remote-tracking refs, and git refuses the fetch that finds
// the other's lock on a ref, or the ref moved under it, with "cannot lock ref". The
// other holds it for milliseconds, so that fetch is tried again; a lock still there
// after FETCH_ATTEMPTS tries is reported as any other failure.
const LOCKED_REF = /cannot lock ref/;
const FETCH_ATTEMPTS = 40;
const FETCH_PAUSE_MS = 250;
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** `git fetch --quiet origin ...refspecs`, tried again while a ref is locked. */
function fetchOrigin(root, env, refspecs = []) {
  for (let attempt = 1; ; attempt += 1) {
    const fetched = git(root, env, ['fetch', '--quiet', 'origin', ...refspecs]);
    if (fetched.status === 0 || attempt === FETCH_ATTEMPTS || !LOCKED_REF.test(fetched.stderr)) {
      return fetched;
    }
    pause(FETCH_PAUSE_MS);
  }
}

/**
 * The backlog as origin's main branch has it after a fetch. `notes` holds the lines to
 * print first: a failed fetch, or no origin/main at all. `read(path)` returns a file at
 * the same commit, or null.
 */
export function readBacklog(root, env = process.env) {
  const notes = [];
  const fetched = fetchOrigin(root, env);
  if (fetched.status !== 0) {
    notes.push(`Sprint: could not fetch origin — ${firstLine(fetched.stderr) ?? `git exited ${fetched.status}`}; reading origin/main as last fetched.`);
  }
  const head = git(root, env, ['rev-parse', '--verify', '--quiet', 'origin/main^{commit}']);
  const onMain = head.status === 0;
  if (!onMain) notes.push('Sprint: no origin/main, so this reads the working tree.');
  const read = (path) => {
    if (onMain) {
      const shown = git(root, env, ['show', `origin/main:${path}`]);
      return shown.status === 0 ? shown.stdout : null;
    }
    return existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), 'utf8') : null;
  };
  const catalogText = read('feature-catalog.yaml');
  if (catalogText === null) throw new Refusal('Sprint: no feature-catalog.yaml to read.');
  const bandsText = read('docs/backlog-board/bands.yaml');
  return {
    catalog: YAML.parse(catalogText) ?? [],
    bandRows: (bandsText && YAML.parse(bandsText)) || {},
    read,
    sha: onMain ? head.stdout.trim().slice(0, 7) : 'working tree',
    notes,
  };
}

/**
 * { value: [{ number, headRefName }] }, or { error } saying why the list is unknown.
 * It asks the REST API: `gh pr list` goes through GraphQL, which a Claude Code cloud
 * session refuses with HTTP 403.
 */
function openPullRequests(root, env) {
  const origin = originOnGitHub(root, env);
  if (origin.error) return { error: origin.error };
  const r = spawnSync('gh', ['api', 'repos/{owner}/{repo}/pulls?state=open&per_page=100'],
    { cwd: root, env, encoding: 'utf8', timeout: 20000 });
  if (r.error?.code === 'ENOENT') return { error: 'gh is not installed' };
  if (r.error?.code === 'ETIMEDOUT') return { error: 'gh did not answer within 20 seconds' };
  if (r.error) return { error: `gh could not run: ${r.error.message}` };
  if (r.status !== 0) return { error: firstLine(r.stderr) ?? `gh exited ${r.status}` };
  try {
    const list = JSON.parse(r.stdout);
    if (!Array.isArray(list)) throw new Error('not a list');
    return { value: list.map((p) => ({ number: p.number, headRefName: p.head?.ref })) };
  } catch {
    return { error: 'gh answered with something unexpected' };
  }
}

// ---------------------------------------------------------------- the sprint record

const SPRINT_BRANCH = 'tropis/sprint';
const SPRINT_REF = `refs/heads/${SPRINT_BRANCH}`;

function sprintPath(root, env) {
  const r = git(root, env, ['rev-parse', '--git-common-dir']);
  if (r.status !== 0) throw new Refusal('Sprint: this is not a git checkout.');
  return resolve(root, r.stdout.trim(), 'tropis/sprint.json');
}

// The list the framework ships and the subscriptions record, as text; null where absent.
function modelTexts(root, env) {
  const path = resolve(root, INCLUDED_MODELS);
  return { list: existsSync(path) ? readFileSync(path, 'utf8') : null, subscriptions: readSubscriptions(root, env) };
}

/**
 * The list's name for `given`, refused unless the developer's subscriptions include it.
 * @returns {string}
 */
function agreedModel(texts, given) {
  const checked = checkModel(texts.list, texts.subscriptions, given);
  if (checked.ok) return checked.entry.model;
  if (checked.reason !== null) throw new Refusal(`Sprint: ${given} cannot be checked: ${checked.reason}`);
  throw new Refusal(`Sprint: ${given} is not a model the developer's subscriptions include, and a model that costs `
    + `extra is not used (FW-053). Included: ${checked.models.map((m) => m.model).join(', ')}.`);
}

// The line naming the model each of `ids` starts on, for a session sprint: the one agreed
// for it, else the most capable the developer's subscriptions include; one line for all
// of them when no model can be named.
function teamModelLines(root, env, sprint, ids) {
  const texts = modelTexts(root, env);
  const { models, reason } = modelChoice(texts.list, texts.subscriptions);
  if (reason !== null) return [`Sprint: team members start on the tool's default model — ${reason}`];
  return ids.map((id) => {
    const agreed = models.find((m) => m.model === sprint.models?.[id]);
    return agreed
      ? `Sprint: ${id} starts on ${modelLine(agreed)}.`
      : `Sprint: ${id} starts on ${modelLine(models[0])}, the most capable model the developer's subscriptions include.`;
  });
}

const hasOrigin = (root, env) => git(root, env, ['remote', 'get-url', 'origin']).status === 0;

function readLocalSprint(root, env) {
  const path = sprintPath(root, env);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

/** The record in the tree of `sha`, or null when that commit holds no `sprint.json`. */
function recordAt(root, env, sha) {
  const shown = git(root, env, ['show', `${sha}:sprint.json`]);
  return shown.status === 0 ? JSON.parse(shown.stdout) : null;
}

/**
 * The sprint and the commit it was read from: `{ sprint, sha, fromLocal }`. With an origin
 * the record is the file `sprint.json` in the last commit of `tropis/sprint` there; no
 * branch, or a commit with no file, means none under way (`sha` is null for no branch).
 * When origin cannot be reached the last fetched copy is read, and `unreachable` is set.
 * A record an earlier release kept in the local file is returned (`fromLocal`) where the
 * branch holds none, so the next change carries it to origin. Without an origin it is the
 * local file, `sha` null.
 */
export function readSprint(root, env) {
  if (!hasOrigin(root, env)) {
    return { sprint: readLocalSprint(root, env), sha: null, fromLocal: false, noOrigin: true };
  }
  const tracking = `refs/remotes/origin/${SPRINT_BRANCH}`;
  const listed = git(root, env, ['ls-remote', 'origin', SPRINT_REF]);
  let unreachable = false;
  let sha = null;
  if (listed.status !== 0) {
    unreachable = true;
    const last = git(root, env, ['rev-parse', '--verify', '--quiet', `${tracking}^{commit}`]);
    sha = last.status === 0 ? last.stdout.trim() : null;
  } else if (listed.stdout.trim() !== '') {
    const fetched = fetchOrigin(root, env, [`+${SPRINT_REF}:${tracking}`]);
    if (fetched.status !== 0) throw new Refusal(`Sprint: could not fetch the sprint record — ${firstLine(fetched.stderr) ?? `git exited ${fetched.status}`}`);
    sha = git(root, env, ['rev-parse', `${tracking}^{commit}`]).stdout.trim();
  }
  const sprint = sha ? recordAt(root, env, sha) : null;
  if (sprint) return { sprint, sha, fromLocal: false, unreachable };
  const local = readLocalSprint(root, env);
  return { sprint: local, sha, fromLocal: local !== null, unreachable };
}

/** Writes the commit holding `record` (or an empty tree) on `parent`, returns its hash. */
function commitRecord(root, env, record, parent) {
  const lone = { ...env };
  if (git(root, env, ['var', 'GIT_AUTHOR_IDENT']).status !== 0
    || git(root, env, ['var', 'GIT_COMMITTER_IDENT']).status !== 0) {
    Object.assign(lone, {
      GIT_AUTHOR_NAME: 'Tropis sprint', GIT_AUTHOR_EMAIL: 'sprint@example.com',
      GIT_COMMITTER_NAME: 'Tropis sprint', GIT_COMMITTER_EMAIL: 'sprint@example.com',
    });
  }
  const step = (args, input) => {
    const r = spawnSync('git', args, { cwd: root, env: lone, encoding: 'utf8', input });
    if (r.status !== 0) throw new Refusal(`Sprint: could not write the sprint record — ${firstLine(r.stderr) ?? `git exited ${r.status}`}`);
    return r.stdout.trim();
  };
  let tree;
  if (record === null) {
    tree = step(['mktree'], '');
  } else {
    const blob = step(['hash-object', '-w', '--stdin'], `${JSON.stringify(record, null, 2)}\n`);
    tree = step(['mktree'], `100644 blob ${blob}\tsprint.json\n`);
  }
  return step(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m',
    record === null ? 'sprint: ended' : 'sprint: record changed']);
}

const MOVED = /stale info|fetch first|already exists|non-fast-forward/;
const ATTEMPTS = 5;

/**
 * Changes the sprint: reads it, calls `change(sprint)` (null when none is under way) for
 * the new record, or null to end the sprint, and pushes that as a commit on the one read,
 * with a lease on exactly that commit. A push refused because another session moved the
 * branch first reads again and calls `change` again, up to ATTEMPTS times, so `change`
 * must hold no state of its own. Returns the new record. Without an origin the local file
 * is written, or removed for null. The branch is never deleted: an ended sprint is a
 * commit with an empty tree, because a cloud session cannot delete a branch.
 */
export function updateSprint(root, env, change) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const read = readSprint(root, env);
    const next = change(read.sprint);
    if (read.noOrigin) {
      const path = sprintPath(root, env);
      if (next === null) {
        rmSync(path, { force: true });
      } else {
        mkdirSync(dirname(path), { recursive: true });
        const partial = `${path}.${process.pid}`;
        writeFileSync(partial, `${JSON.stringify(next, null, 2)}\n`);
        renameSync(partial, path);
      }
      return next;
    }
    if (read.unreachable) throw new Refusal('Sprint: could not reach origin, so the sprint record was not changed.');
    const commit = commitRecord(root, env, next, read.sha);
    const pushed = git(root, env, ['push', '--quiet',
      `--force-with-lease=${SPRINT_REF}:${read.sha ?? ''}`, 'origin', `${commit}:${SPRINT_REF}`]);
    if (pushed.status === 0) {
      if (read.fromLocal) rmSync(sprintPath(root, env), { force: true });
      return next;
    }
    if (!MOVED.test(pushed.stderr)) {
      throw new Refusal(`Sprint: could not push the sprint record — ${firstLine(pushed.stderr) ?? `git exited ${pushed.status}`}`);
    }
  }
  throw new Refusal('Sprint: the record kept changing under this command; run it again.');
}

const pointsOf = (sprint) => sprint.entries.reduce((sum, e) => sum + e.points, 0);

// ---------------------------------------------------------------- the proposal

/**
 * The sprint to propose: ideas and shaped entries banded A or B with scores, in the order
 * /next suggests them, each added when what blocks it has shipped or is already in the
 * sprint and it (with its whole bundle) fits what is left of the budget. The walk repeats
 * until nothing more is added, so an entry waiting for a lower-ranked one that came in
 * joins after it. Inside the sprint an entry moves to directly after the last entry it
 * names in `after` or `blockedBy`.
 * @returns {{ entries: { id: string, points: number, band: string, bundle?: string, title: string }[],
 *   total: number, nextInLine: { id: string, points: number } | null }}
 */
export function proposeSprint(catalog, bandRows, budget = DEFAULT_BUDGET) {
  const bands = bandLetters(bandRows);
  const scores = bandScores(bandRows);
  const bundles = bandBundles(bandRows);
  const shipped = new Set(catalog.filter((e) => e.status === 'shipped').map((e) => e.id));
  const candidates = inRankOrder(
    catalog.filter((e) => (e.status === 'idea' || e.status === 'shaped')
      && !isClosed(e) && !e.shelved
      && (e.layer === 'product' || e.layer === 'framework')
      && ['A', 'B'].includes(bandOf(e.id, bands)) && scores[e.id]),
    catalog, bands, scores,
  );
  const groupOf = (candidate) => (bundles[candidate.id]
    ? candidates.filter((c) => bundles[c.id] === bundles[candidate.id])
    : [candidate]);
  const sprint = [];
  const inSprint = (id) => sprint.some((e) => e.id === id);
  const unblocked = (group) => group.every((c) => (c.blockedBy ?? [])
    .every((b) => shipped.has(b) || inSprint(b) || group.some((g) => g.id === b)));
  const cost = (group) => group.filter((c) => !inSprint(c.id))
    .reduce((sum, c) => sum + scores[c.id].effort, 0);
  let used = 0;

  for (let added = true; added;) {
    added = false;
    for (const candidate of candidates) {
      if (inSprint(candidate.id)) continue;
      const group = groupOf(candidate);
      if (!unblocked(group) || used + cost(group) > budget) continue;
      for (const member of group) {
        if (inSprint(member.id)) continue;
        sprint.push(member);
        used += scores[member.id].effort;
      }
      added = true;
    }
  }

  const named = (e) => [...(e.after ?? []), ...(e.blockedBy ?? [])];
  for (let guard = sprint.length * sprint.length; guard > 0; guard -= 1) {
    const ids = sprint.map((e) => e.id);
    const misplaced = sprint.findIndex((e, i) => named(e).some((id) => ids.indexOf(id) > i));
    if (misplaced === -1) break;
    const [moved] = sprint.splice(misplaced, 1);
    const last = Math.max(...named(moved).map((id) => sprint.findIndex((e) => e.id === id)));
    sprint.splice(last + 1, 0, moved);
  }

  const skipped = candidates.find((c) => !inSprint(c.id) && unblocked(groupOf(c)));
  return {
    entries: sprint.map((e) => ({
      id: e.id,
      points: scores[e.id].effort,
      band: bandOf(e.id, bands),
      ...(bundles[e.id] ? { bundle: bundles[e.id] } : {}),
      title: e.title,
    })),
    total: used,
    nextInLine: skipped ? { id: skipped.id, points: cost(groupOf(skipped)) } : null,
  };
}

// ---------------------------------------------------------------- when a team member last moved

/**
 * Origin's branches as last fetched, each with its tip commit's committer time in ms. Git
 * keeps no push time, so the tip's committer date stands in for the branch's last push.
 */
function branchTips(root, env) {
  const tips = new Map();
  const r = git(root, env, ['for-each-ref', '--format=%(refname:lstrip=3)%09%(committerdate:unix)', 'refs/remotes/origin']);
  if (r.status !== 0) return tips;
  for (const line of r.stdout.split('\n')) {
    const [name, seconds] = line.split('\t');
    if (!name || name === 'HEAD' || !seconds) continue;
    tips.set(name, Number(seconds) * 1000);
  }
  return tips;
}

/** When the team member carrying `id` last moved: its last mark, its branch's last push, or the sprint's start. */
function lastMoved(sprint, id, tips) {
  const times = [Date.parse(sprint.started)];
  const marked = sprint.moved?.[id];
  if (marked) times.push(Date.parse(marked));
  for (const [name, time] of tips) if (name.includes(id)) times.push(time);
  return Math.max(...times.filter((t) => !Number.isNaN(t)));
}

// ---------------------------------------------------------------- an entry's status

/**
 * Where one sprint entry stands: the first of nine rules that applies. `catalog` is the
 * backlog on origin's main branch, `marks` the sprint file's, `pulls` the open pull
 * requests or null when they are not known, and `planOf(entry)` the text of the entry's
 * plan or null.
 * @returns {string}
 */
export function statusOf(id, { catalog, marks = {}, pulls = null, planOf = () => null }) {
  const byId = new Map(catalog.map((e) => [e.id, e]));
  const entry = byId.get(id);
  const state = (other) => byId.get(other)?.status;
  if (entry?.status === 'shipped') return 'shipped';
  if (entry?.status === 'dropped') return 'dropped';
  const mark = marks[id];
  if (mark?.state === 'parked' || mark?.state === 'stopped') return `${mark.state}: ${mark.reason}`;
  const pull = pulls?.find((p) => String(p.headRefName).includes(id));
  if (pull) return `${entry?.status === 'building' ? 'merging' : 'claiming'} (#${pull.number})`;
  if (entry?.status === 'building') {
    const open = mergesAfterIds(planOf(entry) ?? '')
      .filter((other) => state(other) !== 'shipped' && state(other) !== 'dropped');
    return open.length ? `waiting to merge, after ${open.join(', ')}` : 'building';
  }
  const blockers = (entry?.blockedBy ?? []).filter((b) => state(b) !== 'shipped');
  if (blockers.length) return `waiting for ${blockers.join(', ')} to ship`;
  if (mark?.state === 'planning') return 'planning';
  return 'not started';
}

/** Every sprint entry's status, and the pull request list they were read with. */
function statuses(ctx, sprint, backlog) {
  const pulls = openPullRequests(ctx.root, ctx.env);
  const planOf = (entry) => {
    const plan = [...(entry.refs ?? [])].reverse().find((r) => r.startsWith(PLANS_DIR));
    return plan ? backlog.read(plan) : null;
  };
  const byId = {};
  for (const { id } of sprint.entries) {
    byId[id] = statusOf(id, { catalog: backlog.catalog, marks: (sprint?.marks ?? {}), pulls: pulls.value ?? null, planOf });
  }
  return { byId, pulls };
}

const needsYou = (status) => status.startsWith('parked: ') || status.startsWith('stopped: ');

/** Entries in the catalog the sprint did not know at its start, bugs first. */
function newSinceStart(sprint, catalog) {
  const known = new Set(sprint.baseline);
  const fresh = catalog.filter((e) => !known.has(e.id));
  return [...fresh.filter((e) => e.type === 'bug'), ...fresh.filter((e) => e.type !== 'bug')];
}

// ---------------------------------------------------------------- commands

function requireSprint(ctx) {
  const { sprint } = readSprint(ctx.root, ctx.env);
  if (!sprint) throw new Refusal(NONE_UNDER_WAY);
  return sprint;
}

function requireEntry(sprint, id) {
  if (!sprint.entries.some((e) => e.id === id)) throw new Refusal(`Sprint: ${id} is not in the sprint.`);
}

function requireInBacklog(backlog, id) {
  const entry = backlog.catalog.find((e) => e.id === id);
  if (!entry) throw new Refusal(`Sprint: no backlog item ${id} in the backlog.`);
  return entry;
}

function parseBudget(value) {
  if (!/^\d+$/.test(String(value)) || Number(value) < 1) {
    throw new Refusal('Sprint: --points takes a whole number above 0.');
  }
  return Number(value);
}

/** A new sprint entry: its points from the bands file (0 without), and its bundle. */
function sprintEntry(backlog, id) {
  const bundle = bandBundles(backlog.bandRows)[id];
  return { id, points: bandScores(backlog.bandRows)[id]?.effort ?? 0, ...(bundle ? { bundle } : {}) };
}

/**
 * Prints the proposal one entry per team member: a backlog item alone, or a bundle at its
 * first member's place with its members beneath it in sprint order.
 */
function propose(ctx, opts) {
  const budget = opts.points === undefined ? DEFAULT_BUDGET : parseBudget(opts.points);
  const backlog = ctx.backlog();
  const { entries, total, nextInLine } = proposeSprint(backlog.catalog, backlog.bandRows, budget);
  if (!entries.length) {
    return ['Sprint: nothing to propose — no idea or shaped backlog item banded A or B is free to start.'];
  }
  const members = [];
  const bundles = new Map();
  for (const e of entries) {
    if (!e.bundle) {
      members.push({ items: [e] });
    } else if (bundles.has(e.bundle)) {
      bundles.get(e.bundle).items.push(e);
    } else {
      const member = { bundle: e.bundle, items: [e] };
      bundles.set(e.bundle, member);
      members.push(member);
    }
  }
  const item = (e) => `${e.id} — ${e.points} pts, band ${e.band} — ${e.title}`;
  const lines = members.flatMap((m, i) => (m.bundle
    ? [
      `  ${i + 1}. bundle ${m.bundle} — ${m.items.reduce((s, e) => s + e.points, 0)} pts, ${m.items.length} backlog items`,
      ...m.items.map((e) => `       ${item(e)}`),
    ]
    : [`  ${i + 1}. ${item(m.items[0])}`]));
  const n = members.length;
  return [
    `Sprint: proposed ${total} of ${budget} effort points for ${n} team member${n === 1 ? '' : 's'}, from main at ${backlog.sha}.`,
    ...lines,
    ...(nextInLine ? [`Sprint: next in line, over the budget — ${nextInLine.id} (${nextInLine.points} pts).`] : []),
  ];
}

function start(ctx, opts) {
  let way;
  let entries;
  let budget;
  const sprint = updateSprint(ctx.root, ctx.env, (existing) => {
    if (existing) throw new Refusal(`Sprint: one is under way since ${existing.started}; end it first.`);
    if (!opts.ids.length) throw new Refusal('Sprint: start takes at least one backlog item id.');
    if (opts.way !== undefined && !WAYS.includes(opts.way)) {
      throw new Refusal(`Sprint: --way takes ${WAYS.join(' or ')}.`);
    }
    if (opts.archive !== undefined && opts.archive !== 'yes' && opts.archive !== 'no') {
      throw new Refusal('Sprint: --archive takes yes or no.');
    }
    way = opts.way ?? 'here';
    if (opts.archive === 'yes' && way !== 'session') {
      throw new Refusal('Sprint: --archive yes needs --way session; no other way leaves a session of this tool to archive.');
    }
    budget = opts.points === undefined ? DEFAULT_BUDGET : parseBudget(opts.points);
    const backlog = ctx.backlog();
    entries = opts.ids.map((id) => {
      requireInBacklog(backlog, id);
      return sprintEntry(backlog, id);
    });
    const twice = opts.ids.find((id, i) => opts.ids.indexOf(id) !== i);
    if (twice) throw new Refusal(`Sprint: ${twice} is listed twice.`);
    const models = startModels(ctx, opts, entries);
    return {
      started: isoSeconds(ctx.now()),
      budget,
      way,
      archive: opts.archive === 'yes',
      archived: [],
      entries,
      baseline: backlog.catalog.map((e) => e.id),
      marks: {},
      notes: {},
      ...(Object.keys(models).length ? { models } : {}),
    };
  });
  const out = [`Sprint: started with ${entries.length} backlog items, ${entries.reduce((s, e) => s + e.points, 0)} of ${budget} effort points; team members start as ${way}.`];
  if (way === 'session') {
    out.push(opts.archive === 'yes'
      ? "Sprint: each team member's session is archived once its work ships."
      : "Sprint: each team member's session is left open once its work ships.");
    out.push(...teamModelLines(ctx.root, ctx.env, sprint, teamMembers({ entries }).map((m) => m.id)));
  }
  return out;
}

const MODEL_FOR = 'Sprint: --model takes <team member id>=<model>, once per team member.';

/** The models agreed at start, by team member id; refuses before anything is written. */
function startModels(ctx, opts, entries) {
  const given = opts.models ?? [];
  if (!given.length) return {};
  const leaders = new Set(teamMembers({ entries }).map((m) => m.id));
  const pairs = given.map((value) => {
    const at = value.indexOf('=');
    const id = at === -1 ? '' : value.slice(0, at).trim();
    const model = at === -1 ? '' : value.slice(at + 1).trim();
    if (!leaders.has(id) || model === '') throw new Refusal(MODEL_FOR);
    return [id, model];
  });
  if (new Set(pairs.map(([id]) => id)).size !== pairs.length) throw new Refusal(MODEL_FOR);
  const texts = modelTexts(ctx.root, ctx.env);
  return Object.fromEntries(pairs.map(([id, model]) => [id, agreedModel(texts, model)]));
}

function add(ctx, opts) {
  const id = opts.ids[0];
  let added;
  const sprint = updateSprint(ctx.root, ctx.env, (current) => {
    if (!current) throw new Refusal(NONE_UNDER_WAY);
    requireInBacklog(ctx.backlog(), id);
    if (current.entries.some((e) => e.id === id)) throw new Refusal(`Sprint: ${id} is already in the sprint.`);
    added = sprintEntry(ctx.backlog(), id);
    const entries = [...current.entries, added];
    if (opts.model === undefined) return { ...current, entries };
    const leader = teamMembers({ entries }).find((m) => m.carried.includes(id)).id;
    if (leader !== id) {
      throw new Refusal(`Sprint: ${id} joins ${leader}'s team member, whose model was agreed at its start; add it without --model.`);
    }
    const model = agreedModel(modelTexts(ctx.root, ctx.env), opts.model);
    return { ...current, entries, models: { ...(current.models ?? {}), [id]: model } };
  });
  const backlog = ctx.backlog();
  const total = pointsOf(sprint);
  const out = [`Sprint: added ${id} (${added.points} pts); ${total} of ${sprint.budget} effort points.`];
  if (total > sprint.budget) {
    const { byId } = statuses(ctx, sprint, backlog);
    const over = total - sprint.budget;
    const leaving = [];
    let freed = 0;
    for (const e of [...sprint.entries].reverse()) {
      if (freed >= over) break;
      if (e.id === id || byId[e.id] !== 'not started') continue;
      leaving.push(e.id);
      freed += e.points;
    }
    out.push(leaving.length
      ? `Sprint: over the budget by ${over} effort points — ${leaving.join(', ')} not started yet would leave the sprint to make room.`
      : `Sprint: over the budget by ${over} effort points — no backlog item not started yet could leave to make room.`);
  }
  if (sprint.way === 'session') {
    const leader = teamMembers(sprint).find((m) => m.carried.includes(id)).id;
    out.push(...teamModelLines(ctx.root, ctx.env, sprint, [leader]));
  }
  return out;
}

function drop(ctx, opts) {
  const id = opts.ids[0];
  const sprint = updateSprint(ctx.root, ctx.env, (current) => {
    if (!current) throw new Refusal(NONE_UNDER_WAY);
    requireEntry(current, id);
    const { [id]: _mark, ...marks } = current.marks;
    const { [id]: _notes, ...notes } = current.notes;
    const { [id]: _moved, ...moved } = current.moved ?? {};
    const { [id]: _model, ...models } = current.models ?? {};
    return {
      ...current,
      entries: current.entries.filter((e) => e.id !== id),
      marks,
      notes,
      moved,
      ...(current.models ? { models } : {}),
    };
  });
  return [`Sprint: dropped ${id}; ${pointsOf(sprint)} of ${sprint.budget} effort points.`];
}

function mark(ctx, opts) {
  const [id, state, ...reason] = opts.ids;
  updateSprint(ctx.root, ctx.env, (current) => {
    if (!current) throw new Refusal(NONE_UNDER_WAY);
    requireEntry(current, id);
    if (!['planning', 'parked', 'stopped', 'clear'].includes(state)) {
      throw new Refusal('Sprint: mark takes planning, parked, stopped or clear.');
    }
    const moved = { ...(current.moved ?? {}), [id]: isoSeconds(ctx.now()) };
    if (state === 'clear') {
      const { [id]: _mark, ...marks } = current.marks;
      return { ...current, marks, moved };
    }
    if ((state === 'parked' || state === 'stopped') && !reason.length) {
      throw new Refusal(`Sprint: a ${state} mark needs a reason.`);
    }
    return {
      ...current,
      marks: { ...current.marks, [id]: reason.length ? { state, reason: reason.join(' ') } : { state } },
      moved,
    };
  });
  return [state === 'clear' ? `Sprint: ${id} mark cleared.` : `Sprint: ${id} marked ${state}.`];
}

function note(ctx, opts) {
  const [id, ...words] = opts.ids;
  updateSprint(ctx.root, ctx.env, (current) => {
    if (!current) throw new Refusal(NONE_UNDER_WAY);
    requireEntry(current, id);
    return { ...current, notes: { ...current.notes, [id]: [...(current.notes[id] ?? []), words.join(' ')] } };
  });
  return [`Sprint: noted for ${id}.`];
}

/**
 * The team members in sprint order: an entry alone, or a bundle at its first entry.
 * `carried` is the ids the team member's session is responsible for.
 */
function teamMembers(sprint) {
  const members = [];
  for (const e of sprint.entries) {
    const first = e.bundle ? members.find((m) => m.bundle === e.bundle) : null;
    if (first) first.carried.push(e.id);
    else members.push({ id: e.id, bundle: e.bundle, carried: [e.id] });
  }
  return members.map(({ id, carried }) => ({ id, carried }));
}

/** The team members whose session should now be archived: all carried shipped, none parked or stopped. */
function readyToArchive(ctx, sprint, backlog) {
  if (!sprint.archive) return [];
  const marks = (sprint?.marks ?? {});
  const shipped = (id) => backlog.catalog.find((e) => e.id === id)?.status === 'shipped';
  const held = (id) => marks[id]?.state === 'parked' || marks[id]?.state === 'stopped';
  return teamMembers(sprint)
    .filter((m) => !(sprint.archived ?? []).includes(m.id)
      && m.carried.every(shipped) && !m.carried.some(held))
    .map((m) => m.id);
}

/** The team member carrying `id`; refuses when that member is named by another id. */
function requireMember(sprint, id) {
  const member = teamMembers(sprint).find((m) => m.carried.includes(id));
  if (member.id !== id) throw new Refusal(`Sprint: ${id} is carried by ${member.id}'s team member; name ${member.id}.`);
  return member;
}

function archive(ctx, opts) {
  const id = opts.ids[0];
  updateSprint(ctx.root, ctx.env, (current) => {
    if (!current) throw new Refusal(NONE_UNDER_WAY);
    requireEntry(current, id);
    if (!current.archive) {
      throw new Refusal('Sprint: this sprint leaves sessions open; archiving was not agreed at its start.');
    }
    const member = requireMember(current, id);
    if ((current.archived ?? []).includes(id)) {
      throw new Refusal(`Sprint: ${id}'s session is already recorded as archived.`);
    }
    const marks = (current?.marks ?? {});
    const held = member.carried.find((c) => marks[c]?.state === 'parked' || marks[c]?.state === 'stopped');
    if (held) throw new Refusal(`Sprint: ${id}'s team member is ${marks[held].state}; its session stays open.`);
    const { catalog } = ctx.backlog();
    const open = member.carried.filter((c) => catalog.find((e) => e.id === c)?.status !== 'shipped');
    if (open.length) {
      throw new Refusal(`Sprint: ${id}'s team member has work not shipped on main — ${open.join(', ')}.`);
    }
    return { ...current, archived: [...(current.archived ?? []), id] };
  });
  return [`Sprint: ${id}'s session is recorded as archived; archive it now.`];
}

function brief(ctx, opts) {
  const sprint = requireSprint(ctx);
  const id = opts.ids[0];
  requireEntry(sprint, id);
  const { carried } = requireMember(sprint, id);
  const backlog = ctx.backlog();
  const items = carried.map((c) => requireInBacklog(backlog, c));
  const specs = [...new Set(items.flatMap((e) => (e.refs ?? []).filter((r) => r.includes('/specs/'))))]
    .map((r) => `\`${r}\``);
  const take = items.length === 1
    ? [`Take the backlog item \`${id}\` (${items[0].title}) in \`feature-catalog.yaml\` to shipped.`]
    : [
      `Take every backlog item of this bundle in \`feature-catalog.yaml\` to shipped:`,
      ...items.map((e) => `- \`${e.id}\` (${e.title})`),
      'They are one plan and one team member: shape, claim and merge them together, and',
      'end with SHIPPED only once every one of them has shipped.',
    ];
  return [
    ...take,
    ...(specs.length ? [`Its design: ${specs.join(', ')}.`] : []),
    '',
    'Follow `.claude/framework/workflow.md`, *Delivering a backlog item*, from the wait for what it',
    'is blocked by or after to the merge: take the merge token yourself and land your own pull',
    'requests. The developer has agreed this sprint, so make the decisions yourself and',
    'report each one. Stop only for what that section allows.',
    '',
    'Run every agent signed in to the plan the developer already pays for, never on a key',
    'billed per use.',
    '',
    'End your last message with exactly one line: SHIPPED, PARKED: <why> or STOPPED: <why>.',
  ];
}

function status(ctx) {
  const sprint = requireSprint(ctx);
  const backlog = ctx.backlog();
  const { byId, pulls } = statuses(ctx, sprint, backlog);
  const shippedPoints = sprint.entries.filter((e) => byId[e.id] === 'shipped').reduce((s, e) => s + e.points, 0);
  const elapsed = ctx.now() - Date.parse(sprint.started);
  const out = [
    `Sprint: started ${sprint.started}, ${hours(elapsed)} h ago; ${shippedPoints} of ${pointsOf(sprint)} effort points shipped, ${sprint.budget} budgeted.`,
    tokenStatus(ctx.root, { env: ctx.env }).line,
  ];
  const tips = branchTips(ctx.root, ctx.env);
  const timed = (s) => s === 'building' || s.startsWith('merging (');
  const age = (id) => ctx.now() - lastMoved(sprint, id, tips);
  const line = (id) => {
    const moved = timed(byId[id]) ? `, last moved ${ago(age(id))} ago` : '';
    return `  ${id} — ${byId[id]}${moved}`;
  };
  const stopped = sprint.entries.filter((e) => needsYou(byId[e.id]));
  if (stopped.length) {
    out.push(`Sprint: needs you — ${stopped.length} stopped or parked.`);
    out.push(...stopped.map((e) => line(e.id)));
  }
  const idle = sprint.entries
    .filter((e) => !needsYou(byId[e.id]) && timed(byId[e.id]) && age(e.id) > IDLE_MINUTES * 60000);
  if (idle.length) {
    out.push(`Sprint: idle — ${idle.length} not moved for over ${IDLE_MINUTES} min.`);
    out.push(...idle.map((e) => line(e.id)));
  }
  if (stopped.length || idle.length) out.push('Sprint: the rest.');
  out.push(...sprint.entries.filter((e) => !needsYou(byId[e.id]) && !idle.includes(e))
    .map((e) => line(e.id)));
  const ready = readyToArchive(ctx, sprint, backlog);
  if (ready.length) {
    out.push(`Sprint: ready to archive, once the decisions each reported are noted — ${ready.join(', ')}.`);
  }
  if (pulls.error) {
    out.push(`Sprint: open pull requests unknown — ${pulls.error}.`);
  } else {
    const ids = sprint.entries.map((e) => e.id);
    const others = pulls.value.filter((p) => !ids.some((id) => String(p.headRefName).includes(id)));
    if (others.length) {
      out.push(`Sprint: other open pull requests — ${others.map((p) => `#${p.number} ${p.headRefName}`).join(', ')}.`);
    }
  }
  const fresh = newSinceStart(sprint, backlog.catalog);
  if (fresh.length) {
    out.push(`Sprint: new in the backlog since the start — ${fresh.map((e) => `${e.id} [${e.type}] ${e.title}`).join('; ')}.`);
  }
  return out;
}

function report(ctx) {
  const sprint = requireSprint(ctx);
  const backlog = ctx.backlog();
  const { byId } = statuses(ctx, sprint, backlog);
  const now = ctx.now();
  const elapsed = now - Date.parse(sprint.started);
  const done = sprint.entries.filter((e) => byId[e.id] === 'shipped');
  const points = done.reduce((s, e) => s + e.points, 0);
  const perHour = elapsed > 0 ? (points / (elapsed / 3600000)).toFixed(1) : '0.0';
  const section = (heading, items) => [heading, ...(items.length ? items : ['  none.'])];
  const reasons = (state) => sprint.entries.filter((e) => byId[e.id].startsWith(`${state}: `))
    .map((e) => `  ${e.id} — ${byId[e.id].slice(state.length + 2)}`);
  const notes = sprint.entries.flatMap((e) => (sprint.notes[e.id] ?? []).map((n) => `  ${e.id} — ${n}`));
  return [
    `Sprint report: ${sprint.started} to ${isoSeconds(now)}, ${hours(elapsed)} h.`,
    `Shipped: ${done.length} backlog items, ${points} effort points, ${perHour} effort points per hour.`,
    ...(done.length ? done.map((e) => `  ${e.id} — ${e.points} pts`) : ['  none.']),
    ...section('Parked, needs your decision:', reasons('parked')),
    ...section('Stopped:', reasons('stopped')),
    ...section('Not done:', sprint.entries.filter((e) => byId[e.id] !== 'shipped' && !needsYou(byId[e.id]))
      .map((e) => `  ${e.id} — ${byId[e.id]}`)),
    ...section('Decisions team members reported:', notes),
    ...section('New backlog items:', newSinceStart(sprint, backlog.catalog)
      .map((e) => `  ${e.id} [${e.type}] — ${e.title}`)),
  ];
}

function end(ctx) {
  const lines = report(ctx);
  updateSprint(ctx.root, ctx.env, () => null);
  return [...lines, hasOrigin(ctx.root, ctx.env)
    ? 'Sprint: ended; the record on origin says no sprint is under way.'
    : 'Sprint: ended; the sprint file is removed.'];
}

/**
 * The team member's wait: ends when nothing it is blocked by or after is open (exit 0), or
 * when a blocker was dropped, parked or stopped (exit 3). An item it is after, directly or
 * through others (following `after` and `blockedBy`), is open while it is neither shipped
 * nor dropped, nor marked parked or stopped, and is `building` or in the sprint; it never
 * parks the wait, only a `blockedBy` blocker does. It reads the backlog afresh every
 * interval and has no time limit. With `opts.once` it checks one time and returns exit 5
 * with a `Still waiting:` line instead of going on. `print` writes a line as it happens.
 */
async function wait(ctx, opts, print) {
  const id = opts.ids[0];
  let told = false;
  for (;;) {
    const backlog = ctx.backlog();
    const entry = requireInBacklog(backlog, id);
    const { sprint } = readSprint(ctx.root, ctx.env);
    const marks = (sprint?.marks ?? {});
    const state = (other) => backlog.catalog.find((e) => e.id === other)?.status;
    const open = [];
    for (const blocker of entry.blockedBy ?? []) {
      if (state(blocker) === 'shipped') continue;
      if (state(blocker) === 'dropped' || ['parked', 'stopped'].includes(marks[blocker]?.state)) {
        return { exit: 3, lines: [`PARKED: depends on ${blocker}`] };
      }
      open.push(blocker);
    }
    const inSprint = new Set((sprint?.entries ?? []).map((e) => e.id));
    const seen = new Set([id]);
    const queue = [id];
    while (queue.length) {
      const from = queue.shift();
      const e = backlog.catalog.find((c) => c.id === from);
      for (const next of [...(e?.after ?? []), ...(e?.blockedBy ?? [])]) {
        if (seen.has(next)) continue;
        seen.add(next);
        const status = state(next);
        if (status === undefined) continue;
        // A shipped or dropped item is done with; what it was after is no longer this one's order.
        if (status !== 'shipped' && status !== 'dropped') queue.push(next);
        if (open.includes(next) || (entry.blockedBy ?? []).includes(next)) continue;
        if (status === 'shipped' || status === 'dropped' || ['parked', 'stopped'].includes(marks[next]?.state)) continue;
        if (status === 'building' || inSprint.has(next)) open.push(next);
      }
    }
    if (!open.length) {
      return { exit: 0, lines: [`Sprint: ${id} can start — nothing it is blocked by or after is still open.`] };
    }
    if (opts.once) {
      return {
        exit: 5,
        lines: [`Still waiting: ${id} is blocked by or after ${open.join(', ')}, which ${open.length === 1 ? 'has' : 'have'} not shipped.`],
      };
    }
    if (!told) {
      print(`Sprint: ${id} waits for ${open.join(', ')} to ship.`);
      told = true;
    }
    await sleep(opts.intervalMs);
  }
}

// ---------------------------------------------------------------- the command line

/** The command, its words and its flags, or null when the line is not understood. */
function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!COMMANDS.includes(command)) return null;
  const opts = { command, ids: [], intervalMs: 30000 };
  for (let i = 0; i < rest.length; i += 1) {
    const word = rest[i];
    if (command === 'mark' || command === 'note' || !word.startsWith('--')) {
      opts.ids.push(word);
    } else if (word === '--once' && command === 'wait') {
      opts.once = true;
    } else if (word === '--model' && command !== 'start' && command !== 'add') {
      return null;
    } else if (['--points', '--way', '--archive', '--interval', '--model'].includes(word) && rest[i + 1] !== undefined) {
      const value = rest[i + 1];
      i += 1;
      if (word === '--points') opts.points = value;
      else if (word === '--way') opts.way = value;
      else if (word === '--archive') opts.archive = value;
      else if (word === '--model') {
        opts.model = value;
        opts.models = [...(opts.models ?? []), value];
      }
      else if (/^\d+(\.\d+)?$/.test(value)) opts.intervalMs = Number(value) * 1000;
      else return null;
    } else {
      return null;
    }
  }
  if (['add', 'drop', 'archive', 'wait', 'brief'].includes(command) && opts.ids.length !== 1) return null;
  if (command === 'mark' && opts.ids.length < 2) return null;
  if (command === 'note' && opts.ids.length < 2) return null;
  return opts;
}

/**
 * Runs one command in the checkout at `root`. `print` is called with each line a wait
 * says while it runs; every other command returns all its lines.
 * @returns {Promise<{ exit: number, lines: string[] }>}
 */
export async function main(argv, { root, env = process.env, print = () => {} } = {}) {
  const opts = parseArgs(argv);
  if (!opts) return { exit: 2, lines: [USAGE] };
  const first = [];
  const told = new Set();
  const ctx = {
    root,
    env,
    now: () => clock(env),
    // Every read of the backlog tells the developer about a fetch that failed, once.
    backlog: () => {
      const backlog = readBacklog(root, env);
      for (const line of backlog.notes.filter((n) => !told.has(n))) {
        told.add(line);
        if (opts.command === 'brief') process.stderr.write(`${line}\n`);
        else if (opts.command === 'wait') print(line);
        else first.push(line);
      }
      return backlog;
    },
  };
  try {
    if (opts.command === 'wait') return await wait(ctx, opts, print);
    const commands = { propose, start, add, drop, mark, note, archive, brief, status, report, end };
    const lines = commands[opts.command](ctx, opts);
    return { exit: 0, lines: [...first, ...lines] };
  } catch (error) {
    if (error instanceof Refusal) return { exit: error.exit, lines: [...first, error.message] };
    throw error;
  }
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
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  const root = top.status === 0 ? top.stdout.trim() : resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const print = (line) => process.stdout.write(`${line}\n`);
  const result = await main(process.argv.slice(2), { root, print });
  result.lines.forEach(print);
  process.exitCode = result.exit;
}
