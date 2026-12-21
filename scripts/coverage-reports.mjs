// Shared machinery: no part of this file is project-owned.
/**
 * The newest code coverage report of each stage for the code on the main branch
 * (framework/DECISIONS.md, FW-135), for the testing page. GitHub only: the pipeline keeps
 * each stage's `coverage/<stage>/` as the run's artifact `tropis-coverage-<stage>`.
 *
 * A push to the main branch skips the code stages when the code already passed, so the
 * main branch's own runs rarely carry a report. A report is for the code on the main
 * branch when its run's commit differs from the main branch only in files the pipeline
 * counts as prose or framework (`isProseAndFramework`, with pipeline/prose.txt), the
 * same test the pipeline uses to skip the stages. Of the newest 100 artifacts, each
 * stage takes the newest such report that has not expired, trying at most 10.
 *
 * A report is downloaded into docs/testing/reports/<stage>/, beside a report.json naming
 * its artifact, run and commits, and used again while the same artifact is the newest.
 * Nothing here throws: a stage that cannot be read is `not measured`, with why.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CODE_LEVELS, lcovRows } from './coverage.js';
import { originOnGitHub } from './main-status.mjs';
import { isProseAndFramework } from './pipeline.mjs';

export const REPORTS_DIR = 'docs/testing/reports';
const ARTIFACTS = 100;
const TRIES = 10;
const BUFFER = 64 * 1024 * 1024;

const firstLine = (text) => String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean);
const notMeasured = (stage, why) => ({ stage, state: 'not measured', why });

/** gh's answer, parsed as JSON unless `raw`, as { value }, or { error } saying why there is none. */
function askGh(root, args, { env, timeoutMs, raw = false }) {
  const r = spawnSync('gh', args, { cwd: root, env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: BUFFER });
  if (r.error?.code === 'ENOENT') return { error: 'gh is not installed' };
  if (r.error?.code === 'ETIMEDOUT') return { error: `gh did not answer within ${timeoutMs / 1000} seconds` };
  if (r.error) return { error: `gh could not run: ${r.error.message}` };
  if (r.status !== 0) return { error: `gh failed: ${(firstLine(r.stderr) ?? `exit ${r.status}`).replace(/\.$/, '')}` };
  if (raw) return { value: r.stdout };
  try {
    return { value: JSON.parse(r.stdout) };
  } catch {
    return { error: 'gh answered with something other than JSON' };
  }
}

// A fetch reaches the network, so it is bounded as gh is: a hung fetch must not hang the build.
const git = (root, args, env, timeoutMs) => spawnSync('git', args, {
  cwd: root, env, encoding: 'utf8', maxBuffer: BUFFER, ...(timeoutMs ? { timeout: timeoutMs } : {}),
});

/** The first file named lcov.info under `dir`, depth first; null when none. */
function findLcov(dir) {
  if (!existsSync(dir)) return null;
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (name === 'lcov.info' && statSync(path).isFile()) return path;
  }
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      const found = findLcov(path);
      if (found) return found;
    }
  }
  return null;
}

/** Whether `sha`'s code is the main branch's: no difference, or prose and framework alone. */
function sameCode(root, sha, main, proseText, env, timeoutMs) {
  if (git(root, ['cat-file', '-e', `${sha}^{commit}`], env).status !== 0) {
    git(root, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin', sha], env, timeoutMs);
    if (git(root, ['cat-file', '-e', `${sha}^{commit}`], env).status !== 0) return false;
  }
  // --no-renames, as the pipeline's own test: a code file moved onto a prose path is code.
  const diff = git(root, ['diff', '--no-renames', '--name-only', sha, main], env);
  if (diff.status !== 0) return false;
  const paths = diff.stdout.split('\n').filter(Boolean);
  return paths.length === 0 || isProseAndFramework(paths, proseText);
}

/** The report of one artifact, downloaded unless report.json already names it. */
function readReport(root, stage, artifact, main, options) {
  const dir = join(root, REPORTS_DIR, stage);
  const record = join(dir, 'report.json');
  let held = null;
  try {
    held = JSON.parse(readFileSync(record, 'utf8'));
  } catch {
    held = null;
  }
  const run = artifact.workflow_run?.id;
  const sha = artifact.workflow_run?.head_sha;
  if (held?.artifact !== artifact.id) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const got = askGh(root, ['run', 'download', String(run), '-n', artifact.name, '-D', dir], { ...options, raw: true });
    if (got.error) return notMeasured(stage, `could not download run ${run}'s report: ${got.error}`);
    writeFileSync(record, `${JSON.stringify({ artifact: artifact.id, run, sha, main }, null, 2)}\n`);
  }
  const lcov = findLcov(dir);
  if (!lcov) return notMeasured(stage, `run ${run}'s report holds no lcov.info`);
  return { stage, state: 'measured', run, sha, main, rows: lcovRows(readFileSync(lcov, 'utf8')) };
}

/**
 * One answer per stage of CODE_LEVELS, in that order.
 * @param {string} root
 * @param {{ env?: NodeJS.ProcessEnv, offline?: boolean, timeoutMs?: number }} [options]
 * @returns {({ stage: string, state: 'measured', run: number, sha: string, main: string, rows: object[] } | { stage: string, state: 'not measured', why: string })[]}
 */
export function newestReports(root, { env = process.env, offline = false, timeoutMs = 60000 } = {}) {
  const all = (why) => CODE_LEVELS.map((stage) => notMeasured(stage, why));
  if (offline) return all('not asked: built with --offline');
  const origin = originOnGitHub(root, env);
  if (origin.error) return all(origin.error);
  const options = { env, timeoutMs };
  const repo = askGh(root, ['api', 'repos/{owner}/{repo}'], options);
  if (repo.error) return all(repo.error);
  const branch = repo.value?.default_branch;
  if (typeof branch !== 'string' || branch === '') return all('GitHub named no default branch');
  const fetched = git(root, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin',
    `+refs/heads/${branch}:refs/remotes/origin/${branch}`], env, timeoutMs);
  if (fetched.error?.code === 'ETIMEDOUT') return all(`git fetch did not answer within ${timeoutMs / 1000} seconds`);
  if (fetched.status !== 0) return all(`could not fetch origin's ${branch}: ${firstLine(fetched.stderr) ?? `exit ${fetched.status}`}`);
  const main = git(root, ['rev-parse', `refs/remotes/origin/${branch}`], env).stdout.trim();
  const listed = askGh(root, ['api', `repos/{owner}/{repo}/actions/artifacts?per_page=${ARTIFACTS}`], options);
  if (listed.error) return all(listed.error);
  const artifacts = Array.isArray(listed.value?.artifacts) ? listed.value.artifacts : [];
  const proseFile = join(root, 'pipeline/prose.txt');
  const proseText = existsSync(proseFile) ? readFileSync(proseFile, 'utf8') : null;
  return CODE_LEVELS.map((stage) => {
    const candidates = artifacts
      .filter((a) => a?.name === `tropis-coverage-${stage}` && !a.expired && a.workflow_run?.head_sha)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, TRIES);
    if (candidates.length === 0) return notMeasured(stage, `no tropis-coverage-${stage} report among the newest ${ARTIFACTS} artifacts`);
    const found = candidates.find((a) => sameCode(root, a.workflow_run.head_sha, main, proseText, env, timeoutMs));
    if (!found) return notMeasured(stage, `none of the newest ${candidates.length} tropis-coverage-${stage} reports is for the code on ${branch}`);
    return readReport(root, stage, found, main, options);
  });
}
