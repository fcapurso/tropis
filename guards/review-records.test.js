// Level: unit
/**
 * The review-record findings, against a temporary repository with an origin/main.
 *
 * A plan "on main" is committed before origin/main is pointed at HEAD. A plan "on this
 * branch" is committed there without a handover and given one afterwards, as a claimed
 * plan is executed. The pull-request flag is passed explicitly, never
 * through this process's environment, so a case means the same in CI and locally.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  missingOwedNow, onPullRequest, replayFrom, reviewRecordFindings,
} from '../scripts/review-records.js';

let repo;
let env;
const git = (...args) => {
  const r = spawnSync('git', args, { cwd: repo, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

const PLANS = 'docs/superpowers/plans';
const writePlan = (name, body) => {
  mkdirSync(join(repo, PLANS), { recursive: true });
  writeFileSync(join(repo, PLANS, name), body);
};

const header = '# A plan\n\n**Model tier: Small.**\n';
const handover = '\n## Handover report\n\nEvery task done.\n';
const record = (text = 'Nothing generalises.', { routed = true } = {}) =>
  `\n## Review record\n\n${routed ? '### Learnings routed\n\n' : ''}${text}\n`;

const PLAN = 'a-plan.md';

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'review-records-'));
  const empty = join(repo, '.gitconfig-empty');
  writeFileSync(empty, '');
  env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: empty };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'reviewer@example.com');
  git('config', 'user.name', 'Reviewer');
  writeFileSync(join(repo, 'README.md'), 'A project.\n');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

/** Commits everything written so far and points origin/main at it. */
const pointMain = () => {
  git('add', '-A');
  git('commit', '-q', '-m', 'main');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
};

/**
 * A plan claimed on main without a handover, then executed on this branch: the
 * exemption's case. A plan absent from origin/main altogether is never exempt, since
 * the exemption fails closed when git cannot show it there.
 */
const onBranch = (rest) => {
  writePlan(PLAN, header);
  pointMain();
  writePlan(PLAN, header + rest);
};

const NONE = { missing: [], placeholders: [], unrouted: [], tests: [] };

