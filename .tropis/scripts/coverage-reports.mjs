// Shared machinery: no part of this file is project-owned.
/**
 * Fetches each code level's coverage report for the board (framework/DECISIONS.md,
 * FW-082). Each stage job of the pipeline keeps `coverage/<stage>/lcov.info`, when its
 * stage script left one, as the artifact `tropis-coverage-<stage>`; this finds, per
 * level, the newest one taken from the same code as the commit checked out, and
 * downloads it to `<folder>/<level>/lcov.info` for publish-board.mjs --coverage.
 *
 *   node .tropis/scripts/coverage-reports.mjs --into <folder>
 *
 * Run on GitHub from a checkout of the commit to publish, with gh authenticated
 * (templates/github/tropis-board.yml). The same code is the commit itself, or one whose
 * diff to it lists only prose and framework files (pipeline/prose.txt, as the pipeline
 * reads it): the pull request's head for a squash-merged branch, whose stages the main
 * branch's run skips as already passed. A commit not available locally is fetched from
 * origin; one that cannot be is passed over. At most ten artifacts are tried per level.
 *
 * gh only on REST: `gh api` on a REST path and `gh run download`, never GraphQL.
 *
 * Prints one line per level. Exits 0 whatever was found; 2 with a usage line on stderr
 * when the arguments are missing or unknown.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODE_LEVELS } from './coverage.js';
import { isProseAndFramework } from './pipeline.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const NAME = 'coverage-reports';
const USAGE = 'Usage: node .tropis/scripts/coverage-reports.mjs --into <folder>';
const TRIES = 10;

const firstLine = (text) => String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean);
const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
const gh = (args) => spawnSync('gh', args, { cwd: root, encoding: 'utf8' });
/** Why a gh call failed, or null when it succeeded. */
const ghFailure = (r) => {
  if (r.error) return r.error.message;
  if (r.status !== 0) return firstLine(r.stderr) ?? `gh exited ${r.status}`;
  return null;
};

function parseArgs(argv) {
  let into = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--into' && i + 1 < argv.length) into = resolve(argv[i += 1]);
    else return null;
  }
  return into;
}

function readProse() {
  const path = join(root, 'pipeline', 'prose.txt');
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

/** Whether `sha` holds the same code as HEAD. */
function sameCode(sha, head, prose) {
  if (sha === head) return true;
  if (!/^[0-9a-f]{40}$/.test(sha)) return false;
  if (git(['cat-file', '-e', `${sha}^{commit}`]).status !== 0) {
    if (git(['fetch', '--quiet', '--no-write-fetch-head', 'origin', sha]).status !== 0) return false;
    if (git(['cat-file', '-e', `${sha}^{commit}`]).status !== 0) return false;
  }
  const diff = git(['diff', '--name-only', '--no-renames', sha, 'HEAD']);
  if (diff.status !== 0) return false;
  const paths = diff.stdout.split('\n').filter((p) => p !== '');
  return paths.length === 0 || isProseAndFramework(paths, prose);
}

function fetchLevel(level, into, head, prose) {
  const name = `tropis-coverage-${level}`;
  const listed = gh(['api', `repos/{owner}/{repo}/actions/artifacts?name=${name}&per_page=20`]);
  const failed = ghFailure(listed);
  if (failed) return `${NAME}: ${level} could not be fetched — ${failed}`;
  let artifacts;
  try {
    artifacts = JSON.parse(listed.stdout).artifacts ?? [];
  } catch (e) {
    return `${NAME}: ${level} could not be fetched — ${e.message}`;
  }
  const candidates = artifacts
    .filter((a) => a && !a.expired && a.workflow_run?.id != null && typeof a.workflow_run.head_sha === 'string')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, TRIES);
  const chosen = candidates.find((a) => sameCode(a.workflow_run.head_sha, head, prose));
  if (!chosen) return `${NAME}: ${level} has no report for this code`;
  const { id, head_sha: sha } = chosen.workflow_run;
  const dir = join(into, level);
  mkdirSync(dir, { recursive: true });
  const downloaded = gh(['run', 'download', String(id), '--name', name, '--dir', dir]);
  const notDownloaded = ghFailure(downloaded);
  if (notDownloaded) return `${NAME}: ${level} could not be fetched — ${notDownloaded}`;
  return `${NAME}: ${level} from run ${id} at ${sha.slice(0, 7)}`;
}

function main() {
  const into = parseArgs(process.argv.slice(2));
  if (!into) {
    process.stderr.write(`${NAME}: missing or unknown arguments. ${USAGE}\n`);
    return 2;
  }
  const head = git(['rev-parse', 'HEAD']).stdout.trim();
  const prose = readProse();
  for (const level of CODE_LEVELS) console.log(fetchLevel(level, into, head, prose));
  return 0;
}

process.exitCode = main();
