// Level: unit
/**
 * Tests scripts/workflow-runners.mjs case by case on invented workflows, Tropis's own
 * workflow templates, the framework steps that pass TROPIS_RUNS_ON to the framework
 * checks, and the setup command and the optional features list that run the script. Not installed: the
 * installed guard, own-workflow-runners.test.js, runs the check on a project; this one
 * runs it on invented workflows. Reads files beside it, never FRAMEWORK_ROOT.
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import {
  MARK, workflowJobs, runnerFindings, projectRunnerFindings,
} from '../scripts/workflow-runners.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const read = (p) => readFileSync(resolve(repo, p), 'utf8');
const SCRIPT = resolve(repo, 'scripts/workflow-runners.mjs');

const SHIPPED = "${{ vars.TROPIS_RUNS_ON && github.event.repository.visibility != 'public' && ((startsWith(vars.TROPIS_RUNS_ON, '[') || startsWith(vars.TROPIS_RUNS_ON, '{')) && fromJSON(vars.TROPIS_RUNS_ON) || vars.TROPIS_RUNS_ON) || 'ubuntu-latest' }}";
const PASSED = "${{ github.event.repository.visibility != 'public' && vars.TROPIS_RUNS_ON || '' }}";

const wf = (file, jobs, on = 'workflow_dispatch') => ({
  file,
  text: `name: X\non: ${on}\njobs:\n${jobs}`,
});
const job = (name, lines) => `  ${name}:\n${lines.map((l) => `    ${l}`).join('\n')}\n`;
const STEPS = ['steps:', '  - run: echo hi'];
const FINDING = (file, name, runsOn) => `.github/workflows/${file}, job ${name}: runs on ${runsOn}, which TROPIS_RUNS_ON does not move. If it is started by hand while someone works, make its runs-on read the variable as Tropis's own workflows do; if it runs unattended or does something irreversible, keep it and write "# Stays on GitHub's runners: <why>" above its runs-on.`;
const INVALID = (file) => `.github/workflows/${file}: not valid YAML, so its jobs' runners were not read`;

describe('the jobs and their runners', () => {
  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('let a job whose runs-on is the shipped expression through', () => {
    const w = wf('a.yml', job('test', [`runs-on: ${SHIPPED}`, ...STEPS]));
    expect(runnerFindings([w])).toEqual([]);
    expect(workflowJobs([w])).toEqual([{
      file: 'a.yml', job: 'test', runsOn: SHIPPED, triggers: ['workflow_dispatch'], reads: true, stays: null,
    }]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('name a job on ubuntu-latest with no comment', () => {
    const w = wf('a.yml', job('test', ['runs-on: ubuntu-latest', ...STEPS]));
    expect(runnerFindings([w])).toEqual([FINDING('a.yml', 'test', 'ubuntu-latest')]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('read the comment above runs-on, on its line, and between the job key and runs-on', () => {
    const places = [
      job('test', ["# Stays on GitHub's runners: nobody watches it  ", 'runs-on: ubuntu-latest', ...STEPS]),
      job('test', ["runs-on: ubuntu-latest # Stays on GitHub's runners: nobody watches it", ...STEPS]),
      job('test', ['name: Nightly', "#Stays on GitHub's runners:   nobody watches it", 'timeout-minutes: 5', 'runs-on: ubuntu-latest', ...STEPS]),
    ];
    for (const jobs of places) {
      const w = wf('a.yml', jobs);
      expect(runnerFindings([w])).toEqual([]);
      expect(workflowJobs([w]).map((j) => j.stays)).toEqual(['nobody watches it']);
    }
    expect(MARK).toBe("Stays on GitHub's runners:");
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('name a job whose comment gives no reason', () => {
    for (const comment of ["# Stays on GitHub's runners:", "# Stays on GitHub's runners:   "]) {
      const w = wf('a.yml', job('test', [comment, 'runs-on: ubuntu-latest', ...STEPS]));
      expect(runnerFindings([w])).toEqual([FINDING('a.yml', 'test', 'ubuntu-latest')]);
    }
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('read a comment only for the job it sits in, up to its runs-on line', () => {
    const before = wf('a.yml',
      job('first', ["# Stays on GitHub's runners: deploys", 'runs-on: ubuntu-latest', ...STEPS])
      + job('second', ['runs-on: ubuntu-latest', ...STEPS]));
    expect(runnerFindings([before])).toEqual([FINDING('a.yml', 'second', 'ubuntu-latest')]);

    const after = wf('a.yml',
      job('first', ['runs-on: ubuntu-latest', "# Stays on GitHub's runners: deploys", ...STEPS])
      + job('second', ["# Stays on GitHub's runners: scheduled", 'runs-on: ubuntu-latest', ...STEPS]));
    expect(runnerFindings([after])).toEqual([FINDING('a.yml', 'first', 'ubuntu-latest')]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('skip a job that calls a workflow, and name a list of labels', () => {
    const calls = wf('a.yml', job('pipeline', ['uses: ./.github/workflows/tropis-pipeline.yml']));
    expect(workflowJobs([calls])).toEqual([]);
    expect(runnerFindings([calls])).toEqual([]);

    const labels = wf('b.yml', job('test', ['runs-on: [self-hosted, linux]', ...STEPS]));
    expect(runnerFindings([labels])).toEqual([FINDING('b.yml', 'test', '["self-hosted","linux"]')]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('name a file that does not parse, then the other files', () => {
    const broken = { file: 'a.yml', text: 'name: X\njobs: [unclosed\n' };
    const other = wf('b.yml', job('test', ['runs-on: ubuntu-latest', ...STEPS]));
    expect(workflowJobs([broken, other])[0]).toEqual({ file: 'a.yml', failed: true });
    expect(runnerFindings([broken, other])).toEqual([INVALID('a.yml'), FINDING('b.yml', 'test', 'ubuntu-latest')]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('give every trigger of the workflow, manual ones included', () => {
    const w = wf('a.yml', job('test', ['runs-on: ubuntu-latest', ...STEPS]),
      '\n  schedule:\n    - cron: "0 3 * * *"\n  workflow_dispatch:\n  push:\n    branches: [main]');
    expect(workflowJobs([w]).map((j) => j.triggers)).toEqual([['schedule', 'workflow_dispatch', 'push']]);
  });
});

describe('the check on a project', () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'workflow-runners-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const put = (w) => {
    mkdirSync(join(dir, '.github/workflows'), { recursive: true });
    writeFileSync(join(dir, '.github/workflows', w.file), w.text);
  };

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('checks only while TROPIS_RUNS_ON is set', () => {
    put(wf('a.yml', job('test', ['runs-on: ubuntu-latest', ...STEPS])));
    expect(projectRunnerFindings(dir, {})).toEqual([]);
    expect(projectRunnerFindings(dir, { TROPIS_RUNS_ON: '' })).toEqual([]);
    expect(projectRunnerFindings(dir, { TROPIS_RUNS_ON: '  ' })).toEqual([]);
    expect(projectRunnerFindings(dir, { TROPIS_RUNS_ON: 'self-hosted' })).toEqual([FINDING('a.yml', 'test', 'ubuntu-latest')]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('finds nothing in a project with no workflows', () => {
    expect(projectRunnerFindings(dir, { TROPIS_RUNS_ON: 'self-hosted' })).toEqual([]);
  });

  const run = () => spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8', env: { ...process.env, TROPIS_RUNS_ON: '' } });

  // covers unit: own-workflows-follow-the-chosen-runner#3
  it('lists, on the command line, each job that does not read the variable', () => {
    put(wf('a.yml', job('test', ['runs-on: ubuntu-latest', ...STEPS])));
    put(wf('b.yml', job('nightly', ["# Stays on GitHub's runners: runs unattended", 'runs-on: ubuntu-latest', ...STEPS]),
      '\n  schedule:\n    - cron: "0 3 * * *"'));
    put(wf('c.yml', job('lint', [`runs-on: ${SHIPPED}`, ...STEPS])));
    const result = run();
    expect(result.status).toBe(0);
    expect(result.stdout).toBe([
      'a.yml, job test (started by: workflow_dispatch): runs on ubuntu-latest, which TROPIS_RUNS_ON does not move',
      "b.yml, job nightly (started by: schedule): stays on GitHub's runners: runs unattended",
      '',
    ].join('\n'));
  });

  // covers unit: own-workflows-follow-the-chosen-runner#3
  it('says so, on the command line, when every job reads the variable', () => {
    put(wf('c.yml', job('lint', [`runs-on: ${SHIPPED}`, ...STEPS])));
    const result = run();
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("Every job of the project's own workflows reads TROPIS_RUNS_ON.\n");
  });
});

describe("Tropis's own workflows", () => {
  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('pass the check', () => {
    const files = [
      ...readdirSync(resolve(repo, 'templates/github')).filter((f) => /\.ya?ml$/.test(f)).map((f) => `templates/github/${f}`),
      'templates/pipeline-caller.yml', 'templates/staging-caller.yml', 'templates/one-test-caller.yml',
    ];
    expect(files.length).toBeGreaterThan(3);
    expect(runnerFindings(files.map((file) => ({ file, text: read(file) })))).toEqual([]);
  });

  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('pass TROPIS_RUNS_ON to the framework checks in both framework steps', () => {
    const pipeline = YAML.parse(read('templates/github/tropis-pipeline.yml'));
    const step = pipeline.jobs.plan.steps.find((s) => s.id === 'framework');
    expect(step.env?.TROPIS_RUNS_ON).toBe(PASSED);

    const checks = YAML.parse(read('templates/github/tropis-framework-checks.yml'));
    const run = checks.jobs.checks.steps.find((s) => s.run === 'node .tropis/scripts/pipeline.mjs run framework');
    expect(run.env?.TROPIS_RUNS_ON).toBe(PASSED);
  });
});

describe('setup and update', () => {
  // covers unit: own-workflows-follow-the-chosen-runner#3
  // covers unit: update-offers-how-to-adopt-each-new-feature#6
  // An update runs it through the list of optional features.
  it.each(['commands/bootstrap.md', 'templates/optional-features.yaml'])('%s runs it', (path) => {
    const text = read(path);
    expect(text).toContain('node .tropis/scripts/workflow-runners.mjs');
    expect(text).toContain('actions/variables/TROPIS_RUNS_ON');
  });
});
