// Shared machinery: no part of this file is project-owned.
/**
 * The backlog report's line naming the plan branches on `origin`, read with
 * `git ls-remote` alone, so it answers on any git host with no host's own tool. Kept out of
 * next.mjs, which runs no process of its own (guards/next-report.test.js).
 */
import { spawnSync } from 'node:child_process';

/**
 * One line naming the plan branches on `origin`, or saying why it could not tell.
 * @param {string} dir The project root.
 * @returns {string}
 */
export function planBranchesLine(dir) {
  const r = spawnSync('git', ['ls-remote', '--heads', 'origin', 'refs/heads/plan/*'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 20000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (r.error || r.status !== 0) {
    const why = (r.stderr ?? '').split('\n').find((l) => l.trim() !== '')
      ?? (r.error ? r.error.message : `git exited ${r.status ?? r.signal}`);
    return `Plan branches on origin: could not tell (${why.trim()}).`;
  }
  const names = r.stdout.split('\n')
    .map((l) => l.split('\t')[1])
    .filter(Boolean)
    .map((ref) => ref.replace(/^refs\/heads\//, ''))
    .sort();
  return names.length === 0
    ? 'Plan branches on origin: none.'
    : `Plan branches on origin: ${names.join(', ')}.`;
}