describe('review-record findings', () => {
  // covers unit: review-record-check-fails-on-the-pull-request#1
  it('names a plan executed on this branch with no record, on a pull request', () => {
    onBranch(handover);
    expect(reviewRecordFindings(repo, { pullRequest: true }).missing).toEqual([
      `${PLAN}: a handover report and no review record`,
    ]);
  });

  // covers unit: review-record-check-fails-on-the-pull-request#1
  it('exempts the same plan outside a pull request, as in the executor\'s own suite', () => {
    onBranch(handover);
    expect(reviewRecordFindings(repo, { pullRequest: false }).missing).toEqual([]);
  });

  // covers unit: review-record-check-fails-on-the-pull-request#1
  it('names an unfilled placeholder in a record on this branch', () => {
    onBranch(handover + record('Run: <paste the run URL>'));
    expect(reviewRecordFindings(repo, { pullRequest: true }).placeholders).toEqual([
      `${PLAN}: an unfilled placeholder <paste the run URL>`,
    ]);
  });

  // covers unit: review-record-check-fails-on-the-pull-request#1
  it('names a record on this branch with no Learnings routed section', () => {
    onBranch(handover + record('Merged because it passed.', { routed: false }));
    expect(reviewRecordFindings(repo, { pullRequest: true }).unrouted).toEqual([
      `${PLAN}: a review record with no Learnings routed section`,
    ]);
  });

  // covers unit: review-record-check-fails-on-the-pull-request#2
  it('finds nothing in a complete record on this branch, with or without the flag', () => {
    onBranch(handover + record());
    expect(reviewRecordFindings(repo, { pullRequest: true })).toEqual(NONE);
    expect(reviewRecordFindings(repo, { pullRequest: false })).toEqual(NONE);
  });

  // covers unit: review-record-check-fails-on-the-pull-request#3
  it('finds nothing where there is no plans directory', () => {
    pointMain();
    expect(reviewRecordFindings(repo, { pullRequest: true })).toEqual(NONE);
  });

  // covers unit: review-record-check-fails-on-the-pull-request#3
  it('finds nothing when the only plan is complete on main', () => {
    writePlan(PLAN, header + handover + record());
    pointMain();
    expect(reviewRecordFindings(repo, { pullRequest: true })).toEqual(NONE);
  });

  it('names a plan on main with a handover and no record, outside a pull request too', () => {
    writePlan(PLAN, header + handover);
    pointMain();
    expect(reviewRecordFindings(repo, { pullRequest: false }).missing).toEqual([
      `${PLAN}: a handover report and no review record`,
    ]);
  });

  describe('replay results in Tests changed', () => {
    const structure = '\n## File Structure\n\n| File | Change |\n|---|---|\n'
      + '| `src/thing.test.js` | **changes** — stops holding: the thing is one; allowed by: criterion 1 |\n';
    const FAILS = 'replay `src/thing.test.js`: fails — its main-branch version fails on this branch\'s code (exit 1)';
    const PASSES = 'replay `src/thing.test.js`: passes — its main-branch version passes on this branch\'s code; correct the plan or the test';
    /** A complete plan on main whose Tests changed section names the test, with `line` under it. */
    const findings = (name, line) => {
      const section = `\n### Tests changed\n\n- \`src/thing.test.js\` **changes**: the thing is one; criterion 1.${line ? `\n  ${line}` : ''}\n`;
      writePlan(name, header + structure + handover + record() + section);
      pointMain();
      return reviewRecordFindings(repo, { pullRequest: true }).tests;
    };
    /** The day the project took the replay, as the take records it. */
    const recordReplayFrom = (day) => {
      mkdirSync(join(repo, '.tropis'), { recursive: true });
      writeFileSync(
        join(repo, '.tropis/installed.json'),
        `${JSON.stringify({ version: 'v0.0.0', replayFrom: day, files: {} })}\n`,
      );
    };
    const noReplay = (name) => [
      `${name}: Tests changed has no replay result for src/thing.test.js; run replay-tests.mjs and quote its line`,
    ];

    // covers unit: a-changed-test-is-replayed#4
    it('accepts a replay that failed, for a plan dated from 2026-12-14', () => {
      expect(findings('2026-12-14-a.md', FAILS)).toEqual([]);
    });

    // covers unit: a-changed-test-is-replayed#4
    it('refuses a replay that passed', () => {
      expect(findings('2026-12-14-a.md', PASSES)).toEqual([
        '2026-12-14-a.md: the main-branch version of src/thing.test.js passes on the new code; correct the plan or the test and replay it',
      ]);
    });

    // covers unit: a-changed-test-is-replayed#4
    it('owes no replay line from a plan dated before 2026-12-14', () => {
      expect(findings('2026-12-13-a.md', null)).toEqual([]);
    });

    // covers unit: a-changed-test-is-replayed#4
    it.each(['2026-12-14-a.md', 'a.md'])('refuses %s with no replay line', (name) => {
      expect(findings(name, null)).toEqual([
        `${name}: Tests changed has no replay result for src/thing.test.js; run replay-tests.mjs and quote its line`,
      ]);
    });

    // covers unit: a-changed-test-is-replayed#4
    it('refuses a replay that passed in an earlier plan too', () => {
      expect(findings('2026-12-01-a.md', PASSES)).toEqual([
        '2026-12-01-a.md: the main-branch version of src/thing.test.js passes on the new code; correct the plan or the test and replay it',
      ]);
    });

    // covers unit: replay-owed-from-the-projects-own-take#1
    it('owes no replay line from a plan dated before the project took the replay', () => {
      recordReplayFrom('2026-12-20');
      expect(findings('2026-12-15-a.md', null)).toEqual([]);
    });

    // covers unit: replay-owed-from-the-projects-own-take#1
    it('owes one from a plan dated on the day the project took it', () => {
      recordReplayFrom('2026-12-20');
      expect(findings('2026-12-20-a.md', null)).toEqual(noReplay('2026-12-20-a.md'));
    });

    // covers unit: replay-owed-from-the-projects-own-take#1
    it('changes nothing when the recorded day is earlier than 2026-12-14: before it', () => {
      recordReplayFrom('2026-12-01');
      expect(findings('2026-12-13-a.md', null)).toEqual([]);
    });

    // covers unit: replay-owed-from-the-projects-own-take#1
    it('changes nothing when the recorded day is earlier than 2026-12-14: from it', () => {
      recordReplayFrom('2026-12-01');
      expect(findings('2026-12-14-b.md', null)).toEqual(noReplay('2026-12-14-b.md'));
    });

    // covers unit: replay-owed-from-the-projects-own-take#1
    it('takes an invalid recorded day for no day', () => {
      recordReplayFrom('soon');
      expect(findings('2026-12-14-a.md', null)).toEqual(noReplay('2026-12-14-a.md'));
    });

    // covers unit: replay-owed-from-the-projects-own-take#4
    it('still refuses a passing replay from a plan dated before the project took it', () => {
      recordReplayFrom('2026-12-20');
      expect(findings('2026-12-15-a.md', PASSES)).toEqual([
        '2026-12-15-a.md: the main-branch version of src/thing.test.js passes on the new code; correct the plan or the test and replay it',
      ]);
    });

    // covers unit: replay-owed-from-the-projects-own-take#2
    it('owes replay lines from 2026-12-14 in this repository', () => {
      const here = join(dirname(fileURLToPath(import.meta.url)), '..');
      expect(replayFrom(here)).toBe('2026-12-14');
    });
  });

  // covers unit: review-record-check-fails-on-the-pull-request#1
  it('reads a pull request event from GITHUB_EVENT_NAME', () => {
    expect(onPullRequest({ GITHUB_EVENT_NAME: 'pull_request' })).toBe(true);
    expect(onPullRequest({ GITHUB_EVENT_NAME: 'push' })).toBe(false);
    expect(onPullRequest({})).toBe(false);
  });
});

describe('missingOwedNow', () => {
  const found = { missing: ['a.md: a handover report and no review record'] };

  // covers unit: code-stages-run-before-the-review-record#3
  it('keeps a missing record without TROPIS_REVIEW_RECORD=gate', () => {
    expect(missingOwedNow(found, {})).toEqual(found.missing);
    expect(missingOwedNow(found, { TROPIS_REVIEW_RECORD: 'other' })).toEqual(found.missing);
  });

  // covers unit: code-stages-run-before-the-review-record#3
  it('leaves a missing record to the gate with TROPIS_REVIEW_RECORD=gate', () => {
    expect(missingOwedNow(found, { TROPIS_REVIEW_RECORD: 'gate' })).toEqual([]);
  });
});
