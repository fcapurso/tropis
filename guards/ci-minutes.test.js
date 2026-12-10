// Level: unit
/**
 * What the pipeline cost per merged pull request: billed minutes by workflow and job,
 * each job rounded up to a whole minute, re-run attempts counted once each, calls retried
 * and lists read page by page, two windows compared, and a public repository labelled.
 *
 * Runs the shipped ci-minutes.mjs in a throwaway repository whose origin is a GitHub
 * address, against a stub gh placed first on PATH, as main-status.test.js does, so
 * nothing here reaches GitHub. The counting functions are also called directly.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { billedMinutes, parseArgs } from '../scripts/ci-minutes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(resolve(here, '..'), 'scripts/ci-minutes.mjs');

// Logs every call as one line. Only `api <path>` is answered. `repos/{owner}/{repo}`
// alone answers repo.json. Any other path is keyed by its characters other than letters
// and digits turned to `_`: when fail-<key> holds k, its first k calls fail with an HTTP
// 502 on stderr; otherwise it answers a-<key>.json when that exists, else an empty page
// of its kind (runs, jobs or pull requests). Anything else exits 99.
const STUB_GH = `#!/usr/bin/env bash
echo "$*" >> "$STUB_DIR/gh.log"
if [ "$1" != api ] || [ $# -ne 2 ]; then echo "stub gh: unexpected call: $*" >&2; exit 99; fi
path="$2"
if [ "$path" = 'repos/{owner}/{repo}' ]; then cat "$STUB_DIR/repo.json"; exit 0; fi
key=$(printf '%s' "$path" | tr -c 'A-Za-z0-9' '_')
if [ -f "$STUB_DIR/fail-$key" ]; then
  n=$(( $(cat "$STUB_DIR/count-$key" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STUB_DIR/count-$key"
  if [ "$n" -le "$(cat "$STUB_DIR/fail-$key")" ]; then echo "gh: Server Error (HTTP 502)" >&2; exit 1; fi
fi
if [ -f "$STUB_DIR/a-$key.json" ]; then cat "$STUB_DIR/a-$key.json"; exit 0; fi
case "$path" in
  'repos/{owner}/{repo}/actions/runs?created='*) echo '{"total_count":0,"workflow_runs":[]}'; exit 0 ;;
  'repos/{owner}/{repo}/actions/runs/'*'/jobs?filter=all&'*) echo '{"total_count":0,"jobs":[]}'; exit 0 ;;
  'repos/{owner}/{repo}/pulls?state=closed&base='*) echo '[]'; exit 0 ;;
esac
echo "stub gh: unexpected call: $*" >&2
exit 99
`;

const runsPath = (day, page = 1) => `repos/{owner}/{repo}/actions/runs?created=${day}&per_page=100&page=${page}`;
const jobsPath = (id, page = 1) => `repos/{owner}/{repo}/actions/runs/${id}/jobs?filter=all&per_page=100&page=${page}`;
const pullsPath = (page = 1) => `repos/{owner}/{repo}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100&page=${page}`;
const keyOf = (path) => path.replace(/[^A-Za-z0-9]/g, '_');

const runOf = (id, name, extra = {}) => ({ id, name, status: 'completed', run_attempt: 1, ...extra });
// A job of `seconds` starting at 10:00:00 on 2026-11-01.
const jobOf = (id, name, seconds, extra = {}) => ({
  id,
  name,
  run_attempt: 1,
  started_at: '2026-11-01T10:00:00Z',
  completed_at: new Date(Date.parse('2026-11-01T10:00:00Z') + seconds * 1000).toISOString(),
  ...extra,
});
const skipped = (id) => jobOf(id, `skipped ${id}`, 0, { completed_at: '2026-11-01T09:59:59Z' });
const pullOf = (number, mergedAt, updatedAt = mergedAt) => ({ number, merged_at: mergedAt, updated_at: updatedAt });

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

describe('billed minutes of a job', () => {
  // covers unit: billed-ci-minutes-per-merged-pull-request#2
  it('rounds each job up to a whole minute and gives a job with no time none', () => {
    expect(billedMinutes(jobOf(1, 'a', 1))).toBe(1);
    expect(billedMinutes(jobOf(1, 'a', 60))).toBe(1);
    expect(billedMinutes(jobOf(1, 'a', 61))).toBe(2);
    expect(billedMinutes(jobOf(1, 'a', 30, { completed_at: null }))).toBe(0);
    expect(billedMinutes(skipped(1))).toBe(0);
  });
});

describe('the command line', () => {
  it('takes one window, or two with --compare', () => {
    expect(parseArgs(['2026-11-01', '2026-11-30'])).toEqual({ windows: [{ from: '2026-11-01', to: '2026-11-30' }] });
    expect(parseArgs(['2026-11-01', '2026-11-01', '--compare', '2026-12-01', '2026-12-31'])).toEqual({
      windows: [{ from: '2026-11-01', to: '2026-11-01' }, { from: '2026-12-01', to: '2026-12-31' }],
    });
  });

  it('refuses what it does not understand', () => {
    for (const argv of [
      [],
      ['2026-11-01'],
      ['2026-11-02', '2026-11-01'],
      ['2026-02-30', '2026-03-01'],
      ['2026-11-1', '2026-11-02'],
      ['2026-11-01', '2026-11-02', '--verbose'],
      ['2026-11-01', '2026-11-02', '--compare', '2026-12-01'],
      ['2026-11-01', '2026-11-02', '--compare', '2026-12-02', '2026-12-01'],
      ['2026-11-01', '2026-11-02', '--other', '2026-12-01', '2026-12-02'],
    ]) expect(parseArgs(argv)).toBeNull();
  });
});

describe('CI minutes per merged pull request', () => {
  let dir;
  let repo;
  let env;
  const log = () => readFileSync(join(dir, 'gh.log'), 'utf8');
  const answer = (path, value) => writeFileSync(join(dir, `a-${keyOf(path)}.json`), JSON.stringify(value));
  const failFirst = (path, times) => writeFileSync(join(dir, `fail-${keyOf(path)}`), String(times));
  const runs = (day, list, page = 1) => answer(runsPath(day, page), { total_count: list.length, workflow_runs: list });
  const jobs = (id, list, page = 1) => answer(jobsPath(id, page), { total_count: list.length, jobs: list });
  const pulls = (list) => answer(pullsPath(), list);
  const cli = (...args) => spawnSync('node', [script, ...args], { cwd: repo, env, encoding: 'utf8' });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ci-minutes-'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin/gh'), STUB_GH);
    chmodSync(join(dir, 'bin/gh'), 0o755);
    writeFileSync(join(dir, 'gh.log'), '');
    writeFileSync(join(dir, 'repo.json'), JSON.stringify({ full_name: 'acme/example', default_branch: 'main', private: true }));
    repo = join(dir, 'repo');
    mkdirSync(repo);
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'seed');
    git(repo, 'remote', 'add', 'origin', 'https://github.com/acme/example.git');
    env = {
      ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, STUB_DIR: dir, CI_MINUTES_RETRY_MS: '0',
    };
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  // Two days, two workflows: Pipeline bills plan 1 + 2 and checks 6 + 4, Nightly bills
  // sweep 3. Of four closed pull requests two merged in the window.
  const twoDays = () => {
    runs('2026-11-01', [runOf(1, 'Pipeline'), runOf(2, 'Nightly')]);
    runs('2026-11-02', [runOf(3, 'Pipeline')]);
    jobs(1, [jobOf(11, 'pipeline / plan', 20), jobOf(12, 'pipeline / framework / checks', 330), skipped(13)]);
    jobs(2, [jobOf(21, 'sweep', 180)]);
    jobs(3, [jobOf(31, 'pipeline / plan', 61), jobOf(32, 'pipeline / framework / checks', 240)]);
    pulls([
      pullOf(4, '2026-11-02T10:00:00Z'),
      pullOf(2, '2026-10-31T23:59:59Z', '2026-11-01T00:00:01Z'),
      pullOf(3, '2026-11-01T00:00:00Z'),
      pullOf(1, null, '2026-10-31T12:00:00Z'),
    ]);
  };

  // covers unit: billed-ci-minutes-per-merged-pull-request#1
  it('prints minutes per merged pull request by workflow and job, and the total', () => {
    twoDays();
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toBe([
      'CI minutes for acme/example, 2026-11-01 to 2026-11-02: 16 billed minutes over 3 runs, 2 pull requests merged, 8.0 minutes per merged pull request.',
      '',
      'Workflow / job                   Minutes  Per merged pull request',
      'Pipeline                              13                      6.5',
      '  pipeline / framework / checks       10                      5.0',
      '  pipeline / plan                      3                      1.5',
      'Nightly                                3                      1.5',
      '  sweep                                3                      1.5',
      'Total                                 16                      8.0',
      '',
    ].join('\n'));
  });

  it('says so when no pull request merged in the window', () => {
    twoDays();
    pulls([pullOf(1, null, '2026-11-01T12:00:00Z')]);
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('16 billed minutes over 3 runs, no pull request merged.\n');
    expect(r.stdout).toContain('\nTotal                                 16                        -\n');
  });

  it('says how many runs had not finished', () => {
    twoDays();
    runs('2026-11-02', [runOf(3, 'Pipeline', { status: 'in_progress' })]);
    jobs(3, [jobOf(31, 'pipeline / plan', 61), jobOf(32, 'pipeline / framework / checks', 30, { completed_at: null })]);
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.stdout.split('\n')[1]).toBe('1 run had not finished; only their finished jobs are counted.');
    expect(r.stdout).toContain('12 billed minutes over 3 runs');
  });

  // covers unit: billed-ci-minutes-per-merged-pull-request#2
  it('counts a re-run job once per attempt and a job id repeated across pages once', () => {
    runs('2026-11-01', [runOf(5, 'Pipeline', { run_attempt: 2 })]);
    const filler = Array.from({ length: 97 }, (_, i) => skipped(100 + i));
    jobs(5, [
      jobOf(1, 'pipeline / plan', 90),
      jobOf(2, 'pipeline / unit', 45),
      jobOf(3, 'pipeline / gate', 10),
      ...filler,
    ]);
    jobs(5, [jobOf(4, 'pipeline / unit', 150, { run_attempt: 2 }), jobOf(1, 'pipeline / plan', 90)], 2);
    pulls([pullOf(1, '2026-11-01T12:00:00Z')]);
    const r = cli('2026-11-01', '2026-11-01');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('7 billed minutes over 1 run, 1 pull request merged, 7.0 minutes per merged pull request.');
    expect(r.stdout).toMatch(/\n {2}pipeline \/ unit +4 +4\.0\n/);
    expect(r.stdout).toMatch(/\n {2}pipeline \/ plan +2 +2\.0\n/);
    expect(r.stdout).toMatch(/\n {2}pipeline \/ gate +1 +1\.0\n/);
    expect(log()).toContain(`api ${jobsPath(5, 2)}\n`);
    expect(log()).not.toContain(jobsPath(5, 3));
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#5
  it("counts a re-run attempt's copy of a job once, whatever id it lists it under", () => {
    runs('2026-11-01', [runOf(6, 'Pipeline', { run_attempt: 2 })]);
    jobs(6, [
      jobOf(61, 'pipeline / plan', 90, { runner_name: 'GitHub Actions 1' }),
      jobOf(62, 'pipeline / plan', 90, { run_attempt: 2, runner_name: 'GitHub Actions 1' }),
      jobOf(63, 'pipeline / unit', 45, {
        run_attempt: 2,
        runner_name: 'GitHub Actions 2',
        started_at: '2026-11-01T10:05:00Z',
        completed_at: '2026-11-01T10:05:45Z',
      }),
    ]);
    pulls([pullOf(1, '2026-11-01T12:00:00Z')]);
    const r = cli('2026-11-01', '2026-11-01');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/\n {2}pipeline \/ plan +2 +2\.0\n/);
    expect(r.stdout).toMatch(/\n {2}pipeline \/ unit +1 +1\.0\n/);
    expect(r.stdout).toContain('3 billed minutes over 1 run');
  });

  // covers unit: billed-ci-minutes-per-merged-pull-request#3
  it('repeats a failed call and gets the figures right', () => {
    twoDays();
    failFirst(jobsPath(2), 2);
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('16 billed minutes over 3 runs, 2 pull requests merged, 8.0 minutes per merged pull request.');
    expect(log().split('\n').filter((l) => l === `api ${jobsPath(2)}`)).toHaveLength(3);
  });

  // covers unit: billed-ci-minutes-per-merged-pull-request#3
  it('gives up after three failures, naming the call', () => {
    twoDays();
    failFirst(jobsPath(2), 3);
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe(`CI minutes: could not tell — ${jobsPath(2)}: gh failed: gh: Server Error (HTTP 502).\n`);
    expect(log().split('\n').filter((l) => l === `api ${jobsPath(2)}`)).toHaveLength(3);
  });

  // covers unit: billed-ci-minutes-per-merged-pull-request#3
  it('reads a long list page by page and stops after a short page, never with --paginate', () => {
    runs('2026-11-01', Array.from({ length: 100 }, (_, i) => runOf(1000 + i, 'Pipeline')));
    runs('2026-11-01', [runOf(2000, 'Pipeline')], 2);
    jobs(2000, [jobOf(1, 'pipeline / plan', 30)]);
    pulls([pullOf(1, '2026-11-01T12:00:00Z')]);
    const r = cli('2026-11-01', '2026-11-01');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('1 billed minute over 101 runs');
    expect(log()).toContain(`api ${runsPath('2026-11-01', 2)}\n`);
    expect(log()).not.toContain(runsPath('2026-11-01', 3));
    expect(log()).toContain(`api ${jobsPath(1099)}\n`);
    expect(log()).not.toContain('--paginate');
  });

  it('stops reading pull requests once a page reaches back before the window', () => {
    twoDays();
    pulls(Array.from({ length: 100 }, (_, i) => pullOf(200 - i, null, '2026-10-31T12:00:00Z')));
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.status).toBe(0);
    expect(log()).not.toContain(pullsPath(2));
  });

  // covers unit: billed-ci-minutes-per-merged-pull-request#4
  it('compares two windows, with the change per merged pull request', () => {
    runs('2026-11-01', [runOf(1, 'Pipeline'), runOf(2, 'Nightly')]);
    jobs(1, [jobOf(11, 'pipeline / plan', 120)]);
    jobs(2, [jobOf(21, 'sweep', 240)]);
    runs('2026-12-01', [runOf(3, 'Pipeline')]);
    jobs(3, [jobOf(31, 'pipeline / plan', 60), jobOf(32, 'pipeline / checks', 180)]);
    pulls([
      pullOf(9, '2026-12-01T05:00:00Z'),
      pullOf(8, '2026-11-01T06:00:00Z'),
      pullOf(7, '2026-11-01T05:00:00Z'),
    ]);
    const r = cli('2026-11-01', '2026-11-01', '--compare', '2026-12-01', '2026-12-01');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const lines = r.stdout.split('\n');
    expect(lines.slice(0, 3)).toEqual([
      'CI minutes for acme/example, 2026-11-01 to 2026-11-01: 6 billed minutes over 2 runs, 2 pull requests merged, 3.0 minutes per merged pull request.',
      'CI minutes for acme/example, 2026-12-01 to 2026-12-01: 4 billed minutes over 1 run, 1 pull request merged, 4.0 minutes per merged pull request.',
      '',
    ]);
    expect(lines[3]).toBe('Workflow / job       Minutes  Per merged pull request  Minutes  Per merged pull request  Change per merged pull request');
    const row = (line) => line.trim().split(/\s{2,}/);
    expect(lines.slice(4, 10).map(row)).toEqual([
      ['Pipeline', '2', '1.0', '4', '4.0', '+3.0'],
      ['pipeline / checks', '0', '0.0', '3', '3.0', '+3.0'],
      ['pipeline / plan', '2', '1.0', '1', '1.0', '0.0'],
      ['Nightly', '4', '2.0', '0', '0.0', '-2.0'],
      ['sweep', '4', '2.0', '0', '0.0', '-2.0'],
      ['Total', '6', '3.0', '4', '4.0', '+1.0'],
    ]);
  });

  // covers unit: billed-ci-minutes-per-merged-pull-request#5
  it('says on a public repository that the figures are what the runs would bill', () => {
    const line = 'This repository is public, so GitHub bills none of this: the figures are what the same runs would bill on a private repository.';
    twoDays();
    expect(cli('2026-11-01', '2026-11-02').stdout).not.toContain(line);
    writeFileSync(join(dir, 'repo.json'), JSON.stringify({ full_name: 'acme/example', default_branch: 'main', private: false }));
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[1]).toBe(line);
  });

  it('asks nothing when origin is not on GitHub', () => {
    git(repo, 'remote', 'set-url', 'origin', 'https://example.com/acme/example.git');
    const r = cli('2026-11-01', '2026-11-02');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('CI minutes: could not tell — origin is not on GitHub.\n');
    expect(log()).toBe('');
  });

  it('prints the usage and asks nothing for a command line it does not understand', () => {
    const r = cli('2026-11-02', '2026-11-01');
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage: node .tropis/scripts/ci-minutes.mjs <from> <to> [--compare <from> <to>]');
    expect(log()).toBe('');
  });
});
