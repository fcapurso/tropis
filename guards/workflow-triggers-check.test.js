// Level: unit
/**
 * Tests scripts/workflow-triggers.js case by case, Tropis's own workflow templates and
 * this repository's own workflows, and the tests rule's section on what may start a
 * workflow. Not installed: the installed guard, workflow-triggers.test.js, runs the check
 * on a project; this one runs it on invented workflows. Reads files beside it, never
 * FRAMEWORK_ROOT.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { automaticEvents, triggerFindings, projectFindings } from '../scripts/workflow-triggers.js';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const read = (p) => readFileSync(resolve(repo, p), 'utf8');
const ID = 'a-workflow-starts-only-when-it-may-have-work';

const RECORD = '.github/workflow-triggers.yaml';
const wf = (file, on, extra = '') => ({
  file,
  text: `name: X\non:\n${on}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n${extra}`,
});
const entry = (workflow, event, extra = {}) => ({
  workflow, event, starts: 'often', bills: 'little', why: 'because', ...extra,
});
const record = (...entries) => `triggers: ${JSON.stringify(entries)}\n`;
const NO_ENTRY = (file, event) => `.github/workflows/${file}, ${event}: starts this workflow and has no entry in .github/workflow-triggers.yaml. Add one saying how often it starts, what it bills for each merged pull request and why.`;
const UNFILTERED = (file, event) => `.github/workflows/${file}, ${event}: has no branch, path or tag filter, so every ${event} starts it. Filter it by branches, paths or tags, or record an exception saying why it needs none.`;
const CHAINED = (file) => `.github/workflows/${file}, workflow_run: starts this workflow after every run of the workflows it names, however that run ended. Put the work in that workflow, as a job that needs the one it waits on, or record an exception saying why it cannot.`;
const NOTHING = (n, workflow, event) => `.github/workflow-triggers.yaml, entry ${n}: records ${workflow}, ${event}, which starts nothing in .github/workflows. Remove the entry, or restore the trigger.`;

describe('automaticEvents', () => {
  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('reads a string, a list and a map, and leaves out the manual events', () => {
    expect(automaticEvents('push')).toEqual(['push']);
    expect(automaticEvents(['push', 'workflow_dispatch', 'schedule'])).toEqual(['push', 'schedule']);
    expect(automaticEvents({ workflow_call: null, issues: {}, workflow_dispatch: null, push: null })).toEqual(['issues', 'push']);
    expect(automaticEvents(null)).toEqual([]);
    expect(automaticEvents(3)).toEqual([]);
  });
});

describe('the findings', () => {
  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('are none with no workflows and no record', () => {
    expect(triggerFindings([], null)).toEqual([]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name an automatic trigger that has no record', () => {
    expect(triggerFindings([wf('a.yml', '  schedule:\n    - cron: "0 3 * * *"')], null)).toEqual([NO_ENTRY('a.yml', 'schedule')]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('need no entry for workflow_dispatch and workflow_call, and one for schedule, issues and repository_dispatch', () => {
    expect(triggerFindings([wf('a.yml', '  workflow_dispatch:\n  workflow_call:')], null)).toEqual([]);
    for (const event of ['schedule', 'issues', 'repository_dispatch']) {
      expect(triggerFindings([wf('a.yml', `  ${event}:`)], null)).toEqual([NO_ENTRY('a.yml', event)]);
      expect(triggerFindings([wf('a.yml', `  ${event}:`)], record(entry('a.yml', event)))).toEqual([]);
    }
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name an unfiltered push in any of its three forms', () => {
    const rec = record(entry('a.yml', 'push'));
    for (const on of ['  push', '  [push]', '  push:']) {
      const text = on.trim() === 'push' ? 'name: X\non: push\njobs: {}\n'
        : on.trim() === '[push]' ? 'name: X\non: [push]\njobs: {}\n'
          : 'name: X\non:\n  push:\njobs: {}\n';
      expect(triggerFindings([{ file: 'a.yml', text }], rec)).toEqual([UNFILTERED('a.yml', 'push')]);
    }
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('let a filtered trigger through', () => {
    const cases = [
      ['push', '  push:\n    branches: [main]'],
      ['push', '  push:\n    tags: ["v*"]'],
      ['pull_request', '  pull_request:\n    paths: ["src/**"]'],
      ['pull_request', '  pull_request:\n    branches-ignore: [wip]'],
    ];
    for (const [event, on] of cases) {
      expect(triggerFindings([wf('a.yml', on)], record(entry('a.yml', event)))).toEqual([]);
    }
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name a pull request trigger with only types, unless the workflow calls the pipeline', () => {
    const on = '  pull_request:\n    types: [opened]';
    const rec = record(entry('a.yml', 'pull_request'));
    expect(triggerFindings([wf('a.yml', on)], rec)).toEqual([UNFILTERED('a.yml', 'pull_request')]);
    const caller = { file: 'a.yml', text: 'name: X\non:\n  pull_request:\n    types: [opened]\njobs:\n  p:\n    uses: ./.github/workflows/tropis-pipeline.yml\n' };
    expect(triggerFindings([caller], rec)).toEqual([]);
    const projectCaller = { file: 'a.yml', text: caller.text.replace('tropis-pipeline', 'project-pipeline') };
    expect(triggerFindings([projectCaller], rec)).toEqual([]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name an unfiltered pull_request_target', () => {
    expect(triggerFindings([wf('a.yml', '  pull_request_target:')], record(entry('a.yml', 'pull_request_target')))).toEqual([UNFILTERED('a.yml', 'pull_request_target')]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name a workflow_run, unless its entry has an exception', () => {
    const on = '  workflow_run:\n    workflows: [Pipeline]\n    types: [completed]';
    expect(triggerFindings([wf('a.yml', on)], record(entry('a.yml', 'workflow_run')))).toEqual([CHAINED('a.yml')]);
    expect(triggerFindings([wf('a.yml', on)], record(entry('a.yml', 'workflow_run', { exception: 'it needs the finished run' })))).toEqual([]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('let an unfiltered push through with an exception, and not with an empty one', () => {
    const on = '  push:';
    expect(triggerFindings([wf('a.yml', on)], record(entry('a.yml', 'push', { exception: 'every push is wanted' })))).toEqual([]);
    expect(triggerFindings([wf('a.yml', on)], record(entry('a.yml', 'push', { exception: '' })))).toEqual([
      '.github/workflow-triggers.yaml, entry 1: its exception states no reason',
      UNFILTERED('a.yml', 'push'),
    ]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#2
  it('name each field an entry lacks, in order', () => {
    const w = [wf('a.yml', '  schedule:')];
    expect(triggerFindings(w, record(entry('a.yml', 'schedule', { starts: undefined })))).toEqual([
      '.github/workflow-triggers.yaml, entry 1: has no starts',
    ]);
    expect(triggerFindings([], record({}))).toEqual([
      '.github/workflow-triggers.yaml, entry 1: has no workflow',
      '.github/workflow-triggers.yaml, entry 1: has no event',
      '.github/workflow-triggers.yaml, entry 1: has no starts',
      '.github/workflow-triggers.yaml, entry 1: has no bills',
      '.github/workflow-triggers.yaml, entry 1: has no why',
    ]);
    expect(triggerFindings(w, record(entry('a.yml', 'schedule', { why: '  ' })))).toEqual([
      '.github/workflow-triggers.yaml, entry 1: has no why',
    ]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name a second entry for one trigger', () => {
    expect(triggerFindings([wf('a.yml', '  schedule:')], record(entry('a.yml', 'schedule'), entry('a.yml', 'schedule')))).toEqual([
      '.github/workflow-triggers.yaml, entry 2: records a.yml, schedule again. Keep one entry for each trigger.',
    ]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name an entry that starts nothing', () => {
    const w = [wf('a.yml', '  schedule:')];
    expect(triggerFindings(w, record(entry('a.yml', 'schedule'), entry('a.yml', 'issues')))).toEqual([NOTHING(2, 'a.yml', 'issues')]);
    expect(triggerFindings(w, record(entry('a.yml', 'schedule'), entry('gone.yml', 'schedule')))).toEqual([NOTHING(2, 'gone.yml', 'schedule')]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name a workflow that is not YAML, and its entry', () => {
    expect(triggerFindings([{ file: 'a.yml', text: 'on: [unclosed\n  - : :\n' }], record(entry('a.yml', 'schedule')))).toEqual([
      '.github/workflows/a.yml: not valid YAML, so its triggers were not read',
      NOTHING(1, 'a.yml', 'schedule'),
    ]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#3
  it('name a record that is not YAML or holds no list, with each trigger it leaves unrecorded', () => {
    const w = [wf('a.yml', '  schedule:')];
    expect(triggerFindings(w, 'triggers: [unclosed\n  - : :\n')).toEqual([
      '.github/workflow-triggers.yaml: not valid YAML',
      NO_ENTRY('a.yml', 'schedule'),
    ]);
    expect(triggerFindings(w, 'triggers: none\n')).toEqual([
      '.github/workflow-triggers.yaml: holds no list under triggers',
      NO_ENTRY('a.yml', 'schedule'),
    ]);
  });
});

describe('the templates', () => {
  const t = (p) => read(`templates/${p}`);
  const own = ['tropis-pipeline.yml', 'tropis-framework-checks.yml', 'tropis-staging.yml']
    .map((file) => ({ file, text: t(`github/${file}`) }));
  const startsItself = { file: 'tropis-saved-secrets.yml', text: t('github/tropis-saved-secrets.yml') };

  // covers unit: a-workflow-starts-only-when-it-may-have-work#4
  it("pass with Tropis's own workflows and no record", () => {
    expect(triggerFindings(own, null)).toEqual([]);
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#4
  it('pass with the callers and the shipped record', () => {
    const all = [
      ...own,
      startsItself,
      { file: 'pipeline.yml', text: t('pipeline-caller.yml') },
      { file: 'staging.yml', text: t('staging-caller.yml') },
    ];
    expect(triggerFindings(all, t('workflow-triggers.yaml'))).toEqual([]);
  });
});

describe('this repository', () => {
  // covers unit: a-workflow-starts-only-when-it-may-have-work#4
  it('records its own triggers', () => {
    expect(readdirSync(resolve(repo, '.github/workflows')).length).toBeGreaterThan(0);
    expect(projectFindings(repo)).toEqual([]);
  });
});

describe('the tests rule', () => {
  const rule = read('rules/tests.md');
  const start = rule.indexOf('## What may start a workflow');
  const rest = start < 0 ? '' : rule.slice(start + 3);
  const next = rest.search(/\n## /);
  const section = (start < 0 ? '' : rule.slice(start, next < 0 ? undefined : start + 3 + next)).replace(/\s+/g, ' ');

  // covers unit: a-workflow-starts-only-when-it-may-have-work#1
  it('says no workflow after every run, and a plan states starts and bills', () => {
    expect(start).toBeGreaterThanOrEqual(0);
    for (const phrase of [
      'No workflow starts after every run of another',
      'says how often it starts and what it bills for each merged pull request',
      '`.github/workflow-triggers.yaml`',
    ]) {
      expect(section).toContain(phrase);
    }
  });

  // covers unit: a-workflow-starts-only-when-it-may-have-work#5
  it('says the check reads files, and how billed minutes are measured', () => {
    for (const phrase of [
      'cannot see a job that starts a runner and exits at once',
      "counting each runner once by the job's name, start, end and runner",
      'a re-run attempt lists copies of the jobs it did not run again',
    ]) {
      expect(section).toContain(phrase);
    }
  });
});
