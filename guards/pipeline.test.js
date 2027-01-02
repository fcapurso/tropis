// Level: unit
/**
 * The pipeline every set-up project runs. Six stages stay in one order, and the
 * deploy gate runs only when every earlier stage passed or was empty. Changing
 * the order or how the gate decides is a breaking release.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import {
  cancelledCreateDecision,
  createDecision,
  END_TO_END_MAIN,
  ENVIRONMENT_LABEL,
  endToEndOn,
  stagingSlot,
  stagingSummary,
  environmentName,
  errorAnnotation,
  FAILED_TESTS,
  failureAnnotation,
  firstGreenRun,
  gateDecision,
  gateIsGreen,
  isProseAndFramework,
  matchesProse,
  matchesToMain,
  mayGoStraightToMain,
  OWED_COMMITS,
  parseReach,
  permissionGaps,
  pullRequestProse,
  reachFindings,
  refMatches,
  releaseTag,
  runsFromRepository,
  STAGES,
  stageOfTest,
  PULL_FIELDS,
  REMOVE_ATTEMPTS,
  REMOVE_RETRY_SECONDS,
  sweepDecisions,
  tagProtection,
} from '../scripts/pipeline.mjs';

const blueprint = join(dirname(fileURLToPath(import.meta.url)), '..');

const pipeline = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'pipeline.mjs');
const temps = [];

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function git(cwd, ...args) {
  const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd,
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(`${args.join(' ')}\n${result.stderr}`);
  return result.stdout.trim();
}

function write(root, rel, text) {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, text);
}

/** An empty repository. Rename detection is on, so a plan that forgets --no-renames is visible. */
function repository() {
  const root = mkdtempSync(join(tmpdir(), 'tropis-plan-'));
  temps.push(root);
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'diff.renames', 'true');
  return root;
}

function commit(root, message) {
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', message, '--allow-empty');
  return git(root, 'rev-parse', 'HEAD');
}

/** A repository whose origin has both `Fix/A` and `fix-a`. */
function collidingRepository() {
  const root = repository();
  const origin = mkdtempSync(join(tmpdir(), 'tropis-origin-'));
  temps.push(origin);
  git(origin, 'init', '-q', '--bare', '-b', 'main');
  commit(root, 'base');
  git(root, 'remote', 'add', 'origin', origin);
  git(root, 'branch', 'Fix/A');
  git(root, 'branch', 'fix-a');
  git(root, 'push', '-q', 'origin', 'Fix/A', 'fix-a');
  return root;
}

const BRANCH_SCRIPTS = ['create.sh', 'deploy.sh', 'remove.sh'];
const STAGING_SCRIPTS = ['reset.sh', 'deploy.sh'];

function fillBranchSlot(root, body = 'exit 0\n') {
  for (const name of BRANCH_SCRIPTS) write(root, `pipeline/branch/${name}`, body);
}

function fillStagingSlot(root, body = 'exit 0\n') {
  for (const name of STAGING_SCRIPTS) write(root, `pipeline/staging/${name}`, body);
}

/**
 * Runs pipeline.mjs. A failed removal is retried with no wait unless `env` sets TROPIS_REMOVE_RETRY_SECONDS.
 * `GITHUB_ACTIONS` is empty unless a test sets it, so a run in CI says what it says locally.
 */
function runPipeline(root, args, { env, input } = {}) {
  return spawnSync(process.execPath, [pipeline, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_ACTIONS: '', TROPIS_REMOVE_RETRY_SECONDS: '0', ...env },
    input,
  });
}

/** What GitHub gives a job of the event that started it, in a file inside the ignored .git. */
function eventEnv(root, name, event) {
  const path = join(root, '.git', 'event.json');
  writeFileSync(path, JSON.stringify({ repository: { default_branch: 'main' }, ...event }));
  return { GITHUB_EVENT_NAME: name, GITHUB_EVENT_PATH: path };
}

function parsePlan(stdout) {
  const stages = {};
  const lines = stdout.split('\n').filter((line) => line !== '');
  for (const line of lines) {
    const eq = line.indexOf('=');
    stages[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return { stages, lines };
}

const BREAKING = 'Changing the stage order is breaking: say so in RELEASES.md.';

const ORDER = ['framework', 'sanity', 'unit', 'integration', 'end-to-end', 'deploy'];
const BEFORE_DEPLOY = ORDER.slice(0, -1);

function pin(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${BREAKING}\n${label}\nexpected ${JSON.stringify(expected)}\ngot      ${JSON.stringify(actual)}`,
    );
  }
}

function planOf(overrides = {}) {
  const plan = {};
  for (const stage of ORDER) plan[stage] = 'run';
  return { ...plan, ...overrides };
}

function resultsOf(overrides = {}) {
  const results = {};
  for (const stage of BEFORE_DEPLOY) results[stage] = 'success';
  return { ...results, ...overrides };
}

describe('pipeline stages', () => {
  it('pins the six stages in order', () => {
    pin([...STAGES], ORDER, 'STAGES');
  });
});

describe('environment name', () => {
  it('names a plain branch, the long example, and a branch that starts with a digit', () => {
    expect(environmentName('feature/try-it')).toBe('feature-try-it');
    expect(environmentName('plan/setup-offers-ci-for-its-host')).toBe('plan-setup-offers-7b9e86');
    expect(environmentName('2-hotfix')).toBe('b-2-hotfix');
  });

  it('gives two long branches that share their first 17 characters different names', () => {
    const one = environmentName('plan/setup-offers-ci-for-its-host');
    const two = environmentName('plan/setup-offers-xx-different-name');
    expect(one).toBe('plan-setup-offers-7b9e86');
    expect(two).toBe('plan-setup-offers-715425');
    expect(one).not.toBe(two);
  });

  it('rejects a branch of only symbols', () => {
    expect(() => environmentName('///')).toThrow(/symbol/);
  });

  it('names both branches when case or punctuation collide, and exits 1', () => {
    const root = collidingRepository();
    const result = runPipeline(root, ['environment', 'Fix/A']);
    expect(result.status).toBe(1);
    const text = `${result.stdout}${result.stderr}`;
    expect(text).toContain('Fix/A');
    expect(text).toContain('fix-a');
  });

  it('prints the name when the repository has no origin', () => {
    const root = repository();
    const result = runPipeline(root, ['environment', 'feature/try-it']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('feature-try-it\n');
  });

  it('prints the name and exits 0 with --no-check when another branch would collide', () => {
    const root = collidingRepository();
    const skipped = runPipeline(root, ['environment', 'Fix/A', '--no-check']);
    expect(skipped.status).toBe(0);
    expect(skipped.stdout).toBe('fix-a\n');
    const checked = runPipeline(root, ['environment', 'Fix/A']);
    expect(checked.status).toBe(1);
    const text = `${checked.stdout}${checked.stderr}`;
    expect(text).toContain('Fix/A');
    expect(text).toContain('fix-a');
  });

  it('exits 2 when environment is given an argument other than --no-check', () => {
    const root = collidingRepository();
    const result = runPipeline(root, ['environment', 'Fix/A', '--other']);
    expect(result.status).toBe(2);
  });
});

describe('branch slot', () => {
  it('prints branch=empty with no slot and branch=filled when all three scripts exist', () => {
    const root = repository();
    const empty = runPipeline(root, ['plan']);
    expect(empty.status).toBe(0);
    expect(empty.stdout.trim().split('\n').at(-1)).toBe('branch=empty');
    fillBranchSlot(root);
    const filled = runPipeline(root, ['plan']);
    expect(filled.status).toBe(0);
    expect(filled.stdout.trim().split('\n').at(-1)).toBe('branch=filled');
  });

  it('exits 1 and names the missing script when two of the three exist', () => {
    const root = repository();
    write(root, 'pipeline/branch/create.sh', 'exit 0\n');
    write(root, 'pipeline/branch/deploy.sh', 'exit 0\n');
    const result = runPipeline(root, ['plan']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('remove.sh');
    expect(result.stderr).not.toContain('create.sh');
    expect(result.stderr).not.toContain('deploy.sh');
  });

  it('runs deploy.sh with the environment name and the branch', () => {
    const root = repository();
    fillBranchSlot(root, 'exit 0\n');
    write(root, 'pipeline/branch/deploy.sh', 'printf "%s\\n%s\\n" "$TROPIS_ENVIRONMENT" "$TROPIS_BRANCH" > seen.txt\n');
    const result = runPipeline(root, ['branch', 'deploy', 'feature/try-it']);
    expect(result.status).toBe(0);
    expect(readFileSync(join(root, 'seen.txt'), 'utf8')).toBe('feature-try-it\nfeature/try-it\n');
  });

  it('remove runs when another branch would share the name, and deploy does not', () => {
    const root = collidingRepository();
    fillBranchSlot(root, 'exit 0\n');
    write(root, 'pipeline/branch/deploy.sh', 'printf deployed > seen.txt\n');
    write(root, 'pipeline/branch/remove.sh', 'printf removed > seen.txt\n');
    const deploy = runPipeline(root, ['branch', 'deploy', 'Fix/A']);
    expect(deploy.status).toBe(1);
    expect(statSync(join(root, 'seen.txt'), { throwIfNoEntry: false })).toBeUndefined();
    const removed = runPipeline(root, ['branch', 'remove', 'Fix/A']);
    expect(removed.status).toBe(0);
    expect(readFileSync(join(root, 'seen.txt'), 'utf8')).toBe('removed');
  });

  it('create with an empty slot prints the empty line and exits 0', () => {
    const root = repository();
    const result = runPipeline(root, ['branch', 'create', 'feature/try-it']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch: empty — no pipeline/branch/\n');
  });

  describe('permanent environments', () => {
    const DEFAULT_WHY = '(a default permanent name; list yours in pipeline/branch/permanent.txt)';
    const LISTED_WHY = '(listed in pipeline/branch/permanent.txt)';
    const ran = (root) => statSync(join(root, 'seen.txt'), { throwIfNoEntry: false }) !== undefined;

    it.each(['create', 'deploy', 'remove'])('%s refuses production by default and runs nothing', (action) => {
      const root = repository();
      fillBranchSlot(root, 'printf ran > seen.txt\n');
      const result = runPipeline(root, ['branch', action, 'production']);
      expect(result.status).toBe(1);
      expect(result.stderr).toBe(
        `branch: production would use the environment production, which is permanent ${DEFAULT_WHY} — rename the branch.\n`,
      );
      expect(result.stdout).toBe('');
      expect(ran(root)).toBe(false);
    });

    it('refuses staging and development by their environment names', () => {
      const root = repository();
      fillBranchSlot(root, 'printf ran > seen.txt\n');
      const staging = runPipeline(root, ['branch', 'deploy', 'Staging']);
      expect(staging.status).toBe(1);
      expect(staging.stderr).toBe(
        `branch: Staging would use the environment staging, which is permanent ${DEFAULT_WHY} — rename the branch.\n`,
      );
      const development = runPipeline(root, ['branch', 'create', 'development/']);
      expect(development.status).toBe(1);
      expect(development.stderr).toBe(
        `branch: development/ would use the environment development, which is permanent ${DEFAULT_WHY} — rename the branch.\n`,
      );
      expect(ran(root)).toBe(false);
    });

    it('a permanent.txt replaces the default list', () => {
      const root = repository();
      fillBranchSlot(root, 'printf ran > seen.txt\n');
      write(root, 'pipeline/branch/permanent.txt', '  Live\r\n# comment\n\n');
      const live = runPipeline(root, ['branch', 'deploy', 'live']);
      expect(live.status).toBe(1);
      expect(live.stderr).toBe(
        `branch: live would use the environment live, which is permanent ${LISTED_WHY} — rename the branch.\n`,
      );
      expect(ran(root)).toBe(false);
      const production = runPipeline(root, ['branch', 'deploy', 'production']);
      expect(production.status).toBe(0);
      expect(ran(root)).toBe(true);
    });

    it('an empty permanent.txt refuses nothing', () => {
      const root = repository();
      fillBranchSlot(root, 'printf ran > seen.txt\n');
      write(root, 'pipeline/branch/permanent.txt', '');
      const result = runPipeline(root, ['branch', 'deploy', 'production']);
      expect(result.status).toBe(0);
      expect(ran(root)).toBe(true);
    });

    it('an empty slot still prints its line for a permanent name', () => {
      const root = repository();
      const result = runPipeline(root, ['branch', 'create', 'production']);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('branch: empty — no pipeline/branch/\n');
      expect(result.stderr).toBe('');
    });

    it('refuses before listing origin', () => {
      const root = repository();
      fillBranchSlot(root, 'printf ran > seen.txt\n');
      git(root, 'remote', 'add', 'origin', join(root, 'no-such-origin'));
      const result = runPipeline(root, ['branch', 'create', 'production']);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('which is permanent');
      expect(result.stderr).not.toContain('could not list branches on origin');
      expect(ran(root)).toBe(false);
    });

    it('environment still prints a permanent name', () => {
      const root = repository();
      const result = runPipeline(root, ['environment', 'production']);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('production\n');
    });

    it('the operator guide names the list and what deploy.sh does with no environment', () => {
      const guide = readFileSync(join(blueprint, 'templates', 'README.md'), 'utf8').replace(/\s+/g, ' ');
      expect(guide).toContain('pipeline/branch/permanent.txt');
      expect(guide).toContain('replaces the default list');
      expect(guide).toContain('must not create one');
      expect(guide).toContain('close and reopen the pull request');
    });
  });

  it('passes secret values to a branch script without forwarding the payload', () => {
    const root = repository();
    fillBranchSlot(root, 'exit 0\n');
    write(root, 'pipeline/branch/deploy.sh', [
      'node -e "',
      'if (process.env.TROPIS_SECRETS) process.exit(7);',
      'if (process.env.MODE === \'see\' && process.env.A !== \'1\') process.exit(8);',
      'if (process.env.MODE === \'keep\' && process.env.A !== \'kept\') process.exit(9);',
      'if (process.env.TROPIS_ENVIRONMENT !== \'feature-try-it\') process.exit(10);',
      'if (process.env.TROPIS_BRANCH !== \'feature/try-it\') process.exit(11);',
      '"',
      '',
    ].join('\n'));
    const seen = runPipeline(root, ['branch', 'deploy', 'feature/try-it'], {
      env: { MODE: 'see', TROPIS_SECRETS: '{"A":"1"}' },
    });
    expect(seen.status).toBe(0);
    const kept = runPipeline(root, ['branch', 'deploy', 'feature/try-it'], {
      env: { MODE: 'keep', A: 'kept', TROPIS_SECRETS: '{"A":"1"}' },
    });
    expect(kept.status).toBe(0);
  });
});

describe('staging slot', () => {
  it('prints staging=empty with no scripts and staging=filled when both exist', () => {
    const root = repository();
    expect(stagingSlot(root)).toEqual({ slot: 'empty' });
    const empty = runPipeline(root, ['staging', 'slot']);
    expect(empty.status).toBe(0);
    expect(empty.stdout).toBe('staging=empty\n');
    fillStagingSlot(root);
    expect(stagingSlot(root)).toEqual({ slot: 'filled' });
    const filled = runPipeline(root, ['staging', 'slot']);
    expect(filled.status).toBe(0);
    expect(filled.stdout).toBe('staging=filled\n');
  });

  it('exits 1 and names only the missing script when one of the two exists', () => {
    const missingDeploy = repository();
    write(missingDeploy, 'pipeline/staging/reset.sh', 'exit 0\n');
    expect(stagingSlot(missingDeploy).error).toBe('staging: pipeline/staging/ is missing deploy.sh');
    const deploy = runPipeline(missingDeploy, ['staging', 'slot']);
    expect(deploy.status).toBe(1);
    expect(deploy.stderr).toBe('staging: pipeline/staging/ is missing deploy.sh\n');

    const missingReset = repository();
    write(missingReset, 'pipeline/staging/deploy.sh', 'exit 0\n');
    expect(stagingSlot(missingReset).error).toBe('staging: pipeline/staging/ is missing reset.sh');
    const reset = runPipeline(missingReset, ['staging', 'slot']);
    expect(reset.status).toBe(1);
    expect(reset.stderr).toBe('staging: pipeline/staging/ is missing reset.sh\n');
  });

  it('refuses the old pipeline/candidate/ folder, from slot and from deploy, and names the move', () => {
    const root = repository();
    commit(root, 'base');
    write(root, 'pipeline/candidate/reset.sh', 'printf ran > reset-ran.txt\n');
    write(root, 'pipeline/candidate/deploy.sh', 'printf ran > deploy-ran.txt\n');
    const message = 'staging: pipeline/candidate/ is the old name of pipeline/staging/ — run git mv pipeline/candidate pipeline/staging';
    expect(stagingSlot(root).error).toBe(message);
    const slot = runPipeline(root, ['staging', 'slot']);
    expect(slot.status).toBe(1);
    expect(slot.stdout).toBe('');
    expect(slot.stderr).toBe(`${message}\n`);
    const deploy = runPipeline(root, ['staging', 'deploy']);
    expect(deploy.status).toBe(1);
    expect(deploy.stderr).toBe(`${message}\n`);
    expect(statSync(join(root, 'reset-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(statSync(join(root, 'deploy-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
    fillStagingSlot(root);
    expect(stagingSlot(root).error).toBe(message);
  });

  it('refuses a staging script that still reads TROPIS_CANDIDATE, from slot and from deploy', () => {
    const root = repository();
    commit(root, 'base');
    write(root, 'pipeline/staging/reset.sh', 'exit 0\n');
    write(root, 'pipeline/staging/deploy.sh', 'printf "%s" "$TROPIS_CANDIDATE" > saw.txt\n');
    const message = 'staging: pipeline/staging/deploy.sh reads TROPIS_CANDIDATE, now TROPIS_STAGING_COMMIT';
    expect(stagingSlot(root).error).toBe(message);
    const slot = runPipeline(root, ['staging', 'slot']);
    expect(slot.status).toBe(1);
    expect(slot.stderr).toBe(`${message}\n`);
    const deploy = runPipeline(root, ['staging', 'deploy']);
    expect(deploy.status).toBe(1);
    expect(deploy.stderr).toBe(`${message}\n`);
    expect(statSync(join(root, 'saw.txt'), { throwIfNoEntry: false })).toBeUndefined();
    write(root, 'pipeline/staging/deploy.sh', 'exit 0\n');
    write(root, 'pipeline/staging/lib/common.sh', 'echo "$TROPIS_CANDIDATE"\n');
    expect(stagingSlot(root).error)
      .toBe('staging: pipeline/staging/lib/common.sh reads TROPIS_CANDIDATE, now TROPIS_STAGING_COMMIT');
  });

  it('exits 2 and names slot and deploy when the subcommand is missing or unknown', () => {
    const root = repository();
    const none = runPipeline(root, ['staging']);
    expect(none.status).toBe(2);
    expect(none.stderr).toBe('staging: use slot, tag or deploy\n');
    const unknown = runPipeline(root, ['staging', 'nope']);
    expect(unknown.status).toBe(2);
    expect(unknown.stderr).toContain('slot');
    expect(unknown.stderr).toContain('deploy');
  });
});

function summaryFor({ hash, candidate = null, reset, deploy, byHand }) {
  const lines = [
    '### Deploy to staging',
    '',
    `- Commit: \`${hash}\``,
    ...(candidate === null ? [] : [`- Candidate: \`${candidate}\``]),
    `- Reset: ${reset}`,
    `- Deploy: ${deploy}`,
  ];
  if (byHand == null) lines.push('- By hand: not known — the deploy did not finish');
  else if (byHand.length === 0) lines.push('- By hand: nothing, as deploy.sh reported');
  else {
    lines.push('- By hand:');
    for (const line of byHand) lines.push(`  - ${line}`);
  }
  lines.push('');
  return lines.join('\n');
}

const CANDIDATE = 'v2.0.0-rc.1';

/** Two version tags, then a later commit, the candidate, so the archive must be the higher tag. */
function versionedRepository() {
  const root = repository();
  write(root, 'version.txt', 'v0.9.0\n');
  commit(root, 'nine');
  git(root, 'tag', 'v0.9.0');
  write(root, 'version.txt', 'v0.10.0\n');
  commit(root, 'ten');
  git(root, 'tag', 'v0.10.0');
  write(root, 'version.txt', 'later\n');
  commit(root, 'later');
  git(root, 'tag', CANDIDATE);
  return root;
}

describe('staging deploy', () => {
  it('prints the empty line and records that nothing ran when the slot is empty', () => {
    const root = repository();
    const hash = commit(root, 'base');
    const summary = join(root, 'summary.md');
    writeFileSync(summary, 'prior\n');
    const result = runPipeline(root, ['staging', 'deploy', '--summary', summary]);
    const text = summaryFor({
      hash,
      reset: 'not run — no pipeline/staging/',
      deploy: 'not run — no pipeline/staging/',
      byHand: null,
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`staging: empty — no pipeline/staging/, so nothing was deployed to staging\n${text}`);
    expect(readFileSync(summary, 'utf8')).toBe(`prior\n${text}`);
    expect(stagingSummary({
      hash,
      reset: 'not run — no pipeline/staging/',
      deploy: 'not run — no pipeline/staging/',
      byHand: null,
    })).toBe(text);
  });

  it('does not run reset when there is no tag at all like a release, and says no release yet', () => {
    const root = repository();
    const hash = commit(root, 'base');
    git(root, 'tag', 'not-a-release');
    git(root, 'tag', CANDIDATE);
    write(root, 'pipeline/staging/reset.sh', 'printf ran > reset-ran.txt\n');
    write(root, 'pipeline/staging/deploy.sh', 'printf "%s" "$TROPIS_STAGING_COMMIT" > saw-commit.txt\n');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(0);
    expect(statSync(join(root, 'reset-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(readFileSync(join(root, 'saw-commit.txt'), 'utf8')).toBe(hash);
    expect(result.stdout).toBe(summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'not needed — no release yet',
      deploy: 'deployed',
      byHand: [],
    }));
    expect(result.stderr).toBe('');
  });

  it('resets to the highest release tag, then deploys, and removes the archive afterwards', () => {
    const root = versionedRepository();
    const hash = git(root, 'rev-parse', 'HEAD');
    fillStagingSlot(root, 'exit 0\n');
    write(root, 'pipeline/staging/reset.sh', [
      'cat "$TROPIS_PRODUCTION_DIR/version.txt" > saw-version.txt',
      'printf "%s" "$TROPIS_PRODUCTION_DIR" > saw-dir.txt',
      'printf "%s" "$TROPIS_PRODUCTION_TAG" > saw-tag.txt',
      '',
    ].join('\n'));
    write(root, 'pipeline/staging/deploy.sh', [
      'printf "%s" "$TROPIS_STAGING_COMMIT" > saw-commit.txt',
      'if [ -n "${TROPIS_PRODUCTION_TAG+x}" ]; then printf set > saw-deploy-tag.txt; fi',
      'if [ -n "${TROPIS_PRODUCTION_DIR+x}" ]; then printf set > saw-deploy-dir.txt; fi',
      '',
    ].join('\n'));
    const summary = join(root, 'summary.md');
    writeFileSync(summary, 'prior\n');
    const result = runPipeline(root, ['staging', 'deploy', '--summary', summary]);
    const text = summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'to `v0.10.0`',
      deploy: 'deployed',
      byHand: [],
    });
    expect(result.status).toBe(0);
    expect(readFileSync(join(root, 'saw-tag.txt'), 'utf8')).toBe('v0.10.0');
    expect(readFileSync(join(root, 'saw-version.txt'), 'utf8')).toBe('v0.10.0\n');
    expect(readFileSync(join(root, 'saw-commit.txt'), 'utf8')).toBe(hash);
    const dir = readFileSync(join(root, 'saw-dir.txt'), 'utf8');
    expect(statSync(dir, { throwIfNoEntry: false })).toBeUndefined();
    expect(statSync(join(root, 'saw-deploy-tag.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(statSync(join(root, 'saw-deploy-dir.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(readFileSync(summary, 'utf8')).toBe(`prior\n${text}`);
    expect(result.stdout).toBe(text);
    expect(result.stderr).toBe('');
  });

  it('hands reset.sh a tag whose archive is larger than a spawn buffer, and only its files', () => {
    const root = repository();
    write(root, 'version.txt', 'v1.0.0\n');
    // Random bytes do not compress, so the archive stays several MiB.
    writeFileSync(join(root, 'large.bin'), randomBytes(4 * 1024 * 1024));
    commit(root, 'one');
    git(root, 'tag', 'v1.0.0');
    write(root, 'version.txt', 'later\n');
    commit(root, 'later');
    git(root, 'tag', CANDIDATE);
    write(root, 'pipeline/staging/reset.sh', [
      'cat "$TROPIS_PRODUCTION_DIR/version.txt" > saw-version.txt',
      'wc -c < "$TROPIS_PRODUCTION_DIR/large.bin" | tr -d " " > saw-size.txt',
      'ls -A "$TROPIS_PRODUCTION_DIR" > saw-files.txt',
      '',
    ].join('\n'));
    write(root, 'pipeline/staging/deploy.sh', 'exit 0\n');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.stderr).not.toContain('could not read the production tag');
    expect(result.status).toBe(0);
    expect(readFileSync(join(root, 'saw-version.txt'), 'utf8')).toBe('v1.0.0\n');
    expect(readFileSync(join(root, 'saw-size.txt'), 'utf8')).toBe(`${4 * 1024 * 1024}\n`);
    expect(readFileSync(join(root, 'saw-files.txt'), 'utf8')).toBe('large.bin\nversion.txt\n');
  });

  // covers integration: staging-checks-a-tagged-release-candidate#6
  it('resets to the highest vX.Y.Z tag, not to a pre-release tag above it', () => {
    const root = repository();
    write(root, 'version.txt', 'v1.0.0-rc.1\n');
    commit(root, 'rc');
    git(root, 'tag', 'v1.0.0-rc.1');
    write(root, 'version.txt', 'v1.0.0\n');
    commit(root, 'one');
    git(root, 'tag', 'v1.0.0');
    write(root, 'version.txt', 'v1.1.0-rc.1\n');
    commit(root, 'next-rc');
    git(root, 'tag', 'v1.1.0-rc.1');
    write(root, 'version.txt', 'later\n');
    const hash = commit(root, 'later');
    git(root, 'tag', CANDIDATE);
    write(root, 'pipeline/staging/reset.sh', [
      'cat "$TROPIS_PRODUCTION_DIR/version.txt" > saw-version.txt',
      'printf "%s" "$TROPIS_PRODUCTION_TAG" > saw-tag.txt',
      '',
    ].join('\n'));
    write(root, 'pipeline/staging/deploy.sh', 'exit 0\n');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(0);
    expect(readFileSync(join(root, 'saw-tag.txt'), 'utf8')).toBe('v1.0.0');
    expect(readFileSync(join(root, 'saw-version.txt'), 'utf8')).toBe('v1.0.0\n');
    expect(result.stdout).toBe(summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'to `v1.0.0`',
      deploy: 'deployed',
      byHand: [],
    }));
  });

  it('does not run reset when no tag is of the form vX.Y.Z, and says no release yet', () => {
    const root = repository();
    const hash = commit(root, 'base');
    git(root, 'tag', 'v1.0.0-rc.1');
    git(root, 'tag', 'v2');
    git(root, 'tag', 'release-1.0.0');
    git(root, 'tag', CANDIDATE);
    write(root, 'pipeline/staging/reset.sh', 'printf ran > reset-ran.txt\n');
    write(root, 'pipeline/staging/deploy.sh', 'exit 0\n');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(0);
    expect(statSync(join(root, 'reset-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(result.stdout).toBe(summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'not needed — no release yet',
      deploy: 'deployed',
      byHand: [],
    }));
  });

  it('removes the archive and skips deploy when reset.sh fails', () => {
    const root = versionedRepository();
    const hash = git(root, 'rev-parse', 'HEAD');
    write(root, 'pipeline/staging/reset.sh', [
      'cat "$TROPIS_PRODUCTION_DIR/version.txt" > saw-version.txt',
      'printf "%s" "$TROPIS_PRODUCTION_DIR" > saw-dir.txt',
      'exit 3',
      '',
    ].join('\n'));
    write(root, 'pipeline/staging/deploy.sh', 'printf ran > deploy-ran.txt\n');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(3);
    expect(readFileSync(join(root, 'saw-version.txt'), 'utf8')).toBe('v0.10.0\n');
    const dir = readFileSync(join(root, 'saw-dir.txt'), 'utf8');
    expect(statSync(dir, { throwIfNoEntry: false })).toBeUndefined();
    expect(statSync(join(root, 'deploy-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(result.stdout).toBe(summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'failed — reset.sh exited 3',
      deploy: 'not run — reset.sh failed',
      byHand: null,
    }));
  });

  it('lists by-hand lines in the order deploy.sh wrote them', () => {
    const root = versionedRepository();
    const hash = git(root, 'rev-parse', 'HEAD');
    write(root, 'pipeline/staging/reset.sh', 'exit 0\n');
    write(root, 'pipeline/staging/deploy.sh', [
      'printf "%s\\n" "Approve the new permissions" >> "$TROPIS_BY_HAND"',
      'printf "%s\\n" "Restart the worker" >> "$TROPIS_BY_HAND"',
      '',
    ].join('\n'));
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'to `v0.10.0`',
      deploy: 'deployed',
      byHand: ['Approve the new permissions', 'Restart the worker'],
    }));
  });

  it('does not report by-hand lines when deploy.sh fails', () => {
    const root = repository();
    const hash = commit(root, 'base');
    git(root, 'tag', CANDIDATE);
    write(root, 'pipeline/staging/reset.sh', 'printf ran > reset-ran.txt\n');
    write(root, 'pipeline/staging/deploy.sh', [
      'printf "%s\\n" "Approve the new permissions" >> "$TROPIS_BY_HAND"',
      'exit 4',
      '',
    ].join('\n'));
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(4);
    expect(statSync(join(root, 'reset-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
    expect(result.stdout).toBe(summaryFor({
      hash,
      candidate: CANDIDATE,
      reset: 'not needed — no release yet',
      deploy: 'failed — deploy.sh exited 4',
      byHand: null,
    }));
  });

  it('passes secret values to reset and deploy without forwarding the payload', () => {
    const root = versionedRepository();
    const hash = git(root, 'rev-parse', 'HEAD');
    write(root, 'pipeline/staging/reset.sh', 'printf \'%s\\n\' reset >> seen.txt\nif [ -n "${TROPIS_SECRETS+x}" ]; then printf \'%s\\n\' secrets-set >> seen.txt; else printf \'%s\\n\' secrets-unset >> seen.txt; fi\nprintf \'A=%s\\n\' "$A" >> seen.txt\nprintf \'commit=%s\\n\' "$TROPIS_STAGING_COMMIT" >> seen.txt\nprintf \'tag=%s\\n\' "$TROPIS_PRODUCTION_TAG" >> seen.txt\n');
    write(root, 'pipeline/staging/deploy.sh', `printf '%s\\n' deploy >> seen.txt\nif [ -n "\${TROPIS_SECRETS+x}" ]; then printf '%s\\n' secrets-set >> seen.txt; else printf '%s\\n' secrets-unset >> seen.txt; fi\nprintf 'A=%s\\n' "$A" >> seen.txt\nprintf 'commit=%s\\n' "$TROPIS_STAGING_COMMIT" >> seen.txt\n`);
    const seen = runPipeline(root, ['staging', 'deploy'], {
      env: { TROPIS_SECRETS: '{"A":"1"}' },
    });
    expect(seen.status).toBe(0);
    expect(readFileSync(join(root, 'seen.txt'), 'utf8')).toBe(
      `reset\nsecrets-unset\nA=1\ncommit=${hash}\ntag=v0.10.0\ndeploy\nsecrets-unset\nA=1\ncommit=${hash}\n`,
    );
    const kept = runPipeline(root, ['staging', 'deploy'], {
      env: { A: 'kept', TROPIS_SECRETS: '{"A":"1"}' },
    });
    expect(kept.status).toBe(0);
    expect(readFileSync(join(root, 'seen.txt'), 'utf8')).toBe(
      `reset\nsecrets-unset\nA=1\ncommit=${hash}\ntag=v0.10.0\n`
      + `deploy\nsecrets-unset\nA=1\ncommit=${hash}\n`
      + `reset\nsecrets-unset\nA=kept\ncommit=${hash}\ntag=v0.10.0\n`
      + `deploy\nsecrets-unset\nA=kept\ncommit=${hash}\n`,
    );
  });

  // covers integration: staging-checks-a-tagged-release-candidate#7
  it('hands both scripts the candidate the commit is tagged as, and refuses a commit with none', () => {
    const root = versionedRepository();
    const hash = git(root, 'rev-parse', 'HEAD');
    fillStagingSlot(root, 'printf "%s\\n" "$TROPIS_STAGING_VERSION" >> saw.txt\n');
    git(root, 'tag', 'v2.0.0-rc.10');
    git(root, 'tag', 'v2.0.0-rc.9');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(0);
    expect(readFileSync(join(root, 'saw.txt'), 'utf8')).toBe('2.0.0-rc.10\n2.0.0-rc.10\n');
    expect(result.stdout).toContain(`- Commit: \`${hash}\`\n- Candidate: \`v2.0.0-rc.10\`\n`);
    const later = commit(root, 'nobody tagged this');
    const refused = runPipeline(root, ['staging', 'deploy']);
    expect(refused.status).toBe(1);
    expect(refused.stdout).toBe('');
    expect(refused.stderr).toBe(`staging: ${later} carries no candidate tag — run pipeline.mjs staging tag <X.Y.Z> first\n`);
    expect(readFileSync(join(root, 'saw.txt'), 'utf8')).toBe('2.0.0-rc.10\n2.0.0-rc.10\n');
  });

  it('exits 1 and names the missing script when the slot has only one', () => {
    const root = repository();
    commit(root, 'base');
    write(root, 'pipeline/staging/reset.sh', 'printf ran > reset-ran.txt\n');
    const result = runPipeline(root, ['staging', 'deploy']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('staging: pipeline/staging/ is missing deploy.sh\n');
    expect(statSync(join(root, 'reset-ran.txt'), { throwIfNoEntry: false })).toBeUndefined();
  });

  it('lists the deploy to staging, and what may hold it, in the host command list', () => {
    const root = repository();
    const result = runPipeline(root, ['commands']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain([
      'node .tropis/scripts/pipeline.mjs release-hold "$COMMIT"',
      '# Deploy to staging. Started by hand for one commit on the main branch, never on a push.',
      '# Every stage first, as on a push with nothing skipped; then, with a token that may push a tag:',
      'node .tropis/scripts/pipeline.mjs staging tag "$VERSION" --main origin/<the main branch>',
      'node .tropis/scripts/pipeline.mjs staging deploy',
      '',
    ].join('\n'));
  });
});

/** A main branch of two commits, and a side branch holding a commit main does not. */
function promotedRepository() {
  const root = repository();
  write(root, 'RELEASES.md', '## [Unreleased]\n\n## [1.1.0] — 2026-11-01\n\n- A change.\n');
  const base = commit(root, 'base');
  write(root, 'package.json', '{ "version": "1.1.0" }\n');
  const promotion = commit(root, 'chore(release): 1.1.0');
  git(root, 'checkout', '-q', '-b', 'side', base);
  write(root, 'side.txt', 'side\n');
  const side = commit(root, 'side work');
  git(root, 'checkout', '-q', 'main');
  return { root, base, promotion, side };
}

// What it asks of a project that deploys to staging: guards/release-candidate.test.js.
describe('promote check', () => {
  it('passes a commit main holds with no --version when the staging slot is empty', () => {
    const { root, promotion } = promotedRepository();
    const result = runPipeline(root, ['promote', 'check', promotion]);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`promote: ${promotion} may be tagged\n`);
  });

  it('refuses a commit that is not a full hash', () => {
    const { root, promotion } = promotedRepository();
    const short = runPipeline(root, ['promote', 'check', promotion.slice(0, 7)]);
    expect(short.status).toBe(1);
    expect(short.stderr).toBe(`promote: "${promotion.slice(0, 7)}" is not a full commit hash\n`);
    expect(short.stdout).toBe('');
    const upper = runPipeline(root, ['promote', 'check', promotion.toUpperCase()]);
    expect(upper.status).toBe(1);
    expect(upper.stderr).toBe(`promote: "${promotion.toUpperCase()}" is not a full commit hash\n`);
  });

  it('refuses a full hash that names no commit here', () => {
    const { root } = promotedRepository();
    const missing = 'a'.repeat(40);
    const result = runPipeline(root, ['promote', 'check', missing]);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`promote: ${missing} is not a commit here\n`);
    const tree = git(root, 'rev-parse', 'HEAD^{tree}');
    const notCommit = runPipeline(root, ['promote', 'check', tree]);
    expect(notCommit.status).toBe(1);
    expect(notCommit.stderr).toBe(`promote: ${tree} is not a commit here\n`);
  });

  it('refuses a commit the main branch does not hold', () => {
    const { root, side } = promotedRepository();
    const result = runPipeline(root, ['promote', 'check', side]);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`promote: ${side} is not on the main branch — tag only a commit main holds\n`);
    expect(result.stdout).toBe('');
  });

  it('exits 2 with the usage line on a missing or unknown argument', () => {
    const { root, promotion } = promotedRepository();
    for (const args of [
      ['promote'],
      ['promote', 'nope'],
      ['promote', 'check'],
      ['promote', 'check', promotion, '--version'],
      ['promote', 'check', promotion, '--message', 'x'],
      ['promote', 'check', promotion, '--other', 'x'],
      ['promote', 'check', promotion, promotion],
    ]) {
      const result = runPipeline(root, args);
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/^promote: use check <commit> --version <X\.Y\.Z> \[--message <file>\] .*\n$/);
    }
  });

  it('is in the host command list, as what the promote pipeline runs before it tags', () => {
    const root = repository();
    const result = runPipeline(root, ['commands']);
    expect(result.stdout.endsWith([
      '# Promote to production: the project\'s own pipeline runs this before it tags <commit>.',
      'node .tropis/scripts/pipeline.mjs promote check "$COMMIT" --version "$VERSION" --message "$MESSAGE"',
      '',
    ].join('\n'))).toBe(true);
  });
});

describe('deploy gate', () => {
  const cases = [
    {
      label: 'every stage passed on a push',
      plan: planOf(),
      results: resultsOf(),
      event: 'push',
      expected: 'run',
    },
    {
      label: 'the same results on a pull request do not deploy',
      plan: planOf(),
      results: resultsOf(),
      event: 'pull_request',
      expected: 'skipped',
    },
    {
      label: 'framework failed and the four stage jobs were skipped',
      plan: planOf(),
      results: resultsOf({
        framework: 'failure',
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'push',
      expected: 'held',
    },
    {
      label: 'a stage planned run finished skipped',
      plan: planOf({ sanity: 'empty', integration: 'empty', 'end-to-end': 'empty' }),
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'push',
      expected: 'held',
    },
    {
      label: 'a stage failed',
      plan: planOf(),
      results: resultsOf({ unit: 'failure' }),
      event: 'push',
      expected: 'held',
    },
    {
      label: 'a stage was cancelled',
      plan: planOf(),
      results: resultsOf({ integration: 'cancelled' }),
      event: 'push',
      expected: 'held',
    },
    {
      label: 'a failure is held even on a pull request',
      plan: planOf(),
      results: resultsOf({ unit: 'failure' }),
      event: 'pull_request',
      expected: 'held',
    },
    {
      label: 'a failure is held even when that stage was planned empty',
      plan: planOf({ unit: 'empty' }),
      results: resultsOf({ unit: 'failure' }),
      event: 'push',
      expected: 'held',
    },
    {
      label: 'deploy planned empty, earlier stages passed, on a push',
      plan: planOf({
        sanity: 'empty',
        unit: 'empty',
        integration: 'empty',
        'end-to-end': 'empty',
        deploy: 'empty',
      }),
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'push',
      expected: 'empty',
    },
    {
      label: 'a prose-only change on a push skips deploy',
      plan: planOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
        deploy: 'skipped',
      }),
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'push',
      expected: 'skipped',
    },
    {
      label: 'empty stages beside one that ran still deploy on a push',
      plan: planOf({ sanity: 'empty', integration: 'empty', 'end-to-end': 'empty' }),
      results: resultsOf({
        sanity: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'push',
      expected: 'run',
    },
    {
      label: 'a pull request does not deploy even when deploy was planned empty',
      plan: planOf({
        sanity: 'empty',
        unit: 'empty',
        integration: 'empty',
        'end-to-end': 'empty',
        deploy: 'empty',
      }),
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'pull_request',
      expected: 'skipped',
    },
    {
      label: 'a green pull request with a filled slot runs',
      plan: planOf(),
      results: resultsOf(),
      event: 'pull_request',
      branch: 'filled',
      expected: 'run',
    },
    {
      label: 'a green pull request with a filled slot, where the change was prose only, does not deploy',
      plan: planOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
        deploy: 'skipped',
      }),
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'pull_request',
      branch: 'filled',
      expected: 'skipped',
    },
    {
      label: 'a failed stage holds even when the slot is filled',
      plan: planOf(),
      results: resultsOf({ unit: 'failure' }),
      event: 'pull_request',
      branch: 'filled',
      expected: 'held',
    },
    {
      label: 'a push ignores the slot',
      plan: planOf({
        sanity: 'empty',
        unit: 'empty',
        integration: 'empty',
        'end-to-end': 'empty',
        deploy: 'empty',
      }),
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      event: 'push',
      branch: 'filled',
      expected: 'empty',
    },
  ];

  it.each(cases)('$label', ({ plan, results, event, branch, expected, label }) => {
    pin(gateDecision({ plan, results, event, branch }), expected, label);
  });
});

describe('where the end-to-end stage runs', () => {
  const stagesOf = (e2e) => planOf({ 'end-to-end': e2e });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#4
  it('is the environment only with a filled slot and a planned stage, on a push only where the project keeps the reach list', () => {
    expect(endToEndOn({ stages: stagesOf('run'), branch: 'filled', event: 'pull_request' })).toBe('environment');
    expect(endToEndOn({ stages: stagesOf('run'), branch: 'filled', event: 'push' })).toBe('runner');
    expect(endToEndOn({ stages: stagesOf('run'), branch: 'filled', event: 'push', reach: true })).toBe('environment');
    expect(endToEndOn({ stages: stagesOf('run'), branch: 'empty', event: 'push', reach: true })).toBe('runner');
    expect(endToEndOn({ stages: stagesOf('run'), branch: 'empty', event: 'pull_request' })).toBe('runner');
    expect(endToEndOn({ stages: stagesOf('empty'), branch: 'filled', event: 'pull_request' })).toBe('runner');
    expect(endToEndOn({ stages: stagesOf('skipped'), branch: 'filled', event: 'pull_request' })).toBe('runner');
  });

  function project({ slot = true } = {}) {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    write(root, 'pipeline/end-to-end.sh', 'exit 0\n');
    if (slot) fillBranchSlot(root);
    const base = commit(root, 'base');
    write(root, 'src/a.js', 'a\n');
    const head = commit(root, 'code');
    return { root, base, head };
  }

  const planLines = (root, args) => {
    const result = runPipeline(root, ['plan', ...args]);
    expect(result.status).toBe(0);
    return result.stdout.split('\n').filter((line) => line !== '');
  };

  it('prints end-to-end-on=environment for a pull request with a filled slot', () => {
    const { root, base } = project();
    const lines = planLines(root, ['--base', base, '--event', 'pull_request']);
    expect(lines).toContain('end-to-end=run');
    expect(lines).toContain('end-to-end-on=environment');
    expect(lines.indexOf('end-to-end-on=environment')).toBe(STAGES.length);
    expect(lines.at(-1)).toBe('branch=filled');
  });

  it('prints runner for a push, and for a pull request with an empty slot', () => {
    const filled = project();
    expect(planLines(filled.root, ['--base', filled.base, '--event', 'push'])).toContain('end-to-end-on=runner');
    const empty = project({ slot: false });
    expect(planLines(empty.root, ['--base', empty.base, '--event', 'pull_request'])).toContain('end-to-end-on=runner');
  });

  it('prints no end-to-end-on line without --event', () => {
    const { root, base } = project();
    const lines = planLines(root, ['--base', base]);
    expect(lines.filter((line) => line.startsWith('end-to-end-on='))).toEqual([]);
  });

  it('prints runner when the passed commit makes the stage skipped', () => {
    const { root, base, head } = project();
    write(root, 'docs/a.md', 'a\n');
    commit(root, 'prose');
    const lines = planLines(root, ['--base', base, '--passed', head, '--event', 'pull_request']);
    expect(lines).toContain('end-to-end=skipped');
    expect(lines).toContain('end-to-end-on=runner');
  });

  it('refuses --event with no value', () => {
    const { root } = project();
    const result = runPipeline(root, ['plan', '--event']);
    expect(result.status).toBe(2);
    expect(result.stderr).toBe('plan: --event needs push or pull_request\n');
  });
});

describe('the gate with the end-to-end stage in the environment', () => {
  function gate(root, { plan, event = 'pull_request', results, summary, branch = 'filled' }) {
    return runPipeline(root, [
      'gate', '--plan', '-', '--event', event, '--branch', branch,
      ...(summary ? ['--summary', summary] : []),
      ...Object.entries(results).map(([stage, result]) => `${stage}=${result}`),
    ], { input: `${Object.entries(plan).map(([key, value]) => `${key}=${value}`).join('\n')}\n` });
  }

  const onEnvironment = () => ({ ...planOf(), 'end-to-end-on': 'environment', branch: 'filled' });
  const resultsDeployed = (deployed, overrides = {}) => ({
    ...resultsOf({ 'end-to-end': 'skipped', ...overrides }),
    'end-to-end-deployed': deployed,
  });

  it('takes the deployed result as the stage, and does not deploy again', () => {
    const root = repository();
    const summary = join(root, 'summary.md');
    const result = gate(root, { plan: onEnvironment(), results: resultsDeployed('success'), summary });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('deploy=skipped\n');
    const text = readFileSync(summary, 'utf8');
    expect(text).toContain('| end-to-end | run — passed |');
    expect(text).toContain("| deploy | skipped — the end-to-end stage deployed this commit to the branch's environment |");
  });

  it('holds when the deployed job failed, naming the stage', () => {
    const root = repository();
    const result = gate(root, { plan: onEnvironment(), results: resultsDeployed('failure') });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('deploy=held\n');
    expect(result.stderr).toContain('held — end-to-end did not pass');
  });

  it('holds when the deployed job never started', () => {
    const root = repository();
    const result = gate(root, { plan: onEnvironment(), results: resultsDeployed('skipped') });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('deploy=held\n');
  });

  it('holds on another stage failing even when the deployed job passed', () => {
    const root = repository();
    const result = gate(root, { plan: onEnvironment(), results: resultsDeployed('success', { unit: 'failure' }) });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('held — unit did not pass');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#4
  it('takes it on a push too, and then deploys as a push does', () => {
    const root = repository();
    const plan = onEnvironment();
    const red = gate(root, { plan, event: 'push', results: resultsDeployed('failure') });
    expect(red.status).toBe(1);
    expect(red.stdout).toBe('deploy=held\n');
    const green = gate(root, { plan, event: 'push', results: resultsDeployed('success') });
    expect(green.status).toBe(0);
    expect(green.stdout).toBe('deploy=run\n');
  });

  it('ignores the deployed result when the plan has no end-to-end-on line', () => {
    const root = repository();
    const plan = planOf();
    const pr = gate(root, { plan, results: { ...resultsOf(), 'end-to-end-deployed': 'failure' } });
    expect(pr.status).toBe(0);
    expect(pr.stdout).toBe('deploy=run\n');
    const runner = gate(root, { plan: { ...plan, 'end-to-end-on': 'runner' }, results: { ...resultsOf(), 'end-to-end-deployed': 'failure' } });
    expect(runner.stdout).toBe('deploy=run\n');
  });

  it('exits 2 when the plan says environment and the deployed result is missing', () => {
    const root = repository();
    const result = gate(root, { plan: onEnvironment(), results: resultsOf({ 'end-to-end': 'skipped' }) });
    expect(result.status).toBe(2);
    expect(result.stderr).toBe('gate: missing result for end-to-end-deployed\n');
    expect(result.stdout).toBe('');
  });

  it('decides through gateDecision the same way', () => {
    const plan = onEnvironment();
    expect(gateDecision({ plan, results: resultsDeployed('success'), event: 'pull_request', branch: 'filled' })).toBe('skipped');
    expect(gateDecision({ plan, results: resultsDeployed('failure'), event: 'pull_request', branch: 'filled' })).toBe('held');
  });
});

describe('deploy gate with a passed commit', () => {
  const PASSED = 'b'.repeat(40);
  const skippedStages = { sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' };
  const plan = { ...planOf(skippedStages), passed: PASSED };
  const results = resultsOf(skippedStages);

  it('does not redeploy the branch environment on a pull request, even with the slot filled', () => {
    expect(gateDecision({ plan, results, event: 'pull_request', branch: 'filled' })).toBe('skipped');
  });

  it('still deploys on the push to main', () => {
    expect(gateDecision({ plan, results, event: 'push' })).toBe('run');
  });

  it('holds on both events when a stage that was planned to run did not pass', () => {
    const bad = resultsOf({ ...skippedStages, framework: 'failure' });
    expect(gateDecision({ plan, results: bad, event: 'push' })).toBe('held');
    expect(gateDecision({ plan, results: bad, event: 'pull_request', branch: 'filled' })).toBe('held');
  });
});

describe('prose patterns', () => {
  const prose = [
    '# comment',
    '',
    'docs/',
    '!docs/kept.md',
    '*.md',
    'src/*.js',
    'notes/**/*.md',
  ].join('\n');

  it('matches a directory, a single segment, and across segments', () => {
    expect(matchesProse('docs/a.md', prose)).toBe(true);
    expect(matchesProse('docs/sub/a.md', prose)).toBe(true);
    expect(matchesProse('docs-extra/a.md', prose)).toBe(false);
    expect(matchesProse('README.md', prose)).toBe(true);
    expect(matchesProse('docs/README.md', '*.md')).toBe(false);
    expect(matchesProse('src/a.js', prose)).toBe(true);
    expect(matchesProse('src/lib/a.js', prose)).toBe(false);
    expect(matchesProse('notes/a.md', prose)).toBe(true);
    expect(matchesProse('notes/sub/a.md', prose)).toBe(true);
  });

  it('lets the last matching line win, including a re-include', () => {
    expect(matchesProse('docs/kept.md', prose)).toBe(false);
    expect(matchesProse('docs/kept.md', '!docs/kept.md\ndocs/\n')).toBe(true);
    expect(matchesProse('docs/a.md', null)).toBe(false);
  });

  it('treats a change as prose and framework only when every path is one or the other', () => {
    expect(isProseAndFramework(['docs/a.md', '.claude/x.md'], 'docs/\n')).toBe(true);
    expect(isProseAndFramework(['docs/a.md', 'src/a.js'], 'docs/\n')).toBe(false);
    expect(isProseAndFramework([], 'docs/\n')).toBe(false);
  });
});

describe('stageOfTest', () => {
  const lists = (files) => {
    const root = mkdtempSync(join(tmpdir(), 'tropis-stage-of-test-'));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(root, 'pipeline'), { recursive: true });
      writeFileSync(join(root, 'pipeline', name), text);
    }
    return root;
  };
  // covers unit: replay-names-tests-its-stage-cannot-run#2
  it('gives a test no list matches to the unit stage', () => {
    const none = lists({});
    expect(stageOfTest(none, 'src/a.test.js')).toBe('unit');
    const root = lists({ 'end-to-end-tests.txt': 'e2e/\n' });
    expect(stageOfTest(root, 'src/a.test.js')).toBe('unit');
    rmSync(none, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  });

  // covers unit: replay-names-tests-its-stage-cannot-run#2
  it('names the stage whose list matches', () => {
    const root = lists({
      'end-to-end-tests.txt': 'e2e/\n',
      'integration-tests.txt': '**/*.integration.test.js\n',
    });
    expect(stageOfTest(root, 'e2e/login.spec.ts')).toBe('end-to-end');
    expect(stageOfTest(root, 'src/db/store.integration.test.js')).toBe('integration');
    rmSync(root, { recursive: true, force: true });
  });

  // covers unit: replay-names-tests-its-stage-cannot-run#2
  it('decides by the list\'s own patterns, not by a folder\'s name', () => {
    const root = lists({ 'end-to-end-tests.txt': 'browser/**/*.flow.js\n' });
    expect(stageOfTest(root, 'e2e/login.spec.ts')).toBe('unit');
    expect(stageOfTest(root, 'browser/a/b.flow.js')).toBe('end-to-end');
    rmSync(root, { recursive: true, force: true });
  });

  // covers unit: replay-names-tests-its-stage-cannot-run#2
  it('lets a ! line re-include a test for the unit stage', () => {
    const root = lists({ 'end-to-end-tests.txt': 'e2e/\n!e2e/helpers.test.js\n' });
    expect(stageOfTest(root, 'e2e/helpers.test.js')).toBe('unit');
    rmSync(root, { recursive: true, force: true });
  });

  // covers unit: replay-names-tests-its-stage-cannot-run#2
  it('gives a test two lists match to the first stage in stage order', () => {
    const root = lists({ 'sanity-tests.txt': 'smoke/\n', 'end-to-end-tests.txt': 'smoke/\n' });
    expect(stageOfTest(root, 'smoke/a.test.js')).toBe('sanity');
    rmSync(root, { recursive: true, force: true });
  });

  // covers unit: replay-names-tests-its-stage-cannot-run#2
  it('reads no list for the unit stage', () => {
    const root = lists({ 'unit-tests.txt': 'src/\n', 'end-to-end-tests.txt': 'src/\n' });
    expect(stageOfTest(root, 'src/a.test.js')).toBe('end-to-end');
    rmSync(root, { recursive: true, force: true });
  });
});

describe('what may go straight to main', () => {
  const list = [
    '# comment',
    'docs/',
    '!docs/kept.md',
    'to-main: RELEASES.md',
    'to-main:   notes/',
    'to-main:',
    '!RELEASES.md',
  ].join('\n');

  // covers unit: project-settings-are-listed-and-held-once#5
  it('matches a to-main: line by its pattern, trimmed, and nothing when the list is absent', () => {
    expect(matchesToMain('RELEASES.md', list)).toBe(true);
    expect(matchesToMain('notes/a.md', list)).toBe(true);
    expect(matchesToMain('docs/a.md', list)).toBe(false);
    expect(matchesToMain('src/a.js', list)).toBe(false);
    expect(matchesToMain('RELEASES.md', null)).toBe(false);
  });

  // covers unit: project-settings-are-listed-and-held-once#4, project-settings-are-listed-and-held-once#5
  it('does not count a path named only by a to-main: line as prose', () => {
    expect(matchesProse('RELEASES.md', list)).toBe(false);
    expect(matchesProse('notes/a.md', list)).toBe(false);
    expect(matchesProse('to-main: RELEASES.md', list)).toBe(false);
    expect(matchesProse('docs/a.md', list)).toBe(true);
    expect(isProseAndFramework(['RELEASES.md'], list)).toBe(false);
    expect(isProseAndFramework(['docs/a.md', 'RELEASES.md'], list)).toBe(false);
  });

  // covers unit: project-settings-are-listed-and-held-once#2, project-settings-are-listed-and-held-once#4, project-settings-are-listed-and-held-once#5
  it('lets a framework path, prose and a to-main: path through, and neither code nor .claude/', () => {
    expect(mayGoStraightToMain('feature-catalog.yaml', list)).toBe(true);
    expect(mayGoStraightToMain('AGENTS.md', list)).toBe(true);
    expect(mayGoStraightToMain('.tropis/project.json', list)).toBe(true);
    expect(mayGoStraightToMain('docs/a.md', list)).toBe(true);
    expect(mayGoStraightToMain('RELEASES.md', list)).toBe(true);
    expect(mayGoStraightToMain('src/a.js', list)).toBe(false);
    expect(mayGoStraightToMain('docs/kept.md', list)).toBe(false);
    expect(mayGoStraightToMain('.claude/settings.json', list)).toBe(false);
    expect(mayGoStraightToMain('.claude', list)).toBe(false);
    expect(mayGoStraightToMain('docs/a.md', null)).toBe(false);
    expect(mayGoStraightToMain('feature-catalog.yaml', null)).toBe(true);
  });

  // covers unit: project-settings-are-listed-and-held-once#5
  it('keeps a to-main: path through though a later ! line names it', () => {
    expect(matchesToMain('RELEASES.md', list)).toBe(true);
    expect(mayGoStraightToMain('RELEASES.md', list)).toBe(true);
  });

  // covers unit: project-settings-are-listed-and-held-once#4
  it('answers yes or no for each path on standard input, in order, from the project list', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\nto-main: RELEASES.md\n');
    commit(root, 'base');
    const result = runPipeline(root, ['to-main'], {
      input: 'src/a.js\ndocs/a.md\n\nRELEASES.md\n.claude/settings.json\nAGENTS.md\n',
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe([
      'no src/a.js',
      'yes docs/a.md',
      'yes RELEASES.md',
      'no .claude/settings.json',
      'yes AGENTS.md',
      '',
    ].join('\n'));
  });

  it('refuses an argument to to-main, and outside a git repository says so', () => {
    const root = repository();
    const refused = runPipeline(root, ['to-main', 'docs/a.md'], { input: '' });
    expect(refused.status).toBe(2);
    expect(refused.stderr).toContain('usage');
    expect(refused.stdout).toBe('');
    const outside = mkdtempSync(join(tmpdir(), 'tropis-outside-'));
    temps.push(outside);
    const lost = runPipeline(outside, ['to-main'], { input: 'docs/a.md\n', env: { GIT_CEILING_DIRECTORIES: tmpdir() } });
    expect(lost.status).toBe(1);
    expect(lost.stderr).toBe('pipeline: not a git repository\n');
  });

  // covers unit: project-settings-are-listed-and-held-once#5
  it('ships a starter list with README.md and docs/ as prose and the release notes as to-main:', () => {
    const starter = readFileSync(join(blueprint, 'templates/prose.txt'), 'utf8');
    expect(matchesProse('README.md', starter)).toBe(true);
    expect(matchesProse('docs/a.md', starter)).toBe(true);
    expect(matchesProse('RELEASES.md', starter)).toBe(false);
    expect(matchesToMain('RELEASES.md', starter)).toBe(true);
    expect(starter.split('\n')).toContain('to-main: RELEASES.md');
  });

  // covers unit: project-settings-are-listed-and-held-once#1, project-settings-are-listed-and-held-once#5
  it('the operator guide lists the files a project owns, before the pipeline, and explains to-main:', () => {
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8');
    const own = guide.indexOf('\n## The files you own\n');
    const pipelineAt = guide.indexOf('\n## The pipeline\n');
    expect(own).toBeGreaterThan(-1);
    expect(pipelineAt).toBeGreaterThan(own);
    const section = guide.slice(own, pipelineAt);
    expect(section).toContain('| File | What reads it | Format |');
    for (const path of [
      '.tropis/project.json', '.tropis/worktree-setup.txt', 'AGENTS.md', '.claude/settings.json',
      '.claude/rule-areas.json', '.claude/rule-additions/', '.claude/rules/', '.claude/commands/',
      'pipeline/prose.txt', 'pipeline/<stage>.sh', 'pipeline/install.sh', 'pipeline/keep.txt',
      'pipeline/framework.sh', 'pipeline/branch/', 'pipeline/staging/', 'pipeline/docs/publish.sh',
      'pipeline/architecture.mjs', '.github/workflows/pipeline.yml', '.github/workflow-triggers.yaml',
      'allowed-licences.yaml', 'docs/playbooks/test-strategy.md', 'docs/playbooks/test-coverage.yaml',
      'docs/backlog-board/bands.yaml', 'docs/user/',
    ]) expect(section).toContain(`\`${path}\``);
    const pipelineSection = guide.slice(pipelineAt).replace(/\s+/g, ' ');
    expect(pipelineSection).toContain('`to-main: <pattern>`');
    expect(pipelineSection).toContain('a file a check reads cannot be prose');
    expect(pipelineSection).toContain('It is the list the commit hook reads');
    expect(pipelineSection).toContain('`node .tropis/scripts/pipeline.mjs to-main`');
  });
});

describe('plan from a git repository', () => {
  const ZEROS = '0000000000000000000000000000000000000000';

  function expectPlan(root, args, expected, stderrIncludes) {
    const result = runPipeline(root, ['plan', ...args]);
    expect(result.status).toBe(0);
    const { stages, lines } = parsePlan(result.stdout);
    expect(lines.filter((line) => !line.startsWith('branch='))).toHaveLength(STAGES.length);
    expect(stages.branch).toBe('empty');
    delete stages.branch;
    expect(stages).toEqual(expected);
    if (stderrIncludes === undefined) expect(result.stderr).toBe('');
    else expect(result.stderr.trim()).toBe(stderrIncludes);
  }

  function skipped() {
    const stages = { framework: 'run' };
    for (const stage of STAGES) if (stage !== 'framework') stages[stage] = 'skipped';
    return stages;
  }

  function full(present = []) {
    const stages = { framework: 'run' };
    for (const stage of STAGES) {
      if (stage === 'framework') continue;
      stages[stage] = present.includes(stage) ? 'run' : 'empty';
    }
    return stages;
  }

  it('prints the six stage names', () => {
    const root = repository();
    const result = runPipeline(root, ['stages']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${STAGES.join('\n')}\n`);
  });

  it('skips every stage but framework when only prose and framework files changed', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    const base = commit(root, 'base');
    write(root, 'docs/a.md', 'a\n');
    write(root, '.claude/x.md', 'x\n');
    commit(root, 'docs and framework');
    expectPlan(root, ['--base', base], skipped());
  });

  it('runs or leaves empty each stage that has a script when code changed too', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    write(root, 'pipeline/unit.sh', 'exit 0\n');
    write(root, 'pipeline/deploy.sh', 'exit 0\n');
    const base = commit(root, 'base');
    write(root, 'docs/a.md', 'a\n');
    write(root, 'src/a.js', 'a\n');
    commit(root, 'code');
    expectPlan(root, ['--base', base], full(['unit', 'deploy']));
  });

  it('lists both sides of a move, so a file moved into prose is not prose only', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    write(root, 'src/a.js', 'same\n');
    const base = commit(root, 'base');
    mkdirSync(join(root, 'docs'));
    git(root, 'mv', 'src/a.js', 'docs/a.md');
    commit(root, 'move');
    // The fixture is a rename. Without --no-renames only the prose path remains.
    const renamed = git(root, 'diff', '--name-only', `${base}...HEAD`);
    const both = git(root, 'diff', '--name-only', '--no-renames', `${base}...HEAD`);
    expect(renamed.split('\n').filter(Boolean)).toEqual(['docs/a.md']);
    expect(both.split('\n').filter(Boolean).sort()).toEqual(['docs/a.md', 'src/a.js']);
    expectPlan(root, ['--base', base], full());
  });

  it('runs everything when a prose directory re-includes a guarded document', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', '# guarded\n\ndocs/\n!docs/kept.md\n');
    const base = commit(root, 'base');
    write(root, 'docs/kept.md', 'kept\n');
    commit(root, 'guarded');
    expectPlan(root, ['--base', base], full());
    git(root, 'checkout', '-q', '-b', 'other', base);
    write(root, 'docs/other.md', 'other\n');
    const head = commit(root, 'other');
    expectPlan(root, ['--base', base, '--head', head], skipped());
  });

  it('does not treat docs as prose when prose.txt is missing', () => {
    const root = repository();
    const base = commit(root, 'base');
    write(root, 'docs/a.md', 'a\n');
    commit(root, 'docs');
    expectPlan(root, ['--base', base], full());
  });

  it('matches * inside one segment and ** across segments', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'src/*.js\nnotes/**/*.md\n');
    const base = commit(root, 'base');
    write(root, 'src/a.js', 'a\n');
    const star = commit(root, 'star');
    expectPlan(root, ['--base', base, '--head', star], skipped());
    git(root, 'checkout', '-q', '-b', 'nested', base);
    write(root, 'src/lib/a.js', 'a\n');
    const nested = commit(root, 'nested');
    expectPlan(root, ['--base', base, '--head', nested], full());
    git(root, 'checkout', '-q', '-b', 'deep', base);
    write(root, 'notes/sub/a.md', 'a\n');
    const deep = commit(root, 'deep');
    expectPlan(root, ['--base', base, '--head', deep], skipped());
  });

  it('lets a later docs/ line win over an earlier re-include', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', '!docs/kept.md\ndocs/\n');
    const base = commit(root, 'base');
    write(root, 'docs/kept.md', 'kept\n');
    commit(root, 'kept');
    expectPlan(root, ['--base', base], skipped());
  });

  it('counts the two framework paths that are not in the export-ignore loop', () => {
    const root = repository();
    const base = commit(root, 'base');
    write(root, 'docs/model-picks.md', 'picks\n');
    write(root, 'pipeline/framework.sh', 'exit 0\n');
    commit(root, 'framework');
    expectPlan(root, ['--base', base], skipped());
  });

  it('does a full run when no base is given, and says why', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    commit(root, 'base');
    write(root, 'docs/a.md', 'a\n');
    commit(root, 'docs');
    expectPlan(root, [], full(), 'plan: no base was given, so this is a full run');
  });

  it('does a full run when the base is all zeros, and says why', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    commit(root, 'base');
    write(root, 'docs/a.md', 'a\n');
    commit(root, 'docs');
    expectPlan(root, ['--base', ZEROS], full(), 'plan: the base is all zeros, so this is a full run');
  });

  it('does a full run when the base does not resolve, and says why', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    commit(root, 'base');
    write(root, 'docs/a.md', 'a\n');
    commit(root, 'docs');
    expectPlan(
      root,
      ['--base', 'not-a-revision'],
      full(),
      'plan: the base does not resolve, so this is a full run',
    );
  });

  it('on --closed, skips every stage and says whether the slot is empty or filled', () => {
    const emptyRoot = repository();
    const empty = runPipeline(emptyRoot, ['plan', '--closed']);
    expect(empty.status).toBe(0);
    const skipped = [...STAGES.map((stage) => `${stage}=skipped`), 'branch=empty'].join('\n');
    expect(empty.stdout).toBe(`${skipped}\n`);
    const filledRoot = repository();
    fillBranchSlot(filledRoot);
    const filled = runPipeline(filledRoot, ['plan', '--closed']);
    expect(filled.status).toBe(0);
    expect(filled.stdout).toBe(`${skipped.replace('branch=empty', 'branch=filled')}\n`);
  });

  it('on --closed, exits 1 and names the missing script when the slot is partial', () => {
    const root = repository();
    write(root, 'pipeline/branch/create.sh', 'exit 0\n');
    write(root, 'pipeline/branch/deploy.sh', 'exit 0\n');
    const result = runPipeline(root, ['plan', '--closed']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('remove.sh');
    expect(result.stderr).not.toContain('create.sh');
    expect(result.stderr).not.toContain('deploy.sh');
  });

  it('exits 2 when --closed is given --base', () => {
    const root = repository();
    const result = runPipeline(root, ['plan', '--closed', '--base', 'x']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--closed takes --base and --head together, and nothing else');
  });

  it('does a full run when the diff lists no paths, and says why', () => {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    const base = commit(root, 'base');
    expectPlan(
      root,
      ['--base', base, '--head', base],
      full(),
      'plan: the diff lists no paths, so this is a full run',
    );
  });

  describe('with --passed', () => {
    const NONE = 'a'.repeat(40);

    /** Base, then a code commit that "passed" on the branch. */
    function passedProject() {
      const root = repository();
      write(root, 'pipeline/prose.txt', 'docs/\n');
      write(root, 'pipeline/unit.sh', 'exit 0\n');
      write(root, 'pipeline/deploy.sh', 'exit 0\n');
      write(root, 'src/keep.js', 'keep\n');
      const base = commit(root, 'base');
      write(root, 'src/a.js', 'a\n');
      const passed = commit(root, 'code, which passed');
      return { root, base, passed };
    }

    function planWith(root, args) {
      const result = runPipeline(root, ['plan', ...args]);
      expect(result.status).toBe(0);
      const lines = result.stdout.split('\n').filter((line) => line !== '');
      return { lines, stages: parsePlan(result.stdout).stages, stderr: result.stderr.trim() };
    }

    const SKIPS = {
      framework: 'run', sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped', deploy: 'run',
    };
    const TODAY = {
      framework: 'run', sanity: 'empty', unit: 'run', integration: 'empty', 'end-to-end': 'empty', deploy: 'run',
    };
    const stagesOnly = (stages) => Object.fromEntries(STAGES.map((stage) => [stage, stages[stage]]));

    it('skips the four stages and still deploys when only prose followed the passed commit', () => {
      const { root, base, passed } = passedProject();
      write(root, 'docs/a.md', 'a\n');
      commit(root, 'prose');
      const out = planWith(root, ['--base', base, '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual(SKIPS);
      expect(out.lines).toEqual([...STAGES.map((stage) => `${stage}=${SKIPS[stage]}`), `passed=${passed}`, 'branch=empty']);
      expect(out.stderr).toBe(`plan: the code passed at ${passed.slice(0, 7)}, so the stages are skipped`);
    });

    // covers unit: review-record-check-fails-on-the-pull-request#4
    it('skips them when the tree is identical to the passed one, as on the push to main', () => {
      const { root, base, passed } = passedProject();
      const merged = git(root, 'commit-tree', `${passed}^{tree}`, '-p', base, '-m', 'squash');
      const out = planWith(root, ['--base', base, '--head', merged, '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual(SKIPS);
      expect(out.stages.passed).toBe(passed);
    });

    it('plans from the whole diff when code changed after the passed commit', () => {
      const { root, base, passed } = passedProject();
      write(root, 'src/b.js', 'b\n');
      commit(root, 'more code');
      const out = planWith(root, ['--base', base, '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual(TODAY);
      expect(out.lines.some((line) => line.startsWith('passed='))).toBe(false);
      expect(out.stderr).toBe(`plan: code changed since ${passed.slice(0, 7)} passed, so this is planned from the whole diff`);
    });

    it('plans from the whole diff when the passed commit does not resolve', () => {
      const { root, base } = passedProject();
      const out = planWith(root, ['--base', base, '--passed', NONE]);
      expect(stagesOnly(out.stages)).toEqual(TODAY);
      expect(out.lines.some((line) => line.startsWith('passed='))).toBe(false);
      expect(out.stderr).toBe(`plan: ${NONE} does not resolve, so this is planned from the whole diff`);
    });

    it('plans as before without --passed (the existing test "runs or leaves empty each stage that has a script" covers the same diff shape)', () => {
      const { root, base } = passedProject();
      const out = planWith(root, ['--base', base]);
      expect(stagesOnly(out.stages)).toEqual(TODAY);
      expect(out.lines).toHaveLength(STAGES.length + 1);
      expect(out.stderr).toBe('');
    });

    it('leaves a prose-only diff skipped, deploy included, and prints no passed line', () => {
      const { root, passed } = passedProject();
      write(root, 'docs/a.md', 'a\n');
      commit(root, 'prose');
      const out = planWith(root, ['--base', passed, '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual({
        framework: 'run', sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped', deploy: 'skipped',
      });
      expect(out.lines.some((line) => line.startsWith('passed='))).toBe(false);
    });

    it('compares trees, so a change the passed commit had and the head dropped counts as code', () => {
      const root = repository();
      write(root, 'pipeline/prose.txt', 'docs/\n');
      write(root, 'pipeline/unit.sh', 'exit 0\n');
      write(root, 'pipeline/deploy.sh', 'exit 0\n');
      write(root, 'README.txt', 'x\n');
      const base = commit(root, 'base');
      write(root, 'src/b.js', 'b\n');
      const shared = commit(root, 'shared code');
      write(root, 'src/a.js', 'a\n');
      const passed = commit(root, 'passed has a.js');
      git(root, 'checkout', '-q', '-b', 'other', shared);
      write(root, 'docs/a.md', 'a\n');
      commit(root, 'head only adds prose');
      // From the merge base the head differs from `passed` in prose only; tree to tree it lacks src/a.js.
      expect(git(root, 'diff', '--name-only', `${passed}...HEAD`)).toBe('docs/a.md');
      const out = planWith(root, ['--base', base, '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual(TODAY);
      expect(out.lines.some((line) => line.startsWith('passed='))).toBe(false);
      expect(out.stderr).toContain('code changed since');
    });

    // covers unit: deciding-and-framework-checks-share-one-job#3
    it('on a push whose tree is the passed one, skips the framework checks too', () => {
      const { root, base, passed } = passedProject();
      const merged = git(root, 'commit-tree', `${passed}^{tree}`, '-p', base, '-m', 'squash');
      const out = planWith(root, ['--base', base, '--head', merged, '--event', 'push', '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual({ ...SKIPS, framework: 'skipped' });
      expect(out.stages.passed).toBe(passed);
      expect(out.stderr).toBe(`plan: the files passed at ${passed.slice(0, 7)}, so the framework checks and the stages are skipped`);
      const itself = planWith(root, ['--base', base, '--head', passed, '--event', 'push', '--passed', passed]);
      expect(stagesOnly(itself.stages)).toEqual({ ...SKIPS, framework: 'skipped' });
      expect(itself.stages.passed).toBe(passed);
    });

    // covers unit: deciding-and-framework-checks-share-one-job#3
    it('on a push whose tree differs from the passed one in prose alone, still runs the framework checks', () => {
      const { root, base, passed } = passedProject();
      write(root, 'docs/a.md', 'a\n');
      commit(root, 'prose');
      const out = planWith(root, ['--base', base, '--event', 'push', '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual(SKIPS);
      expect(out.stages.passed).toBe(passed);
    });

    // covers unit: deciding-and-framework-checks-share-one-job#3
    it('on a push whose tree differs from the passed one in a framework file alone, still runs the framework checks', () => {
      const { root, base, passed } = passedProject();
      write(root, '.claude/x.md', 'x\n');
      commit(root, 'framework');
      const out = planWith(root, ['--base', base, '--event', 'push', '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual(SKIPS);
    });

    // covers unit: deciding-and-framework-checks-share-one-job#3
    it('on a pull request whose tree is the passed one, still runs the framework checks', () => {
      const { root, base, passed } = passedProject();
      const out = planWith(root, [
        '--base', base, '--head', passed, '--event', 'pull_request', '--action', 'synchronize', '--passed', passed,
      ]);
      expect(stagesOnly(out.stages)).toEqual(SKIPS);
      expect(out.stages.passed).toBe(passed);
    });

    // covers unit: deciding-and-framework-checks-share-one-job#3
    it('on a push of prose alone whose tree is the passed one, skips the framework checks too', () => {
      const root = repository();
      write(root, 'pipeline/prose.txt', 'docs/\n');
      write(root, 'pipeline/unit.sh', 'exit 0\n');
      write(root, 'pipeline/deploy.sh', 'exit 0\n');
      const base = commit(root, 'base');
      write(root, 'docs/a.md', 'a\n');
      const passed = commit(root, 'prose, which passed');
      const merged = git(root, 'commit-tree', `${passed}^{tree}`, '-p', base, '-m', 'squash');
      const out = planWith(root, ['--base', base, '--head', merged, '--event', 'push', '--passed', passed]);
      expect(stagesOnly(out.stages)).toEqual({
        framework: 'skipped', sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped', deploy: 'skipped',
      });
      expect(out.stages.passed).toBe(passed);
    });

    it('refuses --passed with --closed', () => {
      const root = repository();
      const result = runPipeline(root, ['plan', '--closed', '--passed', 'x']);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('--closed takes --base and --head together, and nothing else');
    });
  });
});

describe('a pull request of prose alone', () => {
  const NOTE = 'plan: only prose and framework files in this pull request, so no environment is created or removed';

  /** A filled slot, `docs/` as prose, and the base commit. */
  function proseProject({ filled = true } = {}) {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    if (filled) fillBranchSlot(root);
    return { root, base: commit(root, 'base') };
  }

  function planPr(root, base, head, action, before) {
    const args = ['plan', '--base', base, '--head', head, '--event', 'pull_request', '--action', action];
    if (before !== undefined) args.push('--before', before);
    const result = runPipeline(root, args);
    expect(result.status).toBe(0);
    return { lines: result.stdout.split('\n').filter((line) => line !== ''), stderr: result.stderr };
  }

  describe('pullRequestProse', () => {
    it('is true for prose and framework files, false for code, and null for a revision that does not resolve', () => {
      const { root, base } = proseProject();
      write(root, 'docs/a.md', 'a\n');
      const prose = commit(root, 'docs');
      write(root, 'src/a.js', 'a\n');
      const code = commit(root, 'code');
      expect(pullRequestProse(root, { base, head: prose })).toBe(true);
      expect(pullRequestProse(root, { base, head: code })).toBe(false);
      expect(pullRequestProse(root, { base, head: 'nope' })).toBeNull();
      expect(pullRequestProse(root, { base: 'nope', head: code })).toBeNull();
      expect(pullRequestProse(root, { base, head: '0'.repeat(40) })).toBeNull();
    });

    it('is false for no files at all', () => {
      const { root, base } = proseProject();
      expect(pullRequestProse(root, { base, head: base })).toBe(false);
    });
  });

  describe('createDecision', () => {
    const cases = [
      ['an empty slot', { branch: 'empty', action: 'opened', prose: false }, 'skipped'],
      ['prose, opened', { branch: 'filled', action: 'opened', prose: true }, 'skipped'],
      ['prose, synchronize', { branch: 'filled', action: 'synchronize', prose: true, proseBefore: true }, 'skipped'],
      ['code, opened', { branch: 'filled', action: 'opened', prose: false }, 'run'],
      ['code, reopened', { branch: 'filled', action: 'reopened', prose: false }, 'run'],
      ['unknown, opened', { branch: 'filled', action: 'opened', prose: null }, 'run'],
      ['code, synchronize, prose before', { branch: 'filled', action: 'synchronize', prose: false, proseBefore: true }, 'run'],
      ['code, synchronize, unknown before', { branch: 'filled', action: 'synchronize', prose: false, proseBefore: null }, 'run'],
      ['code, synchronize, code before', { branch: 'filled', action: 'synchronize', prose: false, proseBefore: false }, 'skipped'],
      ['code, any other action', { branch: 'filled', action: 'edited', prose: false }, 'skipped'],
      ['code, ready, no green run', { branch: 'filled', action: 'ready_for_review', prose: false, proseBefore: null }, 'run'],
      ['code, ready, green run was prose', { branch: 'filled', action: 'ready_for_review', prose: false, proseBefore: true }, 'run'],
      ['code, ready, green run had code', { branch: 'filled', action: 'ready_for_review', prose: false, proseBefore: false }, 'skipped'],
      ['prose, ready', { branch: 'filled', action: 'ready_for_review', prose: true, proseBefore: null }, 'skipped'],
      ['empty slot, ready', { branch: 'empty', action: 'ready_for_review', prose: false }, 'skipped'],
    ];
    for (const [name, input, expected] of cases) {
      // covers unit: pipeline-runs-when-a-pull-request-is-ready#2
      it(`${name} is ${expected}`, () => {
        expect(createDecision(input)).toBe(expected);
      });
    }
  });

  describe('createDecision after a cancelled run', () => {
    const synchronize = { branch: 'filled', action: 'synchronize', prose: false, proseBefore: false };
    // covers unit: a-superseded-pull-request-run-is-cancelled#4
    it('creates on a push when an earlier run\'s creation may have been cancelled, and nowhere else', () => {
      expect(createDecision({ ...synchronize, cancelledCreate: true })).toBe('run');
      expect(createDecision({ ...synchronize, cancelledCreate: false })).toBe('skipped');
      expect(createDecision(synchronize)).toBe('skipped');
      expect(createDecision({ ...synchronize, prose: true, cancelledCreate: true })).toBe('skipped');
      for (const action of ['opened', 'reopened', 'closed']) {
        for (const prose of [true, false]) {
          const input = { branch: 'filled', action, prose };
          expect([action, prose, createDecision({ ...input, cancelledCreate: true })])
            .toEqual([action, prose, createDecision(input)]);
        }
      }
    });
  });

  describe('plan --action', () => {
    it('says prose=yes and create=skipped for prose alone, and why on stderr', () => {
      const { root, base } = proseProject();
      write(root, 'docs/a.md', 'a\n');
      const head = commit(root, 'docs');
      const { lines, stderr } = planPr(root, base, head, 'opened');
      expect(lines).toEqual([
        ...STAGES.map((stage) => `${stage}=${stage === 'framework' ? 'run' : 'skipped'}`),
        'end-to-end-on=runner',
        'prose=yes',
        'create=skipped',
        'branch=filled',
      ]);
      expect(stderr.trim()).toBe(NOTE);
    });

    it('says prose=no and create=run when code changed', () => {
      const { root, base } = proseProject();
      write(root, 'src/a.js', 'a\n');
      const head = commit(root, 'code');
      const { lines, stderr } = planPr(root, base, head, 'opened');
      expect(lines).toContain('prose=no');
      expect(lines).toContain('create=run');
      expect(stderr).not.toContain(NOTE);
    });

    it('creates on the first push that gives a prose pull request code, and not on the next', () => {
      const { root, base } = proseProject();
      write(root, 'docs/a.md', 'a\n');
      const prose = commit(root, 'docs');
      write(root, 'src/a.js', 'a\n');
      const code = commit(root, 'code');
      write(root, 'src/b.js', 'b\n');
      const more = commit(root, 'more code');
      const first = planPr(root, base, code, 'synchronize', prose);
      expect(first.lines).toContain('prose=no');
      expect(first.lines).toContain('create=run');
      const next = planPr(root, base, more, 'synchronize', code);
      expect(next.lines).toContain('prose=no');
      expect(next.lines).toContain('create=skipped');
    });

    // covers unit: pipeline-runs-when-a-pull-request-is-ready#2
    it('plan --action ready_for_review creates unless a green run had code', () => {
      const { root, base } = proseProject();
      write(root, 'docs/a.md', 'a\n');
      const prose = commit(root, 'docs');
      write(root, 'src/a.js', 'a\n');
      const code = commit(root, 'code');
      write(root, 'src/b.js', 'b\n');
      const head = commit(root, 'more code');
      const ready = (...passed) => {
        const result = runPipeline(root, ['plan', '--base', base, '--head', head, '--event', 'pull_request',
          '--action', 'ready_for_review', ...passed]);
        expect(result.status).toBe(0);
        return result.stdout.split('\n').filter((line) => line !== '');
      };
      expect(ready()).toContain('create=run');
      expect(ready('--passed', code)).toContain('create=skipped');
      expect(ready('--passed', prose)).toContain('create=run');
    });

    it('is not prose when code was added and taken out again', () => {
      const { root, base } = proseProject();
      write(root, 'src/a.js', 'a\n');
      commit(root, 'code');
      git(root, 'rm', '-q', 'src/a.js');
      write(root, 'docs/a.md', 'a\n');
      const head = commit(root, 'revert, and a page');
      expect(git(root, 'diff', '--name-only', `${base}...${head}`)).toBe('docs/a.md');
      const { lines } = planPr(root, base, head, 'opened');
      expect(lines).toContain('prose=no');
      expect(lines).toContain('create=run');
    });

    it('creates when the head before the push does not resolve or is all zeros', () => {
      const { root, base } = proseProject();
      write(root, 'src/a.js', 'a\n');
      const head = commit(root, 'code');
      for (const before of ['not-a-revision', '0'.repeat(40)]) {
        expect(planPr(root, base, head, 'synchronize', before).lines).toContain('create=run');
      }
    });

    it('skips creating whatever the diff when the slot is empty, and writes no note', () => {
      const { root, base } = proseProject({ filled: false });
      write(root, 'docs/a.md', 'a\n');
      const prose = commit(root, 'docs');
      write(root, 'src/a.js', 'a\n');
      const code = commit(root, 'code');
      for (const head of [prose, code]) {
        const { lines, stderr } = planPr(root, base, head, 'opened');
        expect(lines).toContain('create=skipped');
        expect(lines).toContain('branch=empty');
        expect(stderr).not.toContain(NOTE);
      }
    });

    it('prints no prose and no create line without --action', () => {
      const { root, base } = proseProject();
      write(root, 'docs/a.md', 'a\n');
      const head = commit(root, 'docs');
      const result = runPipeline(root, ['plan', '--base', base, '--head', head, '--event', 'pull_request']);
      expect(result.status).toBe(0);
      expect(result.stdout).not.toMatch(/^(prose|create)=/m);
      expect(result.stderr).toBe('');
    });

    it('refuses the arguments it cannot use, each with status 2', () => {
      const { root, base } = proseProject();
      const cases = [
        [['--base', base, '--action', 'opened'], 'plan: --action needs --event pull_request'],
        [['--base', base, '--event', 'push', '--action', 'opened'], 'plan: --action needs --event pull_request'],
        [['--base', base, '--event', 'pull_request', '--action', 'opened', '--before', base], 'plan: --before is for --action synchronize'],
        [['--base', base, '--event', 'pull_request', '--action', ''], 'plan: --action needs a value'],
        [['--base', base, '--event', 'pull_request', '--action'], 'plan: --action needs a value'],
        [['--base', base, '--event', 'pull_request', '--action', 'synchronize', '--before', ''], 'plan: --before needs a value'],
      ];
      for (const [args, message] of cases) {
        const result = runPipeline(root, ['plan', ...args]);
        expect(result.status).toBe(2);
        expect(result.stderr).toContain(message);
      }
    });
  });

  describe('plan --cancelled-create', () => {
    // covers unit: a-superseded-pull-request-run-is-cancelled#4
    it('creates on a push to a pull request that was not prose before only with the flag, which needs --action synchronize', () => {
      const { root, base } = proseProject();
      write(root, 'src/a.js', 'a\n');
      const code = commit(root, 'code');
      write(root, 'src/b.js', 'b\n');
      const more = commit(root, 'more code');
      const args = ['plan', '--base', base, '--head', more, '--event', 'pull_request', '--action', 'synchronize', '--before', code];
      const flagged = runPipeline(root, [...args, '--cancelled-create']);
      expect(flagged.status).toBe(0);
      expect(flagged.stdout).toMatch(/^create=run$/m);
      const plain = runPipeline(root, args);
      expect(plain.status).toBe(0);
      expect(plain.stdout).toMatch(/^create=skipped$/m);
      for (const action of ['opened', 'reopened']) {
        const refused = runPipeline(root, ['plan', '--base', base, '--head', more, '--event', 'pull_request', '--action', action, '--cancelled-create']);
        expect([action, refused.status]).toEqual([action, 2]);
        expect(refused.stderr).toContain('plan: --cancelled-create is for --action synchronize');
      }
      const bare = runPipeline(root, ['plan', '--base', base, '--cancelled-create']);
      expect(bare.status).toBe(2);
    });
  });

  describe('plan --closed --base --head', () => {
    const CLOSED = ['plan', '--closed'];

    it('says prose=yes after the stages for a prose pull request, with the note', () => {
      const { root, base } = proseProject();
      write(root, 'docs/a.md', 'a\n');
      const head = commit(root, 'docs');
      const result = runPipeline(root, [...CLOSED, '--base', base, '--head', head]);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`${[...STAGES.map((stage) => `${stage}=skipped`), 'prose=yes', 'branch=filled'].join('\n')}\n`);
      expect(result.stderr.trim()).toBe(NOTE);
    });

    it('says prose=no for a code pull request and for a head that does not resolve', () => {
      const { root, base } = proseProject();
      write(root, 'src/a.js', 'a\n');
      const head = commit(root, 'code');
      for (const revision of [head, 'not-a-revision']) {
        const result = runPipeline(root, [...CLOSED, '--base', base, '--head', revision]);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('prose=no\nbranch=filled');
        expect(result.stderr).toBe('');
      }
    });

    it('prints what it always printed, with no prose line, without them', () => {
      const { root } = proseProject();
      const result = runPipeline(root, CLOSED);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`${[...STAGES.map((stage) => `${stage}=skipped`), 'branch=filled'].join('\n')}\n`);
    });

    it('refuses one of them alone, or anything else, with status 2', () => {
      const { root, base } = proseProject();
      for (const args of [['--base', base], ['--head', base], ['--head', base, '--base', base], ['--base', base, '--head', base, '--event', 'push']]) {
        const result = runPipeline(root, [...CLOSED, ...args]);
        expect(result.status).toBe(2);
        expect(result.stderr).toContain('plan: --closed takes --base and --head together, and nothing else');
      }
    });
  });
});

describe('run end-to-end --file', () => {
  const ID = 'one-end-to-end-spec-runs-on-a-deployed-environment';

  /** A project whose end-to-end stage records the selection it sees. */
  function project({ slot = false } = {}) {
    const root = repository();
    write(root, 'pipeline/end-to-end.sh',
      'printf "%s|%s|%s" "${TROPIS_TEST_FILE-unset}" "${TROPIS_TEST_TITLES-unset}" "${TROPIS_ENVIRONMENT-none}" > "$PWD/seen.txt"\n');
    write(root, 'pipeline/unit.sh', 'touch "$PWD/unit-ran.marker"\n');
    write(root, 'e2e/one.spec.js', '// a test\n');
    if (slot) fillBranchSlot(root);
    commit(root, 'base');
    return root;
  }
  const seen = (root) => readFileSync(join(root, 'seen.txt'), 'utf8');

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#3
  it('gives the stage the file, and the titles when given', () => {
    const root = project();
    expect(runPipeline(root, ['run', 'end-to-end', '--file', 'e2e/one.spec.js']).status).toBe(0);
    expect(seen(root)).toBe('e2e/one.spec.js|unset|none');
    const titled = runPipeline(root, ['run', 'end-to-end', '--titles', 'logs in', '--file', 'e2e/one.spec.js']);
    expect(titled.status).toBe(0);
    expect(seen(root)).toBe('e2e/one.spec.js|logs in|none');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#3
  it('removes a selection inherited from the caller when no option is given', () => {
    const root = project();
    const result = runPipeline(root, ['run', 'end-to-end'], {
      env: { TROPIS_TEST_FILE: 'other.js', TROPIS_TEST_TITLES: 'other' },
    });
    expect(result.status).toBe(0);
    expect(seen(root)).toBe('unset|unset|none');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#3
  it('works with --branch on a filled slot', () => {
    const root = project({ slot: true });
    const result = runPipeline(root, ['run', 'end-to-end', '--branch', 'feature/x', '--file', 'e2e/one.spec.js']);
    expect(result.status).toBe(0);
    expect(seen(root)).toBe('e2e/one.spec.js|unset|feature-x');
  });

  // covers unit: a-changed-test-is-replayed#1
  it('gives the unit stage the file, and removes an inherited selection without it', () => {
    const root = project();
    write(root, 'pipeline/unit.sh',
      'printf "%s|%s" "${TROPIS_TEST_FILE-unset}" "${TROPIS_TEST_TITLES-unset}" > "$PWD/seen.txt"\n');
    commit(root, 'unit records');
    expect(runPipeline(root, ['run', 'unit', '--file', 'e2e/one.spec.js']).status).toBe(0);
    expect(seen(root)).toBe('e2e/one.spec.js|unset');
    const inherited = runPipeline(root, ['run', 'unit'], { env: { TROPIS_TEST_FILE: 'other.js' } });
    expect(inherited.status).toBe(0);
    expect(seen(root)).toBe('unset|unset');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#3
  it.each([
    [['sanity', '--file', 'e2e/one.spec.js'], 'run: --file is for unit and end-to-end only'],
    [['unit', '--titles', 'x'], 'run: --titles is for end-to-end only'],
    [['end-to-end', '--titles', 'x'], 'run: --titles needs --file'],
    [['end-to-end', '--file', ''], 'run: --file needs a path'],
    [['end-to-end', '--file'], 'run: --file needs a path'],
    [['end-to-end', '--file', 'e2e/one.spec.js', '--titles', ''], 'run: --titles needs a pattern'],
    [['end-to-end', '--file', '/etc/passwd'], 'run: --file /etc/passwd is not a path inside the project'],
    [['end-to-end', '--file', '../x.js'], 'run: --file ../x.js is not a path inside the project'],
    [['end-to-end', '--file', 'e2e/missing.js'], 'run: --file e2e/missing.js is not a file'],
    [['end-to-end', '--file', 'e2e'], 'run: --file e2e is not a file'],
    [['end-to-end', '--file', 'e2e/one.spec.js', '--file', 'e2e/one.spec.js'], 'run: unknown argument --file'],
  ])('refuses %j with exit 2 and runs nothing', (args, message) => {
    const root = project();
    const result = runPipeline(root, ['run', ...args]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(message);
    expect(existsSync(join(root, 'seen.txt'))).toBe(false);
    expect(existsSync(join(root, 'unit-ran.marker'))).toBe(false);
  });
});

describe('branch ready', () => {
  const NEW_LINE = (head) => `branch: feature-x had no environment; created it and deployed ${head}\n`;

  /**
   * A filled slot whose create.sh and deploy.sh log their name, a deployed.sh printing
   * $STUB_DEPLOYED, and a stub gh answering the pull request list with $STUB_PULLS and
   * the label on pull request 5. The base commit is the first, the head adds a code file.
   */
  function project({ deployed = true, prose = false } = {}) {
    const root = repository();
    fillBranchSlot(root);
    write(root, 'pipeline/branch/create.sh', 'echo create >> "$PWD/log.txt"\n');
    write(root, 'pipeline/branch/deploy.sh', 'echo deploy >> "$PWD/log.txt"\n');
    if (deployed) write(root, 'pipeline/branch/deployed.sh', 'printf "%s" "$STUB_DEPLOYED"\n');
    write(root, 'pipeline/prose.txt', 'docs/\n');
    const base = commit(root, 'base');
    if (prose) write(root, 'docs/note.md', 'text\n');
    else write(root, 'src/code.js', 'x\n');
    const head = commit(root, 'change');
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "$STUB_LOG"
if [ "$*" = "api -X GET repos/acme/app/pulls -f state=open -f head=acme:feature/x" ]; then
  if [ -n "$STUB_ERR" ]; then echo "$STUB_ERR" >&2; fi
  printf '%s' "$STUB_PULLS"
  exit "\${STUB_EXIT:-0}"
fi
if [ "$*" = "api -X POST repos/acme/app/issues/5/labels -f labels[]=tropis-environment" ]; then
  echo label >> "$STUB_SLOT_LOG"
  if [ "\${STUB_LABEL_EXIT:-0}" != 0 ]; then echo "$STUB_LABEL_ERR" >&2; fi
  printf '[]'
  exit "\${STUB_LABEL_EXIT:-0}"
fi
echo "stub gh: unexpected call: $*" >&2
exit 99
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const calls = join(bin, 'calls.log');
    writeFileSync(calls, '');
    return { root, bin, calls, base, head, log: join(root, 'log.txt') };
  }

  function ready(p, { deployed = '', pulls, exit = '0', repository: repo = 'acme/app', args = [], label = '', env: extra = {} } = {}) {
    const env = {
      ...extra,
      PATH: `${p.bin}:${process.env.PATH}`,
      GH_TOKEN: 'stub',
      STUB_LOG: p.calls,
      STUB_DEPLOYED: deployed,
      STUB_PULLS: pulls ?? JSON.stringify([{ number: 5, base: { sha: p.base }, head: { sha: p.head } }]),
      STUB_EXIT: exit,
      STUB_ERR: exit === '0' ? '' : 'HTTP 502',
      STUB_SLOT_LOG: p.log,
      STUB_LABEL_EXIT: label === '' ? '0' : '1',
      STUB_LABEL_ERR: label,
    };
    if (repo) env.GITHUB_REPOSITORY = repo;
    else env.GITHUB_REPOSITORY = '';
    return runPipeline(p.root, ['branch', 'ready', 'feature/x', ...args], { env });
  }
  const logged = (p) => (existsSync(p.log) ? readFileSync(p.log, 'utf8') : '');

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2, one-test-run-can-replace-a-projects-own#2
  it('labels the pull request, creates and deploys when the environment does not exist', () => {
    const p = project();
    const result = ready(p);
    expect(result.status).toBe(0);
    expect(logged(p)).toBe('label\ncreate\ndeploy\n');
    expect(result.stdout).toContain('branch: labelled pull request #5 tropis-environment\n');
    expect(result.stdout).toContain(NEW_LINE(p.head).trimEnd());
  });

  // covers unit: one-test-run-can-replace-a-projects-own#2, one-test-run-can-replace-a-projects-own#4
  it('creates nothing and exits 1 naming the permission when the label cannot be added', () => {
    const p = project();
    const result = ready(p, { label: 'HTTP 403: Resource not accessible by integration' });
    expect(result.status).toBe(1);
    expect(logged(p)).toBe('label\n');
    expect(result.stderr).toContain('branch: could not label pull request #5 tropis-environment, so its environment is not created:');
    expect(result.stderr).toContain('HTTP 403');
    expect(result.stderr).toContain('Grant pull-requests: write to the job in .github/workflows/one-test.yml, as .tropis/templates/one-test-caller.yml does.');
  });

  // covers unit: one-test-run-can-replace-a-projects-own#6
  it.each([
    [['--file', ''], '--file needs a path'],
    [['--file'], '--file needs a path'],
    [['--file', '/etc/passwd'], '--file /etc/passwd is not a path inside the project'],
    [['--file', '../x.js'], '--file ../x.js is not a path inside the project'],
    [['--file', 'e2e/missing.js'], '--file e2e/missing.js is not a file'],
    [['--file', 'src'], '--file src is not a file'],
  ])('refuses %j as run end-to-end does, before asking GitHub or running a script', (args, message) => {
    const p = project();
    const result = ready(p, { args });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(`branch: ${message}\n`);
    const run = runPipeline(p.root, ['run', 'end-to-end', ...args]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain(`run: ${message}\n`);
    expect(readFileSync(p.calls, 'utf8')).toBe('');
    expect(logged(p)).toBe('');
  });

  // covers unit: one-test-run-can-replace-a-projects-own#6
  it('goes on with a file that exists, beside the summary in either order, and takes each option once', () => {
    const p = project();
    const summary = join(p.root, 'summary.md');
    for (const args of [['--file', 'src/code.js', '--summary', summary], ['--summary', summary, '--file', 'src/code.js']]) {
      expect(ready(p, { deployed: p.head, args }).status).toBe(0);
    }
    expect(readFileSync(summary, 'utf8').split('\n').filter((line) => line !== '')).toHaveLength(2);
    const twice = ready(p, { args: ['--file', 'src/code.js', '--file', 'src/code.js'] });
    expect(twice.status).toBe(2);
    expect(twice.stderr).toContain('branch: unknown argument --file');
  });

  describe('with pipeline/end-to-end-list.sh', () => {
    const ITEM_ARGS = ['--file', 'src/code.js', '--titles', 'logs \\w *in*'];

    /** The project with a list script holding `body`, committed, and a summary file. */
    function listing(body) {
      const p = project();
      if (body !== null) write(p.root, 'pipeline/end-to-end-list.sh', body);
      const summary = join(p.bin, 'summary.md');
      const run = (args, options) => {
        writeFileSync(summary, '');
        const result = ready(p, { args: [...args, '--summary', summary], ...options });
        return { result, summary: readFileSync(summary, 'utf8') };
      };
      return { ...p, run };
    }

    // covers unit: one-test-run-refuses-titles-that-match-nothing#1
    it('gives the script the selection, and no environment, even one inherited', () => {
      const p = listing('for name in TEST_FILE TEST_TITLES ENVIRONMENT BRANCH; do key="TROPIS_$name"; echo "$name=${!key-unset}"; done\n');
      const inherited = { env: { TROPIS_ENVIRONMENT: 'other', TROPIS_BRANCH: 'other', TROPIS_TEST_TITLES: 'other' } };
      expect(p.run(ITEM_ARGS, inherited).result.stdout).toContain(
        '  TEST_FILE=src/code.js\n  TEST_TITLES=logs \\w *in*\n  ENVIRONMENT=unset\n  BRANCH=unset\n',
      );
      expect(p.run(['--file', 'src/code.js'], inherited).result.stdout).toContain('  TEST_TITLES=unset\n');
    });

    // covers unit: one-test-run-refuses-titles-that-match-nothing#2
    it.each([
      ['prints nothing', 'true\n', 'found no test in src/code.js with titles matching "logs \\w *in*"; nothing', ''],
      ['prints blank lines', 'printf "\\n  \\n"\n', 'found no test in src/code.js with titles matching "logs \\w *in*"; nothing', ''],
      ['prints nothing and fails', 'echo "No tests found." >&2; exit 3\n',
        'found no test in src/code.js with titles matching "logs \\w *in*" and exited 3; nothing', 'No tests found.\n'],
      ['prints something and fails', 'echo "Cannot load the config"; exit 3\n',
        'exited 3 for src/code.js with titles matching "logs \\w *in*"; nothing', 'Cannot load the config\n'],
    ])('stops before the environment is touched when the script %s', (_label, body, message, said) => {
      const p = listing(body);
      const { result } = p.run(ITEM_ARGS);
      expect(result.status).toBe(1);
      expect(result.stderr).toBe(`${said}branch: pipeline/end-to-end-list.sh ${message} is created or deployed\n`);
      expect(logged(p)).toBe('');
    });

    // covers unit: one-test-run-refuses-titles-that-match-nothing#2
    it('stops for a file that holds no test, and never asks what the environment runs', () => {
      const p = listing('true\n');
      write(p.root, 'pipeline/branch/deployed.sh', 'echo deployed >> "$PWD/log.txt"\n');
      const { result } = p.run(['--file', 'src/code.js']);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('found no test in src/code.js; nothing is created or deployed\n');
      expect(logged(p)).toBe('');
    });

    // covers unit: one-test-run-refuses-titles-that-match-nothing#3
    it('lists the tests on the summary as written, before the line that says what was deployed', () => {
      const p = listing('printf "  a › logs *in*\\n\\nb › logs *in* twice\\n"\n');
      const { result, summary } = p.run(ITEM_ARGS);
      expect(result.status).toBe(0);
      expect(logged(p)).toBe('label\ncreate\ndeploy\n');
      expect(summary).toBe(
        '\n    branch: 2 tests selected in src/code.js with titles matching "logs \\w *in*":\n'
        + '      a › logs *in*\n      b › logs *in* twice\n\n'
        + NEW_LINE(p.head),
      );
      write(p.root, 'pipeline/branch/deploy.sh', 'exit 4\n');
      const failed = p.run(ITEM_ARGS);
      expect(failed.result.status).toBe(4);
      expect(failed.summary).toContain('a › logs *in*');
    });

    // covers unit: one-test-run-refuses-titles-that-match-nothing#4
    it('says that the titles were not checked where there is no script, and nothing more', () => {
      const p = listing(null);
      const line = 'branch: the titles were not checked before the deploy: there is no pipeline/end-to-end-list.sh\n';
      const plain = p.run(['--file', 'src/code.js']);
      const titled = p.run(ITEM_ARGS);
      expect(titled.result.status).toBe(0);
      expect(titled.result.stdout).toBe(plain.result.stdout.replace(/^(branch: labelled)/m, `${line}$1`));
      expect(titled.summary).toBe(`${line}\n${plain.summary}`);
      expect(plain.summary).toBe(NEW_LINE(p.head));
      expect(logged(p)).toBe('label\ncreate\ndeploy\n'.repeat(2));
    });

    it.each([
      [['--titles', 'x'], '--titles needs --file'],
      [['--file', 'src/code.js', '--titles', ''], '--titles needs a pattern'],
    ])('refuses %j as run end-to-end does, running nothing', (args, message) => {
      const p = listing('echo listed >> "$PWD/log.txt"\n');
      const { result } = p.run(args);
      expect(result.status).toBe(2);
      expect(result.stderr).toBe(`branch: ${message}\n`);
      expect(runPipeline(p.root, ['run', 'end-to-end', ...args]).stderr).toBe(`run: ${message}\n`);
      expect(logged(p)).toBe('');
      expect(readFileSync(p.calls, 'utf8')).toBe('');
    });
  });

  describe('on an environment that runs an earlier commit', () => {
    /** The project deployed at its head, then `change` made in one more commit. */
    function after(change, { list = 'e2e/\n' } = {}) {
      const p = project();
      if (list !== null) write(p.root, 'pipeline/end-to-end-tests.txt', list);
      write(p.root, 'e2e/one.spec.js', '// a test\n');
      write(p.root, 'e2e/old.spec.js', '// an old test\n');
      const deployed = commit(p.root, 'deployed');
      change(p.root);
      const head = commit(p.root, 'after');
      const summary = join(mkdtempSync(join(tmpdir(), 'tropis-summary-')), 'summary.md');
      temps.push(dirname(summary));
      const result = ready({ ...p, head }, { deployed, args: ['--summary', summary] });
      return { ...p, result, deployed, head, summary: readFileSync(summary, 'utf8') };
    }

    // covers unit: one-test-run-deploys-only-for-a-change-to-the-app#1, one-test-run-deploys-only-for-a-change-to-the-app#2
    it.each([
      ['a test changed', (root) => write(root, 'e2e/one.spec.js', '// fixed\n')],
      ['a test with a name outside ASCII added', (root) => write(root, 'e2e/été.spec.js', '// new\n')],
      ['a test deleted', (root) => rmSync(join(root, 'e2e/old.spec.js'))],
      ['a test, prose and a framework file changed', (root) => {
        write(root, 'e2e/one.spec.js', '// fixed\n');
        write(root, 'docs/note.md', 'text\n');
        write(root, 'AGENTS.md', 'text\n');
      }],
      ['prose alone changed', (root) => write(root, 'docs/note.md', 'text\n')],
    ])('deploys nothing with %s, and says what it runs, the head and why', (_label, change) => {
      const p = after(change);
      expect(p.result.status).toBe(0);
      expect(logged(p)).toBe('');
      const line = `branch: feature-x runs ${p.deployed}; only end-to-end tests, prose or framework files differ in ${p.head}; nothing deployed\n`;
      expect(p.result.stdout).toContain(line);
      expect(p.summary).toBe(line);
    });

    // covers unit: one-test-run-deploys-only-for-a-change-to-the-app#1
    it('deploys nothing when the two commits hold the same files', () => {
      const p = after(() => {});
      expect(p.head).not.toBe(p.deployed);
      expect(logged(p)).toBe('');
      expect(p.summary).toBe(`branch: feature-x runs ${p.deployed}; ${p.head} has the same files; nothing deployed\n`);
    });

    // covers unit: one-test-run-deploys-only-for-a-change-to-the-app#3
    it.each([
      ['a product file changed beside a test', (root) => {
        write(root, 'e2e/one.spec.js', '// fixed\n');
        write(root, 'src/code.js', 'y\n');
      }],
      ['a product file deleted', (root) => rmSync(join(root, 'src/code.js'))],
      ['a product file renamed among the tests', (root) => git(root, 'mv', 'src/code.js', 'e2e/code.js')],
      ['a test renamed into the product', (root) => git(root, 'mv', 'e2e/one.spec.js', 'src/one.spec.js')],
    ])('deploys with %s', (_label, change) => {
      const p = after(change);
      expect(p.result.status).toBe(0);
      expect(logged(p)).toBe('deploy\n');
      expect(p.summary).toBe(`branch: feature-x ran ${p.deployed}; deployed ${p.head}\n`);
    });

    // covers unit: one-test-run-deploys-only-for-a-change-to-the-app#5
    it('deploys for a changed test when the project has no list of end-to-end tests, or its list leaves the test out', () => {
      const fix = (root) => write(root, 'e2e/one.spec.js', '// fixed\n');
      expect(logged(after(fix, { list: null }))).toBe('deploy\n');
      expect(logged(after(fix, { list: 'browser/\n' }))).toBe('deploy\n');
    });
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2, one-test-run-deploys-only-for-a-change-to-the-app#4
  it('deploys only when the environment runs a commit the checkout does not hold', () => {
    const p = project();
    const old = 'a'.repeat(40);
    const result = ready(p, { deployed: old });
    expect(result.status).toBe(0);
    expect(logged(p)).toBe('deploy\n');
    expect(result.stdout).toContain(`branch: feature-x ran ${old}; deployed ${p.head}\n`);
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('runs nothing when the environment already runs the checked-out commit', () => {
    const p = project();
    const result = ready(p, { deployed: p.head });
    expect(result.status).toBe(0);
    expect(logged(p)).toBe('');
    expect(result.stdout).toContain(`branch: feature-x already runs ${p.head}; nothing deployed\n`);
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('appends the line to the summary file', () => {
    const p = project();
    const summary = join(p.root, 'summary.md');
    writeFileSync(summary, 'earlier\n');
    ready(p, { deployed: p.head, args: ['--summary', summary] });
    expect(readFileSync(summary, 'utf8')).toBe(`earlier\nbranch: feature-x already runs ${p.head}; nothing deployed\n`);
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('refuses what deployed.sh prints that is not a full commit, and its failure', () => {
    const p = project();
    const odd = ready(p, { deployed: 'abc' });
    expect(odd.status).toBe(1);
    expect(odd.stderr).toContain('branch: deployed.sh printed abc, not a full commit or nothing');
    write(p.root, 'pipeline/branch/deployed.sh', 'exit 3\n');
    const failed = ready(p);
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('branch: deployed.sh failed');
    expect(logged(p)).toBe('');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('refuses a branch with no open pull request, and one GitHub cannot answer for', () => {
    const p = project();
    const none = ready(p, { pulls: '[]' });
    expect(none.status).toBe(1);
    expect(none.stderr).toContain('branch: feature/x has no open pull request, so it has no environment to test in.');
    const down = ready(p, { exit: '1', pulls: '' });
    expect(down.status).toBe(1);
    expect(down.stderr).toContain('branch: could not tell whether feature/x has an open pull request:');
    const odd = ready(p, { pulls: '{}' });
    expect(odd.status).toBe(1);
    expect(odd.stderr).toContain('could not tell whether feature/x has an open pull request');
    expect(logged(p)).toBe('');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('refuses a pull request of prose alone', () => {
    const p = project({ prose: true });
    const result = ready(p);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch: pull request #5 is prose alone, so it gets no environment and its close would remove none');
    expect(logged(p)).toBe('');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('refuses without deployed.sh, an empty slot or GITHUB_REPOSITORY, asking GitHub nothing', () => {
    const p = project({ deployed: false });
    const missing = ready(p);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('branch: ready needs pipeline/branch/deployed.sh');
    const q = project();
    const noRepo = ready(q, { repository: '' });
    expect(noRepo.status).toBe(1);
    expect(noRepo.stderr).toContain('branch: ready needs GITHUB_REPOSITORY');
    const empty = repository();
    commit(empty, 'base');
    const none = runPipeline(empty, ['branch', 'ready', 'feature/x'], { env: { PATH: `${p.bin}:${process.env.PATH}`, STUB_LOG: p.calls } });
    expect(none.status).toBe(1);
    expect(none.stderr).toContain('branch: ready needs pipeline/branch/');
    expect(readFileSync(p.calls, 'utf8')).toBe('');
    expect(readFileSync(q.calls, 'utf8')).toBe('');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('stops with the status of a failing create.sh, deploys nothing and prints no line', () => {
    const p = project();
    write(p.root, 'pipeline/branch/create.sh', 'exit 4\n');
    const result = ready(p);
    expect(result.status).toBe(4);
    expect(result.stdout).not.toContain('branch: feature-x');
    expect(logged(p)).toBe('label\n');
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#2
  it('refuses other arguments, and --if-open', () => {
    const p = project();
    const other = ready(p, { args: ['--other'] });
    expect(other.status).toBe(2);
    expect(other.stderr).toContain('branch: unknown argument --other');
    const open = ready(p, { args: ['--if-open', '7'] });
    expect(open.status).toBe(2);
    expect(open.stderr).toContain('branch: --if-open is for create only');
    expect(logged(p)).toBe('');
  });
});

describe('branch create --if-open', () => {
  /** A filled slot whose create.sh leaves a marker, and a stub gh answering for pull request 7. */
  function project() {
    const root = repository();
    fillBranchSlot(root);
    write(root, 'pipeline/branch/create.sh', 'touch "$PWD/created.marker"\n');
    commit(root, 'base');
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "$STUB_LOG"
if [ "$*" = "api repos/acme/app/pulls/7" ]; then
  if [ -n "$STUB_ERR" ]; then echo "$STUB_ERR" >&2; fi
  printf '%s' "$STUB_PULL"
  exit "\${STUB_EXIT:-0}"
fi
if [ "$*" = "api -X POST repos/acme/app/issues/7/labels -f labels[]=tropis-environment" ]; then
  if [ -n "$STUB_LABEL_ERR" ]; then echo "$STUB_LABEL_ERR" >&2; fi
  printf '[]'
  exit "\${STUB_LABEL_EXIT:-0}"
fi
echo "stub gh: unexpected call: $*" >&2
exit 99
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const log = join(bin, 'calls.log');
    writeFileSync(log, '');
    return { root, bin, log, marker: join(root, 'created.marker') };
  }

  function create(p, args, { state = 'open', exit = '0', err = '', repository: repo = 'acme/app', pull, labelExit = '0', labelErr = '' } = {}) {
    const env = {
      PATH: `${p.bin}:${process.env.PATH}`,
      GH_TOKEN: 'stub',
      STUB_LOG: p.log,
      STUB_PULL: pull ?? JSON.stringify({ state }),
      STUB_EXIT: exit,
      STUB_ERR: err,
      STUB_LABEL_EXIT: labelExit,
      STUB_LABEL_ERR: labelErr,
    };
    env.GITHUB_REPOSITORY = repo;
    return runPipeline(p.root, ['branch', ...args], { env });
  }

  it('runs create.sh when the pull request is open', () => {
    const p = project();
    const result = create(p, ['create', 'feature/x', '--if-open', '7']);
    expect(result.status).toBe(0);
    expect(existsSync(p.marker)).toBe(true);
    expect(readFileSync(p.log, 'utf8')).toBe(
      'api repos/acme/app/pulls/7\n'
        + 'api -X POST repos/acme/app/issues/7/labels -f labels[]=tropis-environment\n',
    );
    expect(result.stdout).toContain('labelled pull request #7 tropis-environment');
  });

  it('creates nothing and exits 1 naming the permission when the label cannot be added', () => {
    const p = project();
    const result = create(p, ['create', 'feature/x', '--if-open', '7'], { labelExit: '1', labelErr: 'HTTP 403' });
    expect(result.status).toBe(1);
    expect(existsSync(p.marker)).toBe(false);
    expect(result.stderr).toContain('could not label pull request #7');
    expect(result.stderr).toContain('HTTP 403');
    expect(result.stderr).toContain('pull-requests: write');
  });

  it('makes no label call for a closed pull request', () => {
    const p = project();
    create(p, ['create', 'feature/x', '--if-open', '7'], { state: 'closed' });
    expect(readFileSync(p.log, 'utf8')).toBe('api repos/acme/app/pulls/7\n');
  });

  it('makes no gh call at all without --if-open, and runs create.sh', () => {
    const p = project();
    const result = create(p, ['create', 'feature/x']);
    expect(result.status).toBe(0);
    expect(existsSync(p.marker)).toBe(true);
    expect(readFileSync(p.log, 'utf8')).toBe('');
  });

  it('creates nothing and exits 0 when the pull request is closed, saying so', () => {
    const p = project();
    const result = create(p, ['create', 'feature/x', '--if-open', '7'], { state: 'closed' });
    expect(result.status).toBe(0);
    expect(existsSync(p.marker)).toBe(false);
    expect(result.stdout).toBe('branch: pull request #7 is closed, so its environment is not created\n');
  });

  it('exits 1 saying why when GitHub cannot be asked, or the answer has no state', () => {
    const p = project();
    const failed = create(p, ['create', 'feature/x', '--if-open', '7'], { exit: '1', err: 'HTTP 502' });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('branch: could not tell whether pull request #7 is open:');
    expect(failed.stderr).toContain('HTTP 502');
    const stateless = create(p, ['create', 'feature/x', '--if-open', '7'], { pull: '{}' });
    expect(stateless.status).toBe(1);
    expect(stateless.stderr).toContain('could not tell whether pull request #7 is open');
    expect(existsSync(p.marker)).toBe(false);
  });

  it('exits 1 without asking GitHub when GITHUB_REPOSITORY is unset', () => {
    const p = project();
    const result = create(p, ['create', 'feature/x', '--if-open', '7'], { repository: '' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch: --if-open needs GITHUB_REPOSITORY');
    expect(existsSync(p.marker)).toBe(false);
    expect(readFileSync(p.log, 'utf8')).toBe('');
  });

  it('refuses --if-open with another action, with no number, or with a bad one, status 2', () => {
    const p = project();
    const cases = [
      [['deploy', 'feature/x', '--if-open', '7'], 'branch: --if-open is for create only'],
      [['create', 'feature/x', '--if-open'], 'branch: --if-open needs a pull request number'],
      [['create', 'feature/x', '--if-open', 'abc'], 'branch: --if-open needs a pull request number'],
      [['create', 'feature/x', '--if-open', '7', 'extra'], 'branch: unknown argument extra'],
      [['create', 'feature/x', '--other'], 'branch: unknown argument --other'],
    ];
    for (const [args, message] of cases) {
      const result = create(p, args);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(message);
    }
    expect(existsSync(p.marker)).toBe(false);
  });

  it('does not ask GitHub without --if-open', () => {
    const p = project();
    const result = create(p, ['create', 'feature/x']);
    expect(result.status).toBe(0);
    expect(existsSync(p.marker)).toBe(true);
    expect(readFileSync(p.log, 'utf8')).toBe('');
  });

  it('still prints one line and exits 0 for an empty slot', () => {
    const root = repository();
    commit(root, 'base');
    const result = runPipeline(root, ['branch', 'create', 'feature/x', '--if-open', '7']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch: empty — no pipeline/branch/\n');
  });
});

describe('sweepDecisions', () => {
  const NOW = new Date('2026-12-03T12:00:00Z');
  const minutesAgo = (m) => new Date(NOW.getTime() - m * 60000).toISOString();
  const pull = (number, ref, closedMinutesAgo) => ({
    number,
    head: { ref },
    ...(closedMinutesAgo === undefined ? {} : { closed_at: minutesAgo(closedMinutesAgo) }),
  });
  const decide = (over) => sweepDecisions({
    listed: [], permanent: ['production', 'staging', 'development'], open: [], closed: [], now: NOW, ...over,
  });

  it('keeps a permanent name, whatever pull request names it', () => {
    const [entry] = decide({ listed: ['staging'], closed: [pull(3, 'staging', 600)] });
    expect(entry).toEqual({ name: 'staging', action: 'keep', reason: 'permanent' });
  });

  it('keeps an environment an open pull request names, giving the lowest number', () => {
    const [entry] = decide({
      listed: ['feature-x'],
      open: [pull(9, 'Feature/X'), pull(4, 'feature-x')],
      closed: [pull(2, 'feature/x', 600)],
    });
    expect(entry.action).toBe('keep');
    expect(entry.reason).toBe('pull request #4 is open');
  });

  it('keeps an environment no closed pull request names', () => {
    const [entry] = decide({ listed: ['manual-env'], closed: [pull(2, 'feature/x', 600)] });
    expect(entry.action).toBe('keep');
    expect(entry.reason).toBe('no closed pull request names it');
  });

  it('keeps an environment whose pull request closed within the grace, naming the figure', () => {
    const [entry] = decide({ listed: ['feature-x'], closed: [pull(5, 'feature/x', 59)] });
    expect(entry.action).toBe('keep');
    expect(entry.reason).toBe('pull request #5 closed less than 60 minutes ago; its own run removes it');
    const [shorter] = decide({ listed: ['feature-x'], closed: [pull(5, 'feature/x', 10)], graceMinutes: 15 });
    expect(shorter.reason).toBe('pull request #5 closed less than 15 minutes ago; its own run removes it');
  });

  it('removes an environment whose pull request closed before the grace, with its number and branch', () => {
    const [entry] = decide({ listed: ['feature-x'], closed: [pull(5, 'feature/x', 61)] });
    expect(entry).toEqual({
      name: 'feature-x', action: 'remove', reason: 'pull request #5 is closed', number: 5, branch: 'feature/x',
    });
  });

  it('decides by the most recently closed of two pull requests naming one environment', () => {
    const older = pull(5, 'feature/x', 600);
    const newer = pull(8, 'Feature-X', 20);
    const [kept] = decide({ listed: ['feature-x'], closed: [older, newer] });
    expect(kept.reason).toBe('pull request #8 closed less than 60 minutes ago; its own run removes it');
    const [removed] = decide({ listed: ['feature-x'], closed: [pull(8, 'Feature-X', 300), pull(5, 'feature/x', 600)] });
    expect(removed).toMatchObject({ action: 'remove', number: 8, branch: 'Feature-X' });
  });

  it('takes a head ref of only symbols as naming nothing', () => {
    const [entry] = decide({ listed: ['b-1'], open: [pull(1, '---')], closed: [pull(2, '///', 600)] });
    expect(entry.reason).toBe('no closed pull request names it');
  });

  it('answers in the order of listed', () => {
    const result = decide({
      listed: ['zeta', 'staging', 'alpha'],
      closed: [pull(1, 'alpha', 600)],
    });
    expect(result.map((entry) => entry.name)).toEqual(['zeta', 'staging', 'alpha']);
    expect(result.map((entry) => entry.action)).toEqual(['keep', 'keep', 'remove']);
  });
});

describe('branch sweep', () => {
  const OPEN = 'repos/acme/app/pulls?state=open&per_page=100&page=';
  const CLOSED = 'repos/acme/app/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=';
  const longAgo = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();

  /**
   * A filled slot whose remove.sh records what it removed, a list.sh printing `listed`,
   * and a stub gh answering each page from a file in its own folder.
   */
  function project({ listed = 'Feature-x\n\n# a comment\nfeature-y\nstaging\nmanual-env\nfeature-x\n', removeBody } = {}) {
    const root = repository();
    fillBranchSlot(root);
    write(root, 'pipeline/branch/remove.sh', removeBody
      ?? 'echo "$TROPIS_ENVIRONMENT $TROPIS_BRANCH" >> "$PWD/removed.log"\n');
    if (listed !== null) write(root, 'pipeline/branch/list.sh', `printf '%s' '${listed}'\n`);
    commit(root, 'base');
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "$STUB_LOG"
case "$2" in
  '${OPEN}'*) f="$STUB_DIR/open-\${2##*page=}.json" ;;
  '${CLOSED}'*) f="$STUB_DIR/closed-\${2##*page=}.json" ;;
  *) echo "stub gh: unexpected call: $*" >&2; exit 99 ;;
esac
if [ -f "$f.fail" ]; then echo "HTTP 502" >&2; exit 1; fi
if [ -f "$f" ]; then cat "$f"; else printf '[]'; fi
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const log = join(bin, 'calls.log');
    writeFileSync(log, '');
    const pages = join(bin, 'pages');
    mkdirSync(pages);
    const page = (name, pulls) => writeFileSync(join(pages, `${name}.json`), JSON.stringify(pulls));
    page('open-1', [{ number: 6, head: { ref: 'feature/y' } }]);
    page('closed-1', [
      { number: 5, head: { ref: 'feature/x' }, closed_at: longAgo },
      { number: 3, head: { ref: 'other' }, closed_at: longAgo },
    ]);
    return { root, bin, log, pages, page, removed: join(root, 'removed.log') };
  }

  function sweep(p, args = [], { repository: repo = 'acme/app' } = {}) {
    return runPipeline(p.root, ['branch', 'sweep', ...args], {
      env: {
        PATH: `${p.bin}:${process.env.PATH}`,
        GH_TOKEN: 'stub',
        STUB_LOG: p.log,
        STUB_DIR: p.pages,
        GITHUB_REPOSITORY: repo,
      },
    });
  }

  const removedLines = (p) => (existsSync(p.removed) ? readFileSync(p.removed, 'utf8') : '');
  const calls = (p) => readFileSync(p.log, 'utf8').split('\n').filter((line) => line !== '');

  it('removes only the environment of a closed pull request, and says why it keeps each other', () => {
    const p = project();
    const result = sweep(p);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(removedLines(p)).toBe('feature-x feature/x\n');
    expect(result.stdout).toBe([
      'branch sweep: feature-x removed — pull request #5 is closed',
      'branch sweep: feature-y kept — pull request #6 is open',
      'branch sweep: staging kept — permanent',
      'branch sweep: manual-env kept — no closed pull request names it',
      '',
    ].join('\n'));
  });

  it('with --dry-run says what would be removed and removes nothing', () => {
    const p = project();
    const result = sweep(p, ['--dry-run']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('branch sweep: feature-x would be removed — pull request #5 is closed\n');
    expect(result.stdout).not.toContain('feature-x removed — ');
    expect(removedLines(p)).toBe('');
  });

  it('sweeps nothing, exits 0 and never asks GitHub without list.sh', () => {
    const p = project({ listed: null });
    const result = sweep(p);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch sweep: no pipeline/branch/list.sh, so nothing is swept — fill it to remove the environments of closed pull requests\n');
    expect(calls(p)).toEqual([]);
  });

  it('removes nothing and exits 1 when list.sh fails', () => {
    const p = project();
    write(p.root, 'pipeline/branch/list.sh', 'echo some-env\nexit 3\n');
    const result = sweep(p);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch sweep: pipeline/branch/list.sh exited 3, so nothing is removed');
    expect(removedLines(p)).toBe('');
    expect(calls(p)).toEqual([]);
  });

  it('removes nothing and exits 1 when GitHub cannot list the closed pull requests', () => {
    const p = project();
    writeFileSync(join(p.pages, 'closed-1.json.fail'), '');
    const result = sweep(p);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch sweep: could not list pull requests, so nothing is removed: ');
    expect(result.stderr).toContain('HTTP 502');
    expect(removedLines(p)).toBe('');
  });

  it('removes nothing and exits 1 when an answer is not a list', () => {
    const p = project();
    p.page('open-1', { message: 'Not Found' });
    const result = sweep(p);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch sweep: could not list pull requests, so nothing is removed: ');
    expect(removedLines(p)).toBe('');
  });

  it('goes on to the next name when remove.sh fails for one, and exits 1', () => {
    const p = project({
      listed: 'feature-x\nfeature-z\n',
      removeBody: 'echo "$TROPIS_ENVIRONMENT $TROPIS_BRANCH" >> "$PWD/removed.log"\n[ "$TROPIS_ENVIRONMENT" != feature-x ]\n',
    });
    p.page('closed-1', [
      { number: 5, head: { ref: 'feature/x' }, closed_at: longAgo },
      { number: 7, head: { ref: 'feature/z' }, closed_at: longAgo },
    ]);
    const summary = join(p.bin, 'summary.md');
    const result = sweep(p, ['--summary', summary]);
    expect(result.status).toBe(1);
    expect(removedLines(p)).toBe('feature-x feature/x\n'.repeat(3) + 'feature-z feature/z\n');
    expect(result.stdout).toContain('branch sweep: feature-x not removed — remove.sh exited 1\n');
    expect(result.stdout).toContain('branch sweep: feature-z removed — pull request #7 is closed\n');
    expect(readFileSync(summary, 'utf8')).toBe('**The environment feature-x was not removed.** remove.sh exited 1 3 times, 0 seconds apart. Remove it by hand; the sweep tries again only where pipeline/branch/list.sh lists it.\n\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('says on the summary that nothing was swept without list.sh, and still exits 0', () => {
    const p = project({ listed: null });
    const summary = join(p.bin, 'summary.md');
    const result = sweep(p, ['--summary', summary]);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch sweep: no pipeline/branch/list.sh, so nothing is swept — fill it to remove the environments of closed pull requests\n');
    expect(readFileSync(summary, 'utf8')).toBe(`${NO_LIST_PARAGRAPH}\n\n`);
    expect(calls(p)).toEqual([]);
  });

  // covers unit: branch-environment-net-cannot-fail-silently#3
  it('runs pipeline/install.sh before list.sh', () => {
    const p = project();
    write(p.root, 'pipeline/install.sh', 'touch "$PWD/installed.marker"\n');
    write(p.root, 'pipeline/branch/list.sh', '[ -f "$PWD/installed.marker" ] || exit 4\nprintf \'feature-x\\n\'\n');
    const result = sweep(p);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('install: pipeline/install.sh\nbranch sweep: feature-x removed — pull request #5 is closed\n');
    expect(removedLines(p)).toBe('feature-x feature/x\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#3
  it('removes nothing, never runs list.sh and never asks GitHub when the install fails', () => {
    const p = project();
    write(p.root, 'pipeline/install.sh', 'exit 1\n');
    write(p.root, 'pipeline/branch/list.sh', 'touch "$PWD/listed.marker"\necho feature-x\n');
    const result = sweep(p);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch sweep: pipeline/install.sh failed, so nothing is removed');
    expect(existsSync(join(p.root, 'listed.marker'))).toBe(false);
    expect(calls(p)).toEqual([]);
    expect(removedLines(p)).toBe('');
  });

  it('refuses --summary without a file with status 2', () => {
    const p = project();
    const result = sweep(p, ['--dry-run', '--summary']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('branch: --summary needs a file');
  });

  it('asks the next page while a page holds 100 pull requests, and never --paginate', () => {
    const p = project();
    p.page('open-1', Array.from({ length: 100 }, (_, i) => ({ number: 100 + i, head: { ref: `open-${i}` } })));
    const result = sweep(p);
    expect(result.status).toBe(0);
    const listing = (state) => calls(p).filter((line) => line.includes(`state=${state}`)).map((line) => line.split(' --jq ')[0]);
    expect(listing('open')).toEqual([`api ${OPEN}1`, `api ${OPEN}2`]);
    expect(listing('closed')).toEqual([`api ${CLOSED}1`]);
    expect(calls(p).join('\n')).not.toContain('--paginate');
  });

  // covers unit: ask-github-reads-large-answers#2
  it('asks GitHub only for the fields the sweep reads', () => {
    const p = project();
    const result = sweep(p);
    expect(result.status).toBe(0);
    const listings = calls(p).filter((line) => line.includes('/pulls?'));
    expect(listings).toHaveLength(2);
    for (const line of listings) expect(line.endsWith(` --jq ${PULL_FIELDS}`)).toBe(true);
    expect(PULL_FIELDS).toBe('if type == "array" then map({number, closed_at, head: {ref: .head.ref}}) else . end');
  });

  // covers unit: ask-github-reads-large-answers#1, ask-github-reads-large-answers#3
  it('decides on a listing of closed pull requests larger than 1 MiB', () => {
    const p = project();
    const body = 'x'.repeat(30 * 1024);
    p.page('closed-1', [
      { number: 5, head: { ref: 'feature/x' }, closed_at: longAgo, body },
      ...Array.from({ length: 49 }, (_, i) => ({ number: 200 + i, head: { ref: `old-${i}` }, closed_at: longAgo, body })),
    ]);
    expect(statSync(join(p.pages, 'closed-1.json')).size).toBeGreaterThan(1024 * 1024);
    const result = sweep(p);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(removedLines(p)).toBe('feature-x feature/x\n');
  });

  it('asks at most 10 pages of closed pull requests', () => {
    const p = project();
    for (let n = 1; n <= 11; n += 1) {
      p.page(`closed-${n}`, Array.from({ length: 100 }, (_, i) => ({ number: n * 1000 + i, head: { ref: `c-${n}-${i}` }, closed_at: longAgo })));
    }
    const result = sweep(p);
    expect(result.status).toBe(0);
    expect(calls(p).filter((line) => line.includes('state=closed'))).toHaveLength(10);
  });

  it('says so and exits 0 when list.sh lists nothing', () => {
    const p = project({ listed: '\n# nothing\n' });
    const result = sweep(p);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch sweep: list.sh listed no environments\n');
    expect(removedLines(p)).toBe('');
  });

  it('exits 1 without GITHUB_REPOSITORY, removing nothing', () => {
    const p = project();
    const result = sweep(p, [], { repository: '' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('branch sweep: needs GITHUB_REPOSITORY');
    expect(removedLines(p)).toBe('');
  });

  it('refuses any other argument with status 2', () => {
    const p = project();
    const result = sweep(p, ['extra']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('branch: unknown argument extra');
    expect(removedLines(p)).toBe('');
  });

  it('prints the empty line and exits 0 for an empty slot', () => {
    const root = repository();
    commit(root, 'base');
    const result = runPipeline(root, ['branch', 'sweep']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch: empty — no pipeline/branch/\n');
  });

  it('names sweep among the actions when the action is unknown', () => {
    const root = repository();
    const result = runPipeline(root, ['branch', 'clean']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('branch: action must be create, deploy, remove, ready, sweep or check');
  });
});

const NO_LIST_PARAGRAPH = '**No environment was swept.** pipeline/branch/ has no list.sh, so an environment whose removal failed, or whose pull request closed in merge conflict, stays. Copy .tropis/templates/branch-list.sh to pipeline/branch/list.sh and fill it.';

describe('branch remove retries', () => {
  /** A filled slot whose remove.sh counts its attempts in attempts.log and fails the first `failures`. */
  function project(failures) {
    const root = repository();
    fillBranchSlot(root);
    write(root, 'pipeline/branch/remove.sh', `echo "$TROPIS_ENVIRONMENT" >> "$PWD/attempts.log"
n=$(wc -l < "$PWD/attempts.log")
[ "$n" -gt ${failures} ] || exit 5
`);
    commit(root, 'base');
    return root;
  }
  const attempts = (root) => readFileSync(join(root, 'attempts.log'), 'utf8').split('\n').filter((line) => line !== '').length;

  // covers unit: branch-environment-net-cannot-fail-silently#1
  it('tries three times, 30 seconds apart', () => {
    expect(REMOVE_ATTEMPTS).toBe(3);
    expect(REMOVE_RETRY_SECONDS).toBe(30);
  });

  // covers unit: branch-environment-net-cannot-fail-silently#1
  it('succeeds on the third attempt after two failures, saying each retry on stderr', () => {
    const root = project(2);
    const result = runPipeline(root, ['branch', 'remove', 'feature/x']);
    expect(result.status).toBe(0);
    expect(attempts(root)).toBe(3);
    expect(result.stderr.match(/trying again/g)).toHaveLength(2);
    expect(result.stderr).toContain('branch: remove.sh exited 5 for feature-x; trying again in 0 seconds (attempt 2 of 3)');
    expect(result.stderr).toContain('(attempt 3 of 3)');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#1
  it('exits with the status after three failures and names the environment on the summary', () => {
    const root = project(99);
    const summary = join(root, '..', `${randomBytes(4).toString('hex')}-summary.md`);
    temps.push(summary);
    const result = runPipeline(root, ['branch', 'remove', 'feature/x', '--summary', summary]);
    expect(result.status).toBe(5);
    expect(attempts(root)).toBe(3);
    expect(readFileSync(summary, 'utf8')).toBe('**The environment feature-x was not removed.** remove.sh exited 5 3 times, 0 seconds apart. Remove it by hand; the sweep tries again only where pipeline/branch/list.sh lists it.\n\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#1
  it('waits between attempts', () => {
    const root = project(2);
    const started = Date.now();
    const result = runPipeline(root, ['branch', 'remove', 'feature/x'], { env: { TROPIS_REMOVE_RETRY_SECONDS: '1' } });
    expect(Date.now() - started).toBeGreaterThanOrEqual(2000);
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('trying again in 1 seconds (attempt 2 of 3)');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#1
  it('refuses --summary for create, and without a file', () => {
    const root = project(0);
    const create = runPipeline(root, ['branch', 'create', 'feature/x', '--summary', 'x.md']);
    expect(create.status).toBe(2);
    expect(create.stderr).toContain('branch: --summary is for remove only');
    const bare = runPipeline(root, ['branch', 'remove', 'feature/x', '--summary']);
    expect(bare.status).toBe(2);
    expect(bare.stderr).toContain('branch: --summary needs a file');
    expect(existsSync(join(root, 'attempts.log'))).toBe(false);
  });
});

describe('branch-list.sh template', () => {
  const template = join(blueprint, 'templates', 'branch-list.sh');

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('states the contract and fails, printing nothing on stdout, until filled', () => {
    const text = readFileSync(template, 'utf8');
    const comments = text.split('\n').filter((line) => line.startsWith('#')).join('\n');
    expect(comments).toContain('stdout');
    expect(comments).toContain('stderr');
    expect(comments).toContain('permanent.txt');
    const ran = spawnSync('bash', [template], { encoding: 'utf8' });
    expect(ran.status).not.toBe(0);
    expect(ran.stdout).toBe('');
  });
});

describe('branch check', () => {
  const CALLER = (on) => `name: pipeline\non: ${on}\njobs:\n  pipeline:\n    uses: ./.github/workflows/tropis-pipeline.yml\n`;
  const NO_LIST = 'branch check: pipeline/branch/ has no list.sh, so the sweep removes nothing — copy .tropis/templates/branch-list.sh to pipeline/branch/list.sh and fill it\n';
  const ALL_SET = 'branch check: pipeline/branch/ has list.sh and every workflow that calls the pipeline sweeps daily and by hand\n';

  function project({ list = true, on } = {}) {
    const root = repository();
    fillBranchSlot(root);
    if (list) write(root, 'pipeline/branch/list.sh', 'echo x\n');
    if (on !== undefined) write(root, '.github/workflows/pipeline.yml', CALLER(on));
    commit(root, 'base');
    return root;
  }
  const check = (root, args = []) => runPipeline(root, ['branch', 'check', ...args]);

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('has nothing to check for an empty slot', () => {
    const root = repository();
    commit(root, 'base');
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch check: no pipeline/branch/, nothing to check\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('exits 1 for a partly filled slot', () => {
    const root = repository();
    write(root, 'pipeline/branch/create.sh', 'exit 0\n');
    commit(root, 'base');
    const result = check(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('plan: pipeline/branch/ is missing deploy.sh, remove.sh');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('names only list.sh when the callers have both triggers', () => {
    const root = project({ list: false, on: '{ push: {}, schedule: [{ cron: "0 4 * * *" }], workflow_dispatch: {} }' });
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(NO_LIST);
  });

  // covers unit: branch-environment-net-cannot-fail-silently#4
  it('names both triggers and the trigger list for a caller that lacks both', () => {
    const root = project({ on: '{ push: { branches: [main] }, pull_request: {} }' });
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch check: .github/workflows/pipeline.yml has no schedule or workflow_dispatch trigger, so the sweep does not run daily and by hand — add it as .tropis/templates/pipeline-caller.yml does, with its entry in .github/workflow-triggers.yaml\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#4
  it('names only workflow_dispatch, without the trigger list, for a caller that has schedule', () => {
    const root = project({ on: '{ push: {}, schedule: [{ cron: "0 4 * * *" }] }' });
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch check: .github/workflows/pipeline.yml has no workflow_dispatch trigger, so the sweep does not run daily and by hand — add it as .tropis/templates/pipeline-caller.yml does\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#4
  it('names only schedule for an on: list with workflow_dispatch', () => {
    const root = project({ on: '[push, workflow_dispatch]' });
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch check: .github/workflows/pipeline.yml has no schedule trigger, so the sweep does not run daily and by hand — add it as .tropis/templates/pipeline-caller.yml does, with its entry in .github/workflow-triggers.yaml\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2, branch-environment-net-cannot-fail-silently#4
  it('says nothing is missing when list.sh and both triggers are there, and ignores workflows that do not call the pipeline', () => {
    const root = project({ on: '{ push: {}, schedule: [{ cron: "0 4 * * *" }], workflow_dispatch: {} }' });
    write(root, '.github/workflows/other.yml', 'on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps: []\n');
    commit(root, 'other');
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(ALL_SET);
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('names a workflow that does not parse', () => {
    const root = project({ on: '{ push: {}, schedule: [{ cron: "0 4 * * *" }], workflow_dispatch: {} }' });
    write(root, '.github/workflows/broken.yaml', 'on: [push\n');
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('branch check: .github/workflows/broken.yaml is not valid YAML, so it was not read\n');
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2, branch-environment-net-cannot-fail-silently#4
  it('appends each finding to the --summary file', () => {
    const root = project({ list: false, on: 'push' });
    const summary = join(root, 'summary.md');
    const result = check(root, ['--summary', summary]);
    expect(result.status).toBe(0);
    expect(result.stdout.split('\n').filter((line) => line !== '')).toHaveLength(2);
    expect(readFileSync(summary, 'utf8')).toBe(result.stdout);
    expect(result.stdout).toContain(NO_LIST);
  });
});

describe('a failure in GitHub Actions', () => {
  const inActions = { GITHUB_ACTIONS: 'true' };
  const annotations = (text) => text.split('\n').filter((line) => line.startsWith('::'));

  it('escapes a title and a message into one line', () => {
    expect(errorAnnotation('a: b, c', '50%\nnext\r')).toBe('::error title=a%3A b%2C c::50%25%0Anext%0D\n');
  });

  it('titles a failure with the command and its first argument, and says when nothing was said', () => {
    expect(failureAnnotation('run', ['unit'], 3, ''))
      .toBe("::error title=pipeline run unit failed::exited 3 without a message; the job's log has the rest\n");
    expect(failureAnnotation('gate', ['--plan', '-'], 1, 'gate: held\n'))
      .toBe('::error title=pipeline gate failed::gate: held\n');
  });

  // covers unit: stage-failures-are-annotated#2
  it('annotates a failed stage with the script and its status, not with the script\'s own output', () => {
    const root = repository();
    write(root, 'pipeline/unit.sh', 'echo boom >&2\nexit 3\n');
    const result = runPipeline(root, ['run', 'unit'], { env: inActions });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain('unit: pipeline/unit.sh exited 3\n');
    expect(annotations(result.stderr)).toEqual(['::error title=pipeline run unit failed::unit: pipeline/unit.sh exited 3']);
    expect(annotations(result.stdout)).toEqual([]);
  });

  // covers unit: stage-failures-are-annotated#2
  it('annotates a failed framework check', () => {
    const root = repository();
    write(root, '.tropis/package.json', '{"scripts":{"test":"false"}}\n');
    const result = runPipeline(root, ['run', 'framework'], { env: { ...inActions, ...eventEnv(root, 'workflow_dispatch', {}) } });
    expect(result.status).toBe(1);
    expect(annotations(result.stderr)).toEqual(['::error title=pipeline run framework failed::framework: npm --prefix .tropis test exited 1']);
  });

  // covers unit: stage-failures-are-annotated#2
  it('annotates a held deploy as one line, naming the stage that did not pass', () => {
    const root = repository();
    const summary = join(root, 'summary.md');
    const results = resultsOf({ unit: 'failure', integration: 'skipped', 'end-to-end': 'skipped' });
    const result = runPipeline(root, [
      'gate', '--plan', '-', '--event', 'push', '--summary', summary,
      ...STAGES.slice(0, -1).map((stage) => `${stage}=${results[stage]}`),
    ], { env: inActions, input: `${STAGES.map((stage) => `${stage}=${planOf()[stage]}`).join('\n')}\n` });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('deploy=held\n');
    expect(annotations(result.stderr)).toEqual(['::error title=pipeline gate failed::gate: deploy held — unit, integration, end-to-end did not pass']);
  });

  // covers unit: stage-failures-are-annotated#2
  it('carries every line the command said, encoded, in one annotation', () => {
    const root = repository();
    const results = resultsOf({ unit: 'failure' });
    const result = runPipeline(root, [
      'gate', '--plan', '-', '--event', 'push',
      ...STAGES.slice(0, -1).map((stage) => `${stage}=${results[stage]}`),
    ], { env: inActions, input: `${STAGES.map((stage) => `${stage}=${planOf()[stage]}`).join('\n')}\n` });
    expect(result.status).toBe(1);
    const [annotation, ...more] = annotations(result.stderr);
    expect(more).toEqual([]);
    expect(annotation).toContain('| unit | run — failed |%0A');
    expect(annotation).toContain('gate: deploy held — unit did not pass');
  });

  it('annotates a refused command too', () => {
    const root = repository();
    const result = runPipeline(root, ['plan', '--event'], { env: inActions });
    expect(result.status).toBe(2);
    expect(annotations(result.stderr)).toEqual(['::error title=pipeline plan failed::plan: --event needs push or pull_request']);
  });

  it('adds nothing when the command passes, or outside GitHub Actions', () => {
    const root = repository();
    write(root, 'pipeline/unit.sh', 'exit 0\n');
    const passed = runPipeline(root, ['run', 'unit'], { env: inActions });
    expect(passed.status).toBe(0);
    expect(passed.stderr).toBe('');
    write(root, 'pipeline/unit.sh', 'exit 3\n');
    const local = runPipeline(root, ['run', 'unit']);
    expect(local.status).toBe(3);
    expect(local.stderr).toBe('unit: pipeline/unit.sh exited 3\n');
  });
});

describe('run, gate and commands', () => {
  it('prints the empty line and exits 0 when the stage script is absent', () => {
    const root = repository();
    const result = runPipeline(root, ['run', 'unit']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('unit: empty — no pipeline/unit.sh\n');
  });

  it('exits with the stage script status', () => {
    const root = repository();
    write(root, 'pipeline/unit.sh', 'exit 3\n');
    const result = runPipeline(root, ['run', 'unit']);
    expect(result.status).toBe(3);
  });

  it('runs a stage script that is not executable', () => {
    const root = repository();
    const script = join(root, 'pipeline', 'unit.sh');
    write(root, 'pipeline/unit.sh', 'exit 0\n');
    chmodSync(script, 0o644);
    expect(statSync(script).mode & 0o111).toBe(0);
    const result = runPipeline(root, ['run', 'unit']);
    expect(result.status).toBe(0);
  });

  it('runs the project framework script after the framework tests', () => {
    const root = repository();
    write(root, '.tropis/package.json', '{"scripts":{"test":"true"}}\n');
    write(root, 'pipeline/framework.sh', 'exit 4\n');
    const result = runPipeline(root, ['run', 'framework']);
    expect(result.status).toBe(4);
  });

  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#1
  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#3
  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#4
  it.each(['pull_request', 'push'])('fails the framework stage on a %s that adds a known key, though its tests pass', (name) => {
    const root = repository();
    write(root, '.tropis/package.json', '{"scripts":{"test":"true"}}\n');
    const base = commit(root, 'base');
    const secret = createHash('sha256').update('made up').digest('hex').slice(0, 36);
    write(root, 'src/a.js', `const token = '${['ghp', secret].join('_')}';\n`);
    const head = commit(root, 'a key');
    const event = name === 'push' ? { before: base, after: head } : { pull_request: { base: { sha: base }, head: { sha: head } } };
    const env = { GITHUB_ACTIONS: 'true', ...eventEnv(root, name, event) };
    const out = join(root, '.git', 'output');
    const held = runPipeline(root, ['run', 'framework', '--output', out], { env });
    expect(held.status).toBe(1);
    expect(held.stderr).toContain('src/a.js:1: GitHub token');
    expect(held.stderr).toMatch(/^::error title=pipeline run framework failed::known-keys: /m);
    expect(held.stdout + held.stderr).not.toContain(secret);
    // Outside GitHub Actions there is no event, so a run by hand searches nothing.
    expect(runPipeline(root, ['run', 'framework']).status).toBe(0);
  });

  it('stops the framework stage when its tests fail', () => {
    const root = repository();
    write(root, '.tropis/package.json', '{"scripts":{"test":"false"}}\n');
    write(root, 'pipeline/framework.sh', 'touch framework-ran\nexit 0\n');
    const result = runPipeline(root, ['run', 'framework']);
    expect(result.status).toBe(1);
    expect(statSync(join(root, 'framework-ran'), { throwIfNoEntry: false })).toBeUndefined();
  });

  it('passes secret values to the stage without overriding or forwarding the payload', () => {
    const root = repository();
    write(root, 'pipeline/unit.sh', [
      'node -e "',
      'if (process.env.TROPIS_SECRETS) process.exit(7);',
      'if (process.env.MODE === \'see\' && process.env.A !== \'1\') process.exit(8);',
      'if (process.env.MODE === \'keep\' && process.env.A !== \'kept\') process.exit(9);',
      '"',
      '',
    ].join('\n'));
    const seen = runPipeline(root, ['run', 'unit'], {
      env: { MODE: 'see', TROPIS_SECRETS: '{"A":"1"}' },
    });
    expect(seen.status).toBe(0);
    const kept = runPipeline(root, ['run', 'unit'], {
      env: { MODE: 'keep', A: 'kept', TROPIS_SECRETS: '{"A":"1"}' },
    });
    expect(kept.status).toBe(0);
  });

  it('rejects an unknown stage and names the six', () => {
    const root = repository();
    const result = runPipeline(root, ['run', 'nope']);
    expect(result.status).toBe(2);
    for (const stage of STAGES) expect(result.stderr).toContain(stage);
  });

  function gate(root, { plan, event, results, summary, prior, branch, input, extra = [] }) {
    if (prior !== undefined) writeFileSync(summary, prior);
    return runPipeline(root, [
      'gate', '--plan', '-', '--event', event,
      ...(branch ? ['--branch', branch] : []),
      ...(summary ? ['--summary', summary] : []),
      ...STAGES.slice(0, -1).map((stage) => `${stage}=${results[stage]}`),
      ...extra,
    ], { input: input ?? `${STAGES.map((stage) => `${stage}=${plan[stage]}`).join('\n')}\n` });
  }

  describe('a plan with a handover report and no review record', () => {
    const PLAN_FILE = 'docs/superpowers/plans/2026-01-01-a.md';
    const HANDOVER = '# A plan\n\n## Handover report\n\nEvery task done.\n';
    const NO_RECORD = 'framework: 2026-01-01-a.md has a handover report and no review record; '
      + 'the code stages run, and the gate holds until the record is written\n';

    function deferring(root, test) {
      write(root, '.tropis/package.json', `${JSON.stringify({ scripts: { test } })}\n`);
    }

    // covers unit: code-stages-run-before-the-review-record#1
    it('run framework --output passes and names the plan for the gate', () => {
      const root = repository();
      deferring(root, 'test "$TROPIS_REVIEW_RECORD" = gate');
      write(root, PLAN_FILE, HANDOVER);
      const out = join(root, 'out.txt');
      const result = runPipeline(root, ['run', 'framework', '--output', out]);
      expect(result.status).toBe(0);
      expect(readFileSync(out, 'utf8')).toBe('review-record=2026-01-01-a.md\n');
      expect(result.stderr).toContain(NO_RECORD);
    });

    // covers unit: code-stages-run-before-the-review-record#1
    it('run framework --output writes an empty review-record when every plan has its record', () => {
      const root = repository();
      deferring(root, 'test "$TROPIS_REVIEW_RECORD" = gate');
      write(root, PLAN_FILE, `${HANDOVER}\n## Review record\n\n### Learnings routed\n\nNone.\n`);
      const out = join(root, 'out.txt');
      const result = runPipeline(root, ['run', 'framework', '--output', out]);
      expect(result.status).toBe(0);
      expect(readFileSync(out, 'utf8')).toBe('review-record=\n');
      expect(result.stderr).not.toContain('no review record');
    });

    // covers unit: code-stages-run-before-the-review-record#3
    it('run framework --output returns the failing tests\' status and writes nothing', () => {
      const root = repository();
      deferring(root, 'false');
      write(root, PLAN_FILE, HANDOVER);
      const out = join(root, 'out.txt');
      const result = runPipeline(root, ['run', 'framework', '--output', out]);
      expect(result.status).toBe(1);
      expect(existsSync(out)).toBe(false);
    });

    // covers unit: code-stages-run-before-the-review-record#3
    it('run framework without --output cannot be deferred by a variable set outside', () => {
      const root = repository();
      deferring(root, 'test -z "$TROPIS_REVIEW_RECORD"');
      const result = runPipeline(root, ['run', 'framework'], { env: { TROPIS_REVIEW_RECORD: 'gate' } });
      expect(result.status).toBe(0);
    });

    it('refuses --output for another stage, and --output with no file', () => {
      const root = repository();
      const other = runPipeline(root, ['run', 'unit', '--output', 'f']);
      expect(other.status).toBe(2);
      expect(other.stderr).toBe('run: --output is for framework only\n');
      const bare = runPipeline(root, ['run', 'framework', '--output']);
      expect(bare.status).toBe(2);
      expect(bare.stderr).toBe('run: --output needs a file\n');
    });

    // covers unit: code-stages-run-before-the-review-record#2
    it('the gate holds on review-record with every stage green, naming the plan', () => {
      const root = repository();
      const summary = join(root, 'summary.md');
      const held = gate(root, {
        plan: planOf(), event: 'push', results: resultsOf(), summary, extra: ['review-record=2026-01-01-a.md'],
      });
      expect(held.status).toBe(1);
      expect(held.stdout).toBe('deploy=held\n');
      expect(held.stderr).toContain('gate: deploy held — no review record in 2026-01-01-a.md');
      const text = readFileSync(summary, 'utf8');
      expect(text).toContain('| deploy | held — no review record in 2026-01-01-a.md |');
      expect(text).toContain('**No review record:** `docs/superpowers/plans/2026-01-01-a.md` has a handover report and no review record. The code stages ran; this run fails until the record is written.\n\n');
      const both = gate(root, {
        plan: planOf(), event: 'push', results: resultsOf({ unit: 'failure' }), extra: ['review-record=2026-01-01-a.md'],
      });
      expect(both.status).toBe(1);
      expect(both.stderr).toContain('gate: deploy held — unit did not pass; no review record in 2026-01-01-a.md');
      const none = gate(root, { plan: planOf(), event: 'push', results: resultsOf(), extra: ['review-record='] });
      expect(none.status).toBe(0);
      expect(none.stdout).toBe('deploy=run\n');
    });

    // covers unit: code-stages-run-before-the-review-record#2
    it('gateDecision holds on a non-empty review-record', () => {
      const plan = planOf();
      expect(gateDecision({ plan, results: { ...resultsOf(), 'review-record': 'a.md' }, event: 'push' })).toBe('held');
      expect(gateDecision({ plan, results: { ...resultsOf(), 'review-record': '' }, event: 'push' }))
        .toBe(gateDecision({ plan, results: resultsOf(), event: 'push' }));
    });
  });

  it('words a skip because the same code passed, and does not deploy a pull request', () => {
    const root = repository();
    const summary = join(root, 'summary.md');
    const passed = 'c'.repeat(40);
    const input = `${STAGES.map((stage) => `${stage}=${['sanity', 'unit', 'integration', 'end-to-end'].includes(stage) ? 'skipped' : 'run'}`).join('\n')}\npassed=${passed}\n`;
    const results = resultsOf({ sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' });
    const pr = gate(root, { plan: planOf(), event: 'pull_request', results, summary, branch: 'filled', input });
    expect(pr.status).toBe(0);
    expect(pr.stdout).toBe('deploy=skipped\n');
    const text = readFileSync(summary, 'utf8');
    expect(text).toContain('| unit | skipped — the same code passed at `ccccccc` |');
    expect(text).toContain('| deploy | skipped — the same code passed at `ccccccc`, and the environment has it |');
    const push = gate(root, { plan: planOf(), event: 'push', results, input });
    expect(push.stdout).toBe('deploy=run\n');
    expect(push.stderr).toContain('| deploy | will run |');
    expect(push.stderr).toContain('| framework | run — passed |');
  });

  // covers unit: deciding-and-framework-checks-share-one-job#3
  it('deploys a push whose files passed, wording the framework checks as skipped for that', () => {
    const root = repository();
    const summary = join(root, 'summary.md');
    const passed = 'd'.repeat(40);
    const skippedAll = { framework: 'skipped', sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' };
    const plan = planOf(skippedAll);
    const input = `${STAGES.map((stage) => `${stage}=${plan[stage]}`).join('\n')}\npassed=${passed}\n`;
    const result = gate(root, { plan, event: 'push', results: resultsOf(skippedAll), summary, input });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('deploy=run\n');
    const text = readFileSync(summary, 'utf8');
    expect(text).toContain('| framework | skipped — the same files passed at `ddddddd` |');
    expect(text).toContain('| unit | skipped — the same code passed at `ddddddd` |');
    expect(text).toContain('| deploy | will run |');
  });

  // covers unit: deciding-and-framework-checks-share-one-job#3
  it('holds when the framework checks were planned and finished skipped', () => {
    const root = repository();
    const passed = 'e'.repeat(40);
    const plan = planOf({ sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' });
    const input = `${STAGES.map((stage) => `${stage}=${plan[stage]}`).join('\n')}\npassed=${passed}\n`;
    const result = gate(root, {
      plan,
      event: 'push',
      results: resultsOf({ framework: 'skipped', sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' }),
      input,
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('deploy=held\n');
    expect(result.stderr).toContain('held — framework did not pass');
  });

  it('holds a deploy when framework failed and the other stage jobs were skipped', () => {
    const root = repository();
    const summary = join(root, 'summary.md');
    const result = gate(root, {
      plan: planOf(),
      event: 'push',
      results: resultsOf({
        framework: 'failure',
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      summary,
      prior: 'before\n',
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('deploy=held\n');
    const text = readFileSync(summary, 'utf8');
    expect(text.startsWith('before\n')).toBe(true);
    expect(text).toContain('held — framework, sanity, unit, integration, end-to-end did not pass');
    expect(text).toContain('not run — an earlier stage failed');
    expect(text).not.toContain('will run');
  });

  it('holds a stage that was planned to run and finished skipped', () => {
    const root = repository();
    const result = gate(root, {
      plan: planOf({ sanity: 'empty', integration: 'empty', 'end-to-end': 'empty' }),
      event: 'push',
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('deploy=held\n');
    expect(result.stderr).toContain('held — unit did not pass');
  });

  it('fails with no plan, saying the plan job did not finish', () => {
    const root = repository();
    const summary = join(root, 'summary.md');
    const result = gate(root, { event: 'push', results: resultsOf(), summary, prior: '', input: '' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('the plan job did not finish');
    expect(result.stdout).toBe('');
    expect(readFileSync(summary, 'utf8')).toContain('the plan job did not finish');
  });

  it('skips deploy on a green pull request and runs it for the same results on a push', () => {
    const root = repository();
    const plan = planOf();
    const results = resultsOf();
    const pull = gate(root, { plan, event: 'pull_request', results });
    expect(pull.status).toBe(0);
    expect(pull.stdout).toBe('deploy=skipped\n');
    expect(pull.stderr).toContain('skipped — no pipeline/branch/');
    const push = gate(root, { plan, event: 'push', results });
    expect(push.status).toBe(0);
    expect(push.stdout).toBe('deploy=run\n');
    expect(push.stderr).toContain('will run');
    expect(push.stderr).not.toContain("will run — to the branch's environment");
    expect(push.stderr).toContain('run — passed');
    const toBranch = gate(root, { plan, event: 'pull_request', results, branch: 'filled' });
    expect(toBranch.status).toBe(0);
    expect(toBranch.stdout).toBe('deploy=run\n');
    expect(toBranch.stderr).toContain("will run — to the branch's environment");
    const prose = gate(root, {
      plan: planOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
        deploy: 'skipped',
      }),
      event: 'pull_request',
      results: resultsOf({
        sanity: 'skipped',
        unit: 'skipped',
        integration: 'skipped',
        'end-to-end': 'skipped',
      }),
      branch: 'filled',
    });
    expect(prose.status).toBe(0);
    expect(prose.stdout).toBe('deploy=skipped\n');
    expect(prose.stderr).toContain('skipped — only prose and framework files changed');
  });

  describe('run end-to-end --branch', () => {
    const CHECK = [
      'if [ "$TROPIS_ENVIRONMENT" != "feature-x" ] || [ "$TROPIS_BRANCH" != "feature-x" ]; then exit 9; fi',
      'exit 0',
      '',
    ].join('\n');
    const BLANK = [
      'if [ -n "${TROPIS_ENVIRONMENT:-}" ] || [ -n "${TROPIS_BRANCH:-}" ]; then exit 9; fi',
      'exit 0',
      '',
    ].join('\n');

    function e2eProject(script = CHECK, { slot = true } = {}) {
      const root = repository();
      write(root, 'pipeline/end-to-end.sh', script);
      if (slot) fillBranchSlot(root);
      commit(root, 'base');
      return root;
    }

    it('gives the script the environment and the branch', () => {
      const root = e2eProject();
      const result = runPipeline(root, ['run', 'end-to-end', '--branch', 'feature-x']);
      expect(result.status).toBe(0);
    });

    it('gives the script neither without --branch', () => {
      const root = e2eProject(BLANK);
      const result = runPipeline(root, ['run', 'end-to-end'], { env: { TROPIS_ENVIRONMENT: '', TROPIS_BRANCH: '' } });
      expect(result.status).toBe(0);
      const withBranch = runPipeline(root, ['run', 'end-to-end', '--branch', 'feature-x']);
      expect(withBranch.status).toBe(9);
    });

    it('refuses an empty slot', () => {
      const root = e2eProject(CHECK, { slot: false });
      const result = runPipeline(root, ['run', 'end-to-end', '--branch', 'feature-x']);
      expect(result.status).toBe(1);
      expect(result.stderr).toBe('run: --branch needs pipeline/branch/\n');
    });

    it('refuses a partial slot with the slot\'s own error', () => {
      const root = e2eProject(CHECK, { slot: false });
      write(root, 'pipeline/branch/create.sh', 'exit 0\n');
      const result = runPipeline(root, ['run', 'end-to-end', '--branch', 'feature-x']);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('pipeline/branch/');
    });

    it('refuses a branch whose environment is permanent', () => {
      const root = e2eProject();
      const result = runPipeline(root, ['run', 'end-to-end', '--branch', 'production']);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('permanent');
    });

    it('refuses --branch on another stage, without a value, and with an unknown argument', () => {
      const root = e2eProject();
      write(root, 'pipeline/unit.sh', 'exit 0\n');
      const other = runPipeline(root, ['run', 'unit', '--branch', 'feature-x']);
      expect(other.status).toBe(2);
      expect(other.stderr).toBe('run: --branch is for end-to-end only\n');
      const missing = runPipeline(root, ['run', 'end-to-end', '--branch']);
      expect(missing.status).toBe(2);
      expect(missing.stderr).toBe('run: --branch needs a branch\n');
      const unknown = runPipeline(root, ['run', 'end-to-end', '--nope']);
      expect(unknown.status).toBe(2);
      expect(unknown.stderr).toBe('run: unknown argument --nope\n');
    });

    it('prints the empty line and exits 0 when the script is absent', () => {
      const root = repository();
      fillBranchSlot(root);
      commit(root, 'base');
      const result = runPipeline(root, ['run', 'end-to-end', '--branch', 'feature-x']);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('end-to-end: empty — no pipeline/end-to-end.sh\n');
    });

    it('lists the deployed run in the host command list', () => {
      const root = repository();
      const result = runPipeline(root, ['commands']);
      expect(result.stdout).toContain('--event "$EVENT"');
      expect(result.stdout).toContain('end-to-end-deployed="$END_TO_END_DEPLOYED"');
      expect(result.stdout).toContain([
        '# On a pull request whose plan says end-to-end-on=environment, in one job holding the environment: deploy, then test.',
        'node .tropis/scripts/pipeline.mjs branch deploy "$BRANCH"',
        'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$BRANCH"',
      ].join('\n'));
    });
  });

  it('names every stage, in order, with when to run each command', () => {
    const root = repository();
    const result = runPipeline(root, ['commands']);
    expect(result.status).toBe(0);
    const positions = STAGES.map((stage) => result.stdout.indexOf(stage));
    expect(positions.every((at) => at >= 0)).toBe(true);
    for (let i = 1; i < positions.length; i += 1) {
      expect(positions[i]).toBeGreaterThan(positions[i - 1]);
    }
    expect(result.stdout).toContain('npm --prefix .tropis ci');
    expect(result.stdout).toContain('deploy=run');
    expect(result.stdout).toContain('branch create "$BRANCH" --if-open "$NUMBER"');
    expect(result.stdout).toContain('# When the plan says create=run:');
    expect(result.stdout).toContain('# When a pull request labelled tropis-environment closes, the plan says branch=filled and it does not say prose=yes.');
    for (const action of ['create', 'deploy', 'remove']) {
      const command = `node .tropis/scripts/pipeline.mjs branch ${action}`;
      const at = result.stdout.indexOf(command);
      expect(at).toBeGreaterThan(-1);
      const before = result.stdout.slice(0, at).trimEnd();
      expect(before.slice(before.lastIndexOf('\n') + 1).startsWith('#')).toBe(true);
    }
    const commands = result.stdout.split('\n').filter((line) => line !== '' && !line.startsWith('#'));
    expect(commands.length).toBeGreaterThan(0);
    expect(result.stdout).toMatch(/^#/m);
  });
});

describe('host', () => {
  const OUTSIDE = 'host: whether the main branch is gated is read from GitHub, in the pipeline; nothing to check here.';
  const APPLY = 'gh api repos/acme/app/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json';
  const NOT_A_REASON = 'host: "ungated" in .tropis/project.json must say why the main branch is not gated, in words.';
  const GATED_RULES = [{ type: 'pull_request' }, { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'renamed / job' }] } }];

  /** A project with a stub gh first on PATH. GITHUB_ACTIONS is always set explicitly. */
  function hostProject({ projectJson } = {}) {
    const root = repository();
    if (projectJson !== undefined) write(root, '.tropis/project.json', projectJson);
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "$STUB_LOG"
if [ "$*" = "api repos/acme/app" ]; then
  if [ -n "$STUB_REPO_ERR" ]; then echo "$STUB_REPO_ERR" >&2; fi
  printf '%s' "$STUB_REPO"
  exit "\${STUB_REPO_EXIT:-0}"
fi
case "$*" in
  "api repos/acme/app/rules/branches/"*) printf '%s' "$STUB_RULES"; exit 0 ;;
  "api repos/acme/app/git/matching-refs/tags/v")
    if [ -n "$STUB_TAGS_ERR" ]; then echo "$STUB_TAGS_ERR" >&2; fi
    printf '%s' "$STUB_TAGS"; exit "\${STUB_TAGS_EXIT:-0}" ;;
  "api repos/acme/app/rulesets?targets=tag&per_page=100")
    if [ -n "$STUB_RULESETS_ERR" ]; then echo "$STUB_RULESETS_ERR" >&2; fi
    printf '%s' "$STUB_RULESETS"; exit "\${STUB_RULESETS_EXIT:-0}" ;;
  "api repos/acme/app/rulesets/"*)
    if [ -n "$STUB_RULESET_ERR" ]; then echo "$STUB_RULESET_ERR" >&2; fi
    cat "$STUB_RULESET_DIR/\${2#repos/acme/app/rulesets/}.json"; exit "\${STUB_RULESET_EXIT:-0}" ;;
esac
echo "stub gh: unexpected call: $*" >&2
exit 99
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const log = join(bin, 'calls.log');
    writeFileSync(log, '');
    const summary = join(bin, 'summary.md');
    writeFileSync(summary, '');
    const rulesets = join(bin, 'rulesets');
    mkdirSync(rulesets);
    return { root, bin, log, summary, rulesets };
  }

  function host(project, { actions = 'true', repo = { default_branch: 'main', allow_auto_merge: true }, rules = GATED_RULES, tags = [], rulesets = [], env = {} } = {}) {
    return runPipeline(project.root, ['host', '--summary', project.summary], {
      env: {
        PATH: `${project.bin}:${process.env.PATH}`,
        GITHUB_ACTIONS: actions,
        GITHUB_REPOSITORY: 'acme/app',
        GH_TOKEN: 'stub',
        STUB_LOG: project.log,
        STUB_REPO: JSON.stringify(repo),
        STUB_RULES: JSON.stringify(rules),
        STUB_REPO_EXIT: '0',
        STUB_REPO_ERR: '',
        STUB_TAGS: JSON.stringify(tags),
        STUB_RULESETS: JSON.stringify(rulesets),
        STUB_RULESET_DIR: project.rulesets,
        ...env,
      },
    });
  }

  const calls = (project) => readFileSync(project.log, 'utf8').split('\n').filter((line) => line !== '');
  const summaryOf = (project) => readFileSync(project.summary, 'utf8');

  it('outside GitHub Actions it says it reads the host in the pipeline and passes', () => {
    const project = hostProject();
    const result = host(project, { actions: '' });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${OUTSIDE}\n`);
    expect(calls(project)).toEqual([]);
  });

  it('passes when the main branch requires a pull request and any check, and auto-merge is allowed', () => {
    const project = hostProject();
    const result = host(project);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const line = 'host: main requires a pull request and a passing check, and auto-merge is allowed.';
    expect(result.stdout).toBe(`${line}\n`);
    expect(summaryOf(project)).toContain(line);
    const log = calls(project);
    expect(log.filter((call) => call === 'api repos/acme/app')).toHaveLength(1);
    expect(log.filter((call) => call === 'api repos/acme/app/rules/branches/main?per_page=100')).toHaveLength(1);
  });

  it('fails on a branch with no rules, naming each gap, the command and the opt-out', () => {
    const project = hostProject();
    const result = host(project, { repo: { default_branch: 'main', allow_auto_merge: false }, rules: [] });
    expect(result.status).toBe(1);
    for (const text of [result.stderr, summaryOf(project)]) {
      for (const expected of [
        'host: the main branch main is not gated:',
        'no pull request is required',
        'no check is required',
        'auto-merge is not allowed',
        APPLY,
        'Settings → General → Pull Requests → Allow auto-merge',
        '"ungated"',
        'Pro, Team or Enterprise',
        'a classic branch protection rule does not count',
      ]) expect(text).toContain(expected);
    }
  });

  it('names only what is missing', () => {
    const project = hostProject();
    const result = host(project, { rules: [{ type: 'pull_request' }] });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('no check is required');
    expect(result.stderr).not.toContain('no pull request is required');
    expect(result.stderr).not.toContain('auto-merge is not allowed');
  });

  it('reads the default branch from the repository', () => {
    const project = hostProject();
    const result = host(project, { repo: { default_branch: 'trunk', allow_auto_merge: true } });
    expect(result.status).toBe(0);
    expect(calls(project)).toContain('api repos/acme/app/rules/branches/trunk?per_page=100');
  });

  it('an ungated reason passes without asking GitHub, and the summary carries it', () => {
    const project = hostProject({ projectJson: '{"public": true, "ungated": "private, on the free plan"}\n' });
    const result = host(project, { rules: [] });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('host: the main branch is not gated — private, on the free plan (.tropis/project.json)\n');
    expect(summaryOf(project)).toBe('**The main branch is not gated.** private, on the free plan — recorded in .tropis/project.json.\n');
    expect(calls(project)).toEqual([]);
  });

  it('a reason recorded only in the old .claude/project.json counts as no reason recorded', () => {
    const old = hostProject();
    write(old.root, '.claude/project.json', '{"ungated": "a reason"}\n');
    const bare = hostProject();
    const expected = host(bare, { rules: [] });
    const result = host(old, { rules: [] });
    expect(expected.status).toBe(1);
    expect(result.status).toBe(expected.status);
    expect(result.stderr).toBe(expected.stderr);
  });

  it('an ungated value that is not a reason fails', () => {
    for (const value of ['"  "', 'true']) {
      const project = hostProject({ projectJson: `{"ungated": ${value}}\n` });
      const result = host(project);
      expect(result.status).toBe(1);
      expect(result.stderr).toBe(`${NOT_A_REASON}\n::error title=pipeline host failed::${NOT_A_REASON}\n`);
      expect(calls(project)).toEqual([]);
    }
  });

  it('fails when GitHub cannot be asked, saying why and how to opt out', () => {
    const project = hostProject();
    const result = host(project, { env: { STUB_REPO_EXIT: '1', STUB_REPO_ERR: 'HTTP 403: Resource not accessible' } });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('host: the main branch is not gated: could not ask GitHub');
    expect(result.stderr).toContain('HTTP 403');
    expect(result.stderr).toContain('"ungated"');
  });

  it('passes, saying so, when GitHub does not say whether auto-merge is allowed', () => {
    const project = hostProject();
    const result = host(project, { repo: { default_branch: 'main' } });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const line = 'host: main requires a pull request and a passing check. GitHub does not tell the pipeline whether auto-merge is allowed, so that is not checked.';
    expect(result.stdout).toBe(`${line}\n`);
    expect(result.stdout).not.toContain('auto-merge is allowed.');
    expect(summaryOf(project)).toContain(line);
  });

  it('takes no argument but --summary <file>', () => {
    const project = hostProject();
    const result = runPipeline(project.root, ['host', '--other'], { env: { GITHUB_ACTIONS: '' } });
    expect(result.status).toBe(2);
    expect(result.stderr).toBe('host: the only argument is --summary <file>\n');
  });

  describe('release tags', () => {
    const GATED_LINE = 'host: main requires a pull request and a passing check, and auto-merge is allowed.\n';
    const RELEASED = [{ ref: 'refs/tags/v1.0.0' }, { ref: 'refs/tags/v1.2.0' }, { ref: 'refs/tags/v1.3.0-rc.1' }];
    const TAG_RULESET = {
      id: 7,
      name: 'Release tags',
      target: 'tag',
      enforcement: 'active',
      conditions: { ref_name: { include: ['refs/tags/v*'], exclude: [] } },
      rules: [{ type: 'update' }],
    };
    const listed = (ruleset) => ({ id: ruleset.id, name: ruleset.name, target: ruleset.target, enforcement: ruleset.enforcement });
    const stored = (project, ruleset) => writeFileSync(join(project.rulesets, `${ruleset.id}.json`), JSON.stringify(ruleset));
    const MOVABLE = [
      'host: release tags can be moved: this project has released v1.2.0, and no active tag ruleset blocks updating refs/tags/v1.2.0.',
      'Apply the tag ruleset Tropis ships, which lets only a repository admin move a v* tag:',
      '  gh api repos/acme/app/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json',
      'It blocks neither creating nor deleting a tag: the promote pipeline creates the tag, and its rollback deletes it.',
      '',
    ].join('\n');

    // covers unit: release-tags-cannot-move#3
    it('a project with no release tag is not checked and asks for no rulesets', () => {
      const project = hostProject();
      const result = host(project, { tags: [{ ref: 'refs/tags/v1.0.0-rc.1' }] });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
      expect(result.stdout).toBe(GATED_LINE);
      expect(calls(project)).toContain('api repos/acme/app/git/matching-refs/tags/v');
      expect(calls(project).some((call) => call.includes('rulesets'))).toBe(false);
    });

    // covers unit: release-tags-cannot-move#3
    it('passes, naming the ruleset, when an active tag ruleset blocks moving the highest release tag', () => {
      const project = hostProject();
      stored(project, TAG_RULESET);
      const result = host(project, { tags: RELEASED, rulesets: [listed(TAG_RULESET)] });
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      const line = 'host: release tags cannot be moved: the tag ruleset "Release tags" blocks updating refs/tags/v1.2.0.\n';
      expect(result.stdout).toBe(`${GATED_LINE}${line}`);
      expect(summaryOf(project)).toBe(`${GATED_LINE}${line}`);
    });

    // covers unit: release-tags-cannot-move#3
    it('fails a released project with no tag ruleset, printing the command that applies it', () => {
      const project = hostProject();
      const result = host(project, { tags: RELEASED });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe(GATED_LINE);
      expect(result.stderr).toBe(`${MOVABLE}${errorAnnotation('pipeline host failed', MOVABLE.trim())}`);
      expect(summaryOf(project)).toBe(`${GATED_LINE}${MOVABLE}`);
    });

    // covers unit: release-tags-cannot-move#3
    it('a disabled tag ruleset does not protect the tags and is not read in full', () => {
      const project = hostProject();
      const disabled = { ...TAG_RULESET, enforcement: 'disabled' };
      stored(project, disabled);
      const result = host(project, { tags: RELEASED, rulesets: [listed(disabled)] });
      expect(result.status).toBe(1);
      expect(result.stderr).toBe(`${MOVABLE}${errorAnnotation('pipeline host failed', MOVABLE.trim())}`);
      expect(calls(project)).not.toContain('api repos/acme/app/rulesets/7');
    });

    // covers unit: release-tags-cannot-move#3
    it('reports both an ungated main branch and movable tags, the main branch first', () => {
      const project = hostProject();
      const result = host(project, { rules: [], tags: RELEASED });
      expect(result.status).toBe(1);
      const said = summaryOf(project);
      expect(result.stderr).toBe(`${said}${errorAnnotation('pipeline host failed', said.trim())}`);
      expect(said).toMatch(/^host: the main branch main is not gated:/);
      expect(said.endsWith(MOVABLE)).toBe(true);
      expect(said.indexOf('is not gated')).toBeLessThan(said.indexOf('release tags can be moved'));
    });

    // covers unit: release-tags-cannot-move#3
    it('says it could not tell, and does not fail, when the rulesets cannot be listed', () => {
      const project = hostProject();
      const result = host(project, { tags: RELEASED, env: { STUB_RULESETS_EXIT: '1', STUB_RULESETS_ERR: 'HTTP 403: Resource not accessible' } });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
      const line = 'host: could not tell whether release tags can be moved: could not ask GitHub (gh api repos/acme/app/rulesets?targets=tag&per_page=100): HTTP 403: Resource not accessible\n';
      expect(result.stdout).toBe(`${GATED_LINE}${line}`);
      expect(summaryOf(project)).toContain(line);
    });

    // covers unit: release-tags-cannot-move#3
    it('an ungated reason still asks GitHub nothing, though the project has released', () => {
      const project = hostProject({ projectJson: '{"ungated": "private, on the free plan"}\n' });
      const result = host(project, { tags: RELEASED });
      expect(result.status).toBe(0);
      expect(calls(project)).toEqual([]);
    });
  });
});

describe('release tag protection', () => {
  // covers unit: release-tags-cannot-move#3
  it('releaseTag picks the highest vX.Y.Z tag by number and ignores every other tag', () => {
    expect(releaseTag([{ ref: 'refs/tags/v1.9.3' }, { ref: 'refs/tags/v1.10.0' }, { ref: 'refs/tags/v1.5.0-rc.1' }, { ref: 'refs/tags/vnext' }])).toBe('v1.10.0');
    expect(releaseTag([{ ref: 'refs/tags/v1.5.0-rc.1' }, { ref: 'refs/tags/vnext' }])).toBeNull();
    expect(releaseTag([])).toBeNull();
  });

  // covers unit: release-tags-cannot-move#3
  it('refMatches matches ref patterns as GitHub does', () => {
    expect(refMatches('refs/tags/v*', 'refs/tags/v1.2.3')).toBe(true);
    expect(refMatches('refs/tags/v*', 'refs/heads/v1')).toBe(false);
    expect(refMatches('refs/tags/v*', 'refs/tags/v1/2')).toBe(false);
    expect(refMatches('refs/tags/**', 'refs/tags/v1/2')).toBe(true);
    expect(refMatches('refs/tags/v1.?.0', 'refs/tags/v1.2.0')).toBe(true);
    expect(refMatches('refs/tags/v1.?.0', 'refs/tags/v1x2.0')).toBe(false);
    expect(refMatches('~ALL', 'refs/tags/v1.2.3')).toBe(true);
  });

  // covers unit: release-tags-cannot-move#3
  it('tagProtection names the active tag ruleset that blocks updating the ref, and nothing else', () => {
    const ref = 'refs/tags/v1.2.0';
    const ruleset = {
      name: 'Release tags',
      target: 'tag',
      enforcement: 'active',
      conditions: { ref_name: { include: ['refs/tags/v*'], exclude: [] } },
      rules: [{ type: 'update' }],
    };
    expect(tagProtection([ruleset], ref)).toBe('Release tags');
    expect(tagProtection([{ ...ruleset, enforcement: 'disabled' }], ref)).toBeNull();
    expect(tagProtection([{ ...ruleset, enforcement: 'evaluate' }], ref)).toBeNull();
    expect(tagProtection([{ ...ruleset, rules: [{ type: 'deletion' }] }], ref)).toBeNull();
    expect(tagProtection([{ ...ruleset, conditions: { ref_name: { include: ['refs/tags/v*'], exclude: ['refs/tags/v1.*'] } } }], ref)).toBeNull();
    expect(tagProtection([{ ...ruleset, target: 'branch' }], ref)).toBeNull();
    expect(tagProtection([{ name: 'bare' }], ref)).toBeNull();
  });
});

describe('passed', () => {
  const HEAD = 'd'.repeat(40);
  const OTHER = 'e'.repeat(40);
  const MERGED = 'f'.repeat(40);
  const GREEN = [{ name: 'pipeline / plan', conclusion: 'success' }, { name: 'pipeline / gate', conclusion: 'success' }];
  const CLOSED = [{ name: 'pipeline / plan', conclusion: 'success' }, { name: 'pipeline / gate', conclusion: 'skipped' }];
  const mine = (id, sha = HEAD, repo = 'acme/app') => ({ id, head_sha: sha, head_repository: { full_name: repo } });

  /** A stub gh first on PATH that answers only the calls `passed` should make. */
  function passedProject() {
    const root = repository();
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "$STUB_LOG"
if [ -n "$STUB_FAIL" ]; then echo "$STUB_FAIL" >&2; exit 1; fi
case "$*" in
  "api repos/acme/app/actions/runs/77") printf '%s' '{"workflow_id": 5}'; exit 0 ;;
  "api repos/acme/app/actions/workflows/5/runs?event=pull_request&branch=fix%2Fa&per_page=10") printf '%s' "$STUB_RUNS"; exit 0 ;;
  "api repos/acme/app/actions/workflows/5/runs?event=pull_request&head_sha=$STUB_HEAD&per_page=10") printf '%s' "$STUB_RUNS"; exit 0 ;;
  "api repos/acme/app/actions/runs/"*"/jobs?per_page=100")
    id=\${2#repos/acme/app/actions/runs/}; id=\${id%%/*}
    case " $STUB_UNREAD " in *" $id "*) echo "gh: Not Found (HTTP 404)" >&2; exit 1 ;; esac
    eval "printf '%s' \\"\\$STUB_JOBS_$id\\""; exit 0 ;;
  "api repos/acme/app/commits/"*"/pulls")
    if [ -n "$STUB_FAIL_PULLS" ]; then echo "$STUB_FAIL_PULLS" >&2; exit 1; fi
    printf '%s' "$STUB_PULLS"; exit 0 ;;
esac
echo "stub gh: unexpected call: $*" >&2
exit 99
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const log = join(bin, 'calls.log');
    writeFileSync(log, '');
    const summary = join(bin, 'summary.md');
    writeFileSync(summary, '');
    return { root, bin, log, summary };
  }

  /** `unread` lists the runs whose jobs GitHub does not give yet. */
  function passed(project, args, { env = {}, runs = [], jobs = {}, unread = [], pulls = [], summary = true } = {}) {
    const jobEnv = Object.fromEntries(Object.entries(jobs).map(([id, list]) => [`STUB_JOBS_${id}`, JSON.stringify({ jobs: list })]));
    return runPipeline(project.root, ['passed', ...args, ...(summary ? ['--summary', project.summary] : [])], {
      env: {
        PATH: `${project.bin}:${process.env.PATH}`,
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: 'acme/app',
        GITHUB_RUN_ID: '77',
        GH_TOKEN: 'stub',
        STUB_LOG: project.log,
        STUB_HEAD: HEAD,
        STUB_RUNS: JSON.stringify({ workflow_runs: runs }),
        STUB_PULLS: JSON.stringify(pulls),
        STUB_FAIL: '',
        STUB_FAIL_PULLS: '',
        STUB_UNREAD: unread.join(' '),
        ...jobEnv,
        ...env,
      },
    });
  }

  const calls = (project) => readFileSync(project.log, 'utf8').split('\n').filter((line) => line !== '');
  const BRANCH = ['--branch', 'fix/a', '--repository', 'acme/app'];

  it('picks the head of the newest run whose gate passed, past a closed run and a fork', () => {
    const project = passedProject();
    const result = passed(project, BRANCH, {
      runs: [mine(1, OTHER, 'fork/app'), mine(2, OTHER), mine(3, HEAD)],
      jobs: { 2: CLOSED, 3: GREEN },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${HEAD}\n`);
    expect(result.stderr).toBe(`passed: run 3 passed at ${HEAD.slice(0, 7)}\n`);
    expect(readFileSync(project.summary, 'utf8')).toContain(`passed: run 3 passed at ${HEAD.slice(0, 7)}`);
    expect(calls(project).some((line) => line.includes('/runs/1/jobs'))).toBe(false);
  });

  it('prints nothing and says why when no run of the pull request is green', () => {
    const project = passedProject();
    const result = passed(project, BRANCH, { runs: [mine(2)], jobs: { 2: CLOSED } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('passed: no green run of this pull request, so it is planned from the whole diff\n');
  });

  it('for a merge commit, picks the green run of the pull request that merged as it', () => {
    const project = passedProject();
    const pulls = [
      { number: 9, merge_commit_sha: OTHER, head: { sha: OTHER } },
      { number: 10, merge_commit_sha: MERGED, head: { sha: HEAD } },
    ];
    const result = passed(project, ['--merged', MERGED], { pulls, runs: [mine(4), mine(3)], jobs: { 4: CLOSED, 3: GREEN } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${HEAD}\n`);
    expect(result.stderr).toBe(`passed: pull request #10 passed at ${HEAD.slice(0, 7)}\n`);
  });

  it('for a merge commit whose pull request has no green run, prints nothing', () => {
    const project = passedProject();
    const pulls = [{ number: 10, merge_commit_sha: MERGED, head: { sha: HEAD } }];
    const result = passed(project, ['--merged', MERGED], { pulls, runs: [mine(4)], jobs: { 4: CLOSED } });
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe(`passed: pull request #10 has no green run at ${HEAD.slice(0, 7)}, so every stage runs\n`);
  });

  // covers unit: main-branch-finds-the-passed-run-right-after-a-merge#1
  it.each([
    ['the merge of its pull request', ['--merged', MERGED], `pull request #10 passed at ${HEAD.slice(0, 7)}`],
    ['its branch', BRANCH, `run 3 passed at ${HEAD.slice(0, 7)}`],
  ])('finds the older run that passed by %s, past a newer one whose jobs cannot be read', (_, args, found) => {
    const project = passedProject();
    const pulls = [{ number: 10, merge_commit_sha: MERGED, head: { sha: HEAD } }];
    const result = passed(project, args, { pulls, runs: [mine(5), mine(4), mine(3)], unread: [5], jobs: { 4: CLOSED, 3: GREEN } });
    expect([result.status, result.stdout, result.stderr]).toEqual([0, `${HEAD}\n`, `passed: ${found}\n`]);
    expect(readFileSync(project.summary, 'utf8')).toBe(`passed: ${found}\n\n`);
  });

  // covers unit: main-branch-finds-the-passed-run-right-after-a-merge#3
  it('names the newest run it could not read, and why, when no other passed, and blames no permission', () => {
    const project = passedProject();
    const pulls = [{ number: 10, merge_commit_sha: MERGED, head: { sha: HEAD } }];
    const result = passed(project, ['--merged', MERGED], { pulls, runs: [mine(5), mine(4), mine(3)], unread: [5, 3], jobs: { 4: CLOSED } });
    const line = 'passed: the jobs of run 5 could not be read: could not ask GitHub '
      + '(gh api repos/acme/app/actions/runs/5/jobs?per_page=100): gh: Not Found (HTTP 404); nothing is skipped';
    expect([result.status, result.stdout, result.stderr]).toEqual([0, '', `${line}\n`]);
    expect(readFileSync(project.summary, 'utf8')).toBe(`${line}\n\n`);
  });

  it('for a commit no pull request merged as, prints nothing', () => {
    const project = passedProject();
    const pulls = [{ number: 9, merge_commit_sha: OTHER, head: { sha: OTHER } }];
    const result = passed(project, ['--merged', MERGED], { pulls });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe(`passed: ${MERGED.slice(0, 7)} was not merged from a pull request, so every stage runs\n`);
  });

  it('never fails the run: a gh failure prints nothing, exits 0, and says why in the summary', () => {
    const project = passedProject();
    const result = passed(project, BRANCH, { env: { STUB_FAIL: 'HTTP 403: Resource not accessible by integration' } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('passed: could not ask GitHub');
    expect(result.stderr).toContain('HTTP 403');
    expect(result.stderr).toContain('nothing is skipped');
    const summary = readFileSync(project.summary, 'utf8');
    expect(summary).toContain('HTTP 403');
    expect(summary).toContain('> [!WARNING]');
    expect(summary).toContain('`actions: read`');
    expect(summary).toContain('pipeline.mjs permissions');
    expect(result.stderr).toContain('actions: read');
  });

  it('names pull-requests: read when only the pull request lookup is refused', () => {
    const project = passedProject();
    const result = passed(project, ['--merged', MERGED], { env: { STUB_FAIL_PULLS: 'HTTP 403: Resource not accessible by integration' } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    const summary = readFileSync(project.summary, 'utf8');
    expect(summary).toContain('> [!WARNING]');
    expect(summary).toContain('`pull-requests: read`');
    expect(summary).not.toContain('`actions: read`');
    expect(result.stderr).toContain('pull-requests: read');
  });

  it('writes no warning for a wrong-shape answer, a missing variable, or a green lookup', () => {
    const shape = passedProject();
    passed(shape, BRANCH, { env: { STUB_RUNS: '{"total_count": 0}' } });
    expect(readFileSync(shape.summary, 'utf8')).not.toContain('[!WARNING]');
    const missing = passedProject();
    const result = passed(missing, BRANCH, { env: { GITHUB_RUN_ID: '' } });
    expect(readFileSync(missing.summary, 'utf8')).not.toContain('[!WARNING]');
    expect(result.stderr).not.toContain('could not ask GitHub, so nothing was skipped');
    const green = passedProject();
    passed(green, BRANCH, { runs: [mine(3)], jobs: { 3: GREEN } });
    expect(readFileSync(green.summary, 'utf8')).not.toContain('[!WARNING]');
  });

  it('prints nothing for an answer of the wrong shape', () => {
    const project = passedProject();
    const result = passed(project, BRANCH, { env: { STUB_RUNS: '{"total_count": 0}' } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('unexpected shape');
  });

  it('prints nothing outside GitHub Actions, and asks nothing', () => {
    const project = passedProject();
    const result = passed(project, BRANCH, { env: { GITHUB_ACTIONS: '' } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('passed: not in GitHub Actions, so nothing is skipped\n');
    expect(calls(project)).toEqual([]);
  });

  it('names a missing variable and prints nothing', () => {
    const project = passedProject();
    const result = passed(project, BRANCH, { env: { GITHUB_RUN_ID: '' } });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('GITHUB_RUN_ID');
  });

  it.each([
    [[]],
    [['--branch', 'fix/a']],
    [['--merged', MERGED, '--branch', 'fix/a', '--repository', 'acme/app']],
    [['--summary', 'x']],
  ])('exits 2 on a usage error: %j', (args) => {
    const project = passedProject();
    const result = passed(project, args, { summary: false });
    expect(result.status).toBe(2);
    expect(result.stdout).toBe('');
    const usage = 'passed: use --branch <ref> --repository <owner/name>, or --merged <commit>';
    expect(result.stderr).toBe(`${usage}\n::error title=pipeline passed failed::${usage}\n`);
  });

  it('judges a gate by name, not a run by its conclusion', () => {
    expect(gateIsGreen(GREEN)).toBe(true);
    expect(gateIsGreen(CLOSED)).toBe(false);
    expect(gateIsGreen([{ name: 'gate', conclusion: 'success' }])).toBe(true);
    expect(gateIsGreen([{ name: 'pipeline / host', conclusion: 'success' }])).toBe(false);
    // covers unit: paperwork-pull-request-runs-one-job#4
    const planJob = (conclusion, steps) => ({ name: 'pipeline / plan', conclusion, ...(steps ? { steps } : {}) });
    expect(gateIsGreen([planJob('success', [{ name: 'gate', conclusion: 'success' }])])).toBe(true);
    expect(gateIsGreen([planJob('failure', [{ name: 'gate', conclusion: 'success' }])])).toBe(true);
    expect(gateIsGreen([{ name: 'plan', conclusion: 'success', steps: [{ name: 'gate', conclusion: 'success' }] }])).toBe(true);
    expect(gateIsGreen([planJob('success', [{ name: 'gate', conclusion: 'skipped' }])])).toBe(false);
    expect(gateIsGreen([planJob('success', [{ name: 'gate', conclusion: 'failure' }])])).toBe(false);
    expect(gateIsGreen([planJob('success')])).toBe(false);
    expect(gateIsGreen([{ name: 'pipeline / framework', conclusion: 'success', steps: [{ name: 'gate', conclusion: 'success' }] }])).toBe(false);
    expect(runsFromRepository([mine(1, HEAD, 'fork/app'), mine(2)], 'acme/app').map((run) => run.id)).toEqual([2]);
    expect(firstGreenRun([mine(1), mine(2)], (run) => ({ jobs: run.id === 2 ? GREEN : CLOSED })).run.id).toBe(2);
    expect(firstGreenRun([mine(1)], () => ({ error: 'boom' }))).toEqual({ error: 'boom' });
    expect(firstGreenRun([mine(1)], () => ({ error: 'refused', permission: 'actions: read' })))
      .toEqual({ error: 'refused', permission: 'actions: read' });
  });
});

describe('permissions', () => {
  const THREE = { actions: 'read', contents: 'read', 'pull-requests': 'read' };
  const caller = (job = {}, workflow = {}) => ({
    parsed: { name: 'P', on: 'push', ...workflow, jobs: { pipeline: { uses: './.github/workflows/tropis-pipeline.yml', ...job } } },
    path: '.github/workflows/p.yml',
  });
  const gapsOf = (...workflows) => permissionGaps(workflows);

  it('finds no gap where a job grants the three', () => {
    expect(gapsOf(caller({ permissions: THREE })).gaps).toEqual([]);
    expect(gapsOf(caller({ permissions: { actions: 'write', contents: 'write', 'pull-requests': 'write' } })).gaps).toEqual([]);
  });

  it('finds all three missing where none is stated', () => {
    expect(gapsOf(caller()).gaps).toEqual([
      { path: '.github/workflows/p.yml', job: 'pipeline', missing: ['actions', 'contents', 'pull-requests'], stated: false },
    ]);
  });

  it('finds the one a job leaves out', () => {
    const { gaps } = gapsOf(caller({ permissions: { contents: 'read', 'pull-requests': 'read' } }));
    expect(gaps).toEqual([{ path: '.github/workflows/p.yml', job: 'pipeline', missing: ['actions'], stated: true }]);
  });

  it('takes the workflow-level grant unless the job states its own', () => {
    expect(gapsOf(caller({}, { permissions: 'read-all' })).gaps).toEqual([]);
    expect(gapsOf(caller({ permissions: {} }, { permissions: 'read-all' })).gaps[0].missing)
      .toEqual(['actions', 'contents', 'pull-requests']);
  });

  it('counts a project-owned copy as the pipeline, and ignores other jobs', () => {
    const own = { path: 'w.yml', parsed: { jobs: {
      pipeline: { uses: './.github/workflows/project-pipeline.yml' },
      other: { uses: './.github/workflows/other.yml' },
      build: { 'runs-on': 'ubuntu-latest' },
    } } };
    const result = permissionGaps([own]);
    expect(result.callers).toBe(1);
    expect(result.gaps.map((gap) => gap.job)).toEqual(['pipeline']);
  });

  it('lists a file that did not parse', () => {
    expect(permissionGaps([{ path: 'bad.yml', parsed: undefined }])).toEqual({ unreadable: ['bad.yml'], callers: 0, gaps: [] });
  });

  describe('the command', () => {
    const run = (root, args = []) => runPipeline(root, ['permissions', ...args]);
    const callerText = readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8');
    const NO_PERMISSIONS = callerText.replace(/ {4}# What the pipeline's token[\s\S]*?pull-requests: (?:read|write)\n/, '');

    it('says there is no caller when there is no workflow directory', () => {
      const result = run(repository());
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('permissions: no workflow in .github/workflows calls the pipeline\n');
    });

    it('is satisfied by the caller template', () => {
      const root = repository();
      write(root, '.github/workflows/pipeline.yml', callerText);
      const result = run(root);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('permissions: every workflow that calls the pipeline grants what it reads\n');
    });

    it('names the workflow, the job and what to add where none is stated', () => {
      const root = repository();
      write(root, '.github/workflows/pipeline.yml', NO_PERMISSIONS);
      expect(NO_PERMISSIONS).not.toContain('permissions');
      const result = run(root);
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('permissions: .github/workflows/pipeline.yml, job pipeline, does not grant actions, contents, pull-requests.');
      expect(result.stdout).toContain('lacks actions: read.');
      expect(result.stdout).toContain('    permissions:\n      actions: read\n      contents: read\n      pull-requests: read\n');
    });

    it('reports a file that does not parse, without failing by itself', () => {
      const root = repository();
      write(root, '.github/workflows/pipeline.yml', callerText);
      write(root, '.github/workflows/broken.yml', 'a: [\n');
      const result = run(root);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('permissions: .github/workflows/broken.yml is not valid YAML, so it was not read\n');
    });

    it('takes no argument', () => {
      const result = run(repository(), ['x']);
      expect(result.status).toBe(2);
      expect(result.stderr).toBe('permissions: takes no arguments\n');
    });

    it('is in the command list, ahead of the install', () => {
      const out = runPipeline(repository(), ['commands']).stdout;
      expect(out).toContain('node .tropis/scripts/pipeline.mjs permissions\n');
      expect(out.indexOf('pipeline.mjs permissions')).toBeLessThan(out.indexOf('npm --prefix .tropis ci'));
    });
  });
});

describe('cancelled-create', () => {
  const run = (id, status, conclusion) => ({ id, status, conclusion });
  const created = (conclusion = 'success') => [{ name: 'pipeline / plan', conclusion: 'success' }, { name: 'pipeline / branch-create', conclusion }];
  const decide = (runs, jobs) => cancelledCreateDecision(runs, (r) => ({ jobs: jobs[r.id] ?? [] }));

  // covers unit: a-superseded-pull-request-run-is-cancelled#4
  it('walks back past cancelled runs to one that created the environment or finished, and answers yes when none did', () => {
    expect(decide([run(3, 'completed', 'success')], { 3: created() }).cancelled).toBe(false);
    expect(decide([run(3, 'completed', 'cancelled'), run(2, 'completed', 'success')], { 2: created() }).cancelled).toBe(false);
    expect(decide([run(3, 'completed', 'cancelled'), run(2, 'completed', 'success')], {}).cancelled).toBe(false);
    expect(decide([run(3, 'completed', 'cancelled'), run(2, 'completed', 'success')], { 2: created('skipped') }).cancelled).toBe(false);
    const cut = decide([run(3, 'completed', 'cancelled')], { 3: created('cancelled') });
    expect(cut.cancelled).toBe(true);
    expect(cut.line).toMatch(/^cancelled-create: /);
    expect(decide([run(3, 'in_progress', null)], { 3: created('cancelled') }).cancelled).toBe(true);
    expect(decide([run(3, 'in_progress', null), run(2, 'completed', 'success')], {}).cancelled).toBe(false);
    expect(decide([], {}).cancelled).toBe(true);
    expect(decide([run(3, 'completed', 'cancelled')], { 3: [{ name: 'branch-create', conclusion: 'success' }] }).cancelled).toBe(false);
    const named = decide([run(3, 'completed', 'cancelled'), run(2, 'completed', 'success')], {});
    expect(named.line).toContain('2');
    const refused = cancelledCreateDecision([run(3, 'completed', 'cancelled')], () => ({ error: 'no', permission: 'actions: read' }));
    expect(refused).toEqual({ error: 'no', permission: 'actions: read' });
  });

  // covers unit: ready-right-after-a-push-is-not-lost#1, ready-right-after-a-push-is-not-lost#4
  it('walks past a draft\'s skipped runs, so a push run that starts after the mark creates the environment', () => {
    // Opened as a draft with code (run 1), pushed to as a draft (run 2), then pushed to
    // and marked ready seconds apart: the ready run (4) is still going when the push's
    // run (5, excluded as the current run) asks.
    const skipped = [{ name: 'pipeline / plan', conclusion: 'skipped' }, { name: 'pipeline / branch-create', conclusion: 'skipped' }];
    const decided = decide([run(4, 'in_progress', null), run(2, 'completed', 'skipped'), run(1, 'completed', 'skipped')],
      { 2: skipped, 1: skipped });
    expect(decided.cancelled).toBe(true);
    expect(decided.line).toMatch(/^cancelled-create: /);
    expect(createDecision({
      branch: 'filled', action: 'synchronize', prose: false, proseBefore: false, cancelledCreate: decided.cancelled,
    })).toBe('run');
    // Past a draft's runs, a run that created the environment, or that ran and left it, still answers no.
    expect(decide([run(5, 'completed', 'skipped'), run(3, 'completed', 'success')], { 5: skipped, 3: created() }).cancelled).toBe(false);
    expect(decide([run(5, 'completed', 'skipped'), run(3, 'completed', 'success')], { 5: skipped }).cancelled).toBe(false);
  });

  // covers unit: a-superseded-pull-request-run-is-cancelled#4
  it('prints nothing and exits 0 outside GitHub Actions, and refuses missing options with status 2', () => {
    const root = repository();
    fillBranchSlot(root);
    commit(root, 'base');
    const outside = runPipeline(root, ['cancelled-create', '--branch', 'x', '--repository', 'o/r'], { env: { GITHUB_ACTIONS: '' } });
    expect(outside.status).toBe(0);
    expect(outside.stdout).toBe('');
    expect(outside.stderr).toMatch(/^cancelled-create: /);
    for (const args of [['--branch', 'x'], ['--repository', 'o/r'], ['--branch', 'x', '--repository'], ['--branch', 'x', '--repository', 'o/r', '--other', 'y']]) {
      const refused = runPipeline(root, ['cancelled-create', ...args], { env: { GITHUB_ACTIONS: '' } });
      expect([args, refused.status]).toEqual([args, 2]);
      expect(refused.stdout).toBe('');
    }
  });
});

// The summary line an end-to-end job writes when it kept evidence (FW-111).
const EVIDENCE_LINK = 'echo "[End-to-end evidence]($EVIDENCE_URL), kept for 7 days." >> "$GITHUB_STEP_SUMMARY"';

// A run step other than the two that restore installed packages (pipeline.mjs keep and
// the TROPIS_PACKAGES_READY line), which framework-checks-workflow.test.js checks.
// The last step of every job: clean-job.test.js holds it.
const CLEAN = 'node .tropis/scripts/pipeline.mjs clean';
// The step that installs packages runs none of a stage's own scripts: stage-secrets-check.test.js says where it stands.
const isInstall = (step) => String(step.run).includes('pipeline.mjs install ');
const isProjectRun = (step) => Boolean(step.run) && step.id !== 'keep' && !isInstall(step) && !String(step.run).includes('TROPIS_PACKAGES_READY');

describe('GitHub workflow', () => {
  // What a stage's condition says of the framework checks: they passed in the plan job,
  // or the plan skipped them. A skipped step's outcome is `skipped`, so that alone is
  // never enough.
  const FRAMEWORK_PASSED = "(needs.plan.outputs.framework-result == 'success' || needs.plan.outputs.framework == 'skipped')";

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#1, one-end-to-end-spec-runs-on-a-deployed-environment#2, one-end-to-end-spec-runs-on-a-deployed-environment#4, one-end-to-end-spec-runs-on-a-deployed-environment#5
  it('ships a one-test workflow with no concurrency group, no cache saved and no other stage', () => {
    const doc = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-one-test.yml'), 'utf8'));
    const inputs = doc.on.workflow_call.inputs;
    expect(inputs.file.required).toBe(true);
    expect(inputs.titles.required).toBe(false);
    expect(Object.keys(doc.jobs)).toEqual(['one-test']);
    const job = doc.jobs['one-test'];
    expect(doc.concurrency).toBeUndefined();
    expect(job.concurrency).toBeUndefined();
    expect(job.needs).toBeUndefined();
    const checkout = job.steps.find((step) => step.uses?.startsWith('actions/checkout@'));
    expect(checkout.with['fetch-depth']).toBe(0);
    expect(checkout.with.ref).toBeUndefined();
    const setup = job.steps.find((step) => step.uses?.startsWith('actions/setup-node@'));
    expect(setup.with.cache).toBeUndefined();
    const uses = job.steps.map((step) => step.uses ?? '');
    expect(uses.filter((u) => u.startsWith('actions/cache@') || u.startsWith('actions/cache/save@'))).toEqual([]);
    expect(uses.some((u) => u.startsWith('actions/cache/restore@'))).toBe(true);
    const pipelineSteps = job.steps.filter((step) => (step.run ?? '').includes('pipeline.mjs') && !isInstall(step));
    expect(pipelineSteps).toHaveLength(4);
    expect(pipelineSteps[3].run).toBe(CLEAN);
    expect(pipelineSteps[0].run).toContain('pipeline.mjs keep');
    expect(pipelineSteps[1].run).toContain('pipeline.mjs branch ready "$BRANCH" --file "$FILE"');
    expect(pipelineSteps[1].env.FILE).toBe('${{ inputs.file }}');
    expect(pipelineSteps[1].env.TITLES).toBe('${{ inputs.titles }}');
    expect(pipelineSteps[1].run).toMatch(/args=\(--summary "\$GITHUB_STEP_SUMMARY"\)\s+if \[ -n "\$TITLES" \]; then\s+args\+=\(--titles "\$TITLES"\)\s+fi\s+node [^\n]* "\$\{args\[@\]\}"/);
    expect(pipelineSteps[2].run).toContain('pipeline.mjs run end-to-end');
    const text = JSON.stringify(job);
    for (const other of ['run framework', 'run sanity', 'run unit', 'run integration', 'npm --prefix .tropis']) {
      expect([other, text.includes(other)]).toEqual([other, false]);
    }
    const test = pipelineSteps[2].run;
    expect(test).toContain('--branch "$BRANCH"');
    expect(test).toContain('--file "$FILE"');
    expect(test).toMatch(/if \[ -n "\$TITLES" \]; then\s+args\+=\(--titles "\$TITLES"\)/);
    expect(pipelineSteps[1].env.TROPIS_SECRETS).toBeDefined();
    expect(pipelineSteps[2].env.TROPIS_SECRETS).toBeDefined();
  });

  // covers unit: one-test-run-can-replace-a-projects-own#1
  it('keeps and links the one-test run\'s evidence with the steps the pipeline has, and says what it costs', () => {
    const evidence = (file, job) => {
      const { steps } = YAML.parse(readFileSync(join(blueprint, 'templates/github', file), 'utf8')).jobs[job];
      return steps.slice(steps.findIndex((step) => step.id === 'evidence'));
    };
    const kept = evidence('tropis-one-test.yml', 'one-test');
    expect(kept).toHaveLength(3);
    expect(kept).toEqual(evidence('tropis-pipeline.yml', 'end-to-end-deployed'));
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('It saves no cache, and keeps `end-to-end-evidence/` as a pipeline run does, which counts against the same storage');
  });

  // covers unit: one-test-run-refuses-titles-that-match-nothing#1
  it('shows the list script for Playwright in the operator guide, and names what it does not get', () => {
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8');
    expect(guide).toContain([
      '```bash',
      'set -euo pipefail',
      'npx playwright test "$TROPIS_TEST_FILE" --grep "${TROPIS_TEST_TITLES:-}" --no-deps --list --reporter=list | grep \'›\'',
      '```',
    ].join('\n'));
    expect(guide.replace(/\s+/g, ' ')).toContain('but not `TROPIS_ENVIRONMENT` or `TROPIS_BRANCH`');
  });

  // covers unit: one-test-run-can-replace-a-projects-own#3
  it('starts the closing job on the label the one-test run adds, for a draft too', () => {
    const { jobs } = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8'));
    expect(jobs['branch-remove'].if).toBe("${{ github.event.action == 'closed' && contains(github.event.pull_request.labels.*.name, 'tropis-environment') }}");
    expect(jobs['branch-remove'].needs).toBeUndefined();
  });

  // covers unit: one-test-run-can-replace-a-projects-own#5
  it('says nowhere to mark a draft ready before the one-test run', () => {
    for (const file of ['templates/README.md', 'framework/workflow.md']) {
      const text = readFileSync(join(blueprint, file), 'utf8').replace(/\s+/g, ' ');
      expect(text).toMatch(/run the one-test workflow[^.]*: it creates the environment/);
      expect(text).not.toMatch(/so (its|the) run creates the environment/);
      expect(text).not.toContain('carries no label');
    }
  });

  // covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#1, one-end-to-end-spec-runs-on-a-deployed-environment#6, one-test-run-can-replace-a-projects-own#4
  it('ships a caller started by hand that passes both inputs and says when GitHub offers it', () => {
    const source = readFileSync(join(blueprint, 'templates/one-test-caller.yml'), 'utf8');
    const doc = YAML.parse(source);
    expect(Object.keys(doc.on)).toEqual(['workflow_dispatch']);
    const inputs = doc.on.workflow_dispatch.inputs;
    expect(inputs.file.required).toBe(true);
    expect(inputs.titles.required).toBe(false);
    const jobs = Object.values(doc.jobs);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].uses).toBe('./.github/workflows/tropis-one-test.yml');
    expect(jobs[0].secrets).toBe('inherit');
    expect(jobs[0].with).toEqual({ file: '${{ inputs.file }}', titles: '${{ inputs.titles }}' });
    expect(jobs[0].permissions).toEqual({ contents: 'read', 'pull-requests': 'write' });
    expect(source).toContain('gh workflow run one-test.yml --ref <branch> -f file=<path>');
    expect(source.replace(/\s*\n#\s*/g, ' ')).toContain('only once its file is on the default branch');
  });

  // covers unit: deciding-and-framework-checks-share-one-job#1, a-superseded-pull-request-run-is-cancelled#3, draft-pull-request-takes-the-token-when-ready#2
  it('gives each stage its own job, and the four filled stages run side by side', () => {
    const pipelineDoc = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8'));
    const jobs = pipelineDoc.jobs;
    expect(Object.keys(jobs)).toEqual([
      'plan',
      'sanity',
      'unit',
      'integration',
      'end-to-end',
      'branch-create',
      'end-to-end-deployed',
      'end-to-end-main',
      'gate',
      'deploy',
      'branch-remove',
      'branch-sweep',
    ]);
    for (const stage of ['sanity', 'unit', 'integration', 'end-to-end']) {
      expect([stage, [].concat(jobs[stage].needs)]).toEqual([stage, ['plan']]);
    }
    expect(jobs.gate.needs).toEqual(['plan', 'sanity', 'unit', 'integration', 'end-to-end', 'end-to-end-deployed', 'end-to-end-main']);
    for (const [id, job] of Object.entries(jobs)) {
      expect([id, JSON.stringify(job).includes('needs.framework')]).toEqual([id, false]);
    }
    // Last but for the step that cleans a self-hosted runner: clean-job.test.js holds that one.
    const hostStep = jobs.plan.steps.at(-2);
    expect(hostStep.name).toBe('host');
    expect(String(hostStep.if)).toContain('!cancelled()');
    expect(hostStep.run).toBe('node .tropis/scripts/pipeline.mjs host --summary "$GITHUB_STEP_SUMMARY"');
    expect(hostStep.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(hostStep['continue-on-error']).toBeUndefined();
    expect(jobs.plan.steps.findIndex((step) => step.id === 'plan'))
      .toBeLessThan(jobs.plan.steps.indexOf(hostStep));
    expect(String(jobs.plan.if)).toContain("github.event.action != 'closed'");
    for (const [id, job] of Object.entries(jobs)) {
      if (id !== 'plan') expect(JSON.stringify(job)).not.toContain('pipeline.mjs host');
    }
    expect(String(jobs.gate.if)).toContain('always()');
    expect(String(jobs.gate.if).startsWith('${{ always() &&')).toBe(true);
    expect(String(jobs.gate.if)).toContain("github.event.action != 'closed'");
    expect([].concat(jobs.deploy.needs)).toEqual(['plan', 'gate', 'branch-create']);
    expect(String(jobs.deploy.if)).toContain('!cancelled()');
    expect(String(jobs.deploy.if)).not.toContain('always()');
    expect(String(jobs.deploy.if)).toContain("needs.gate.outputs.deploy == 'run'");
    expect(String(jobs.deploy.if)).toContain("needs.branch-create.result != 'failure'");
    const group = "tropis-env-${{ github.repository }}-${{ github.event.pull_request.head.ref || 'shared' }}";
    for (const id of ['branch-create', 'end-to-end-deployed', 'deploy', 'branch-remove']) {
      expect(jobs[id].concurrency.group).toBe(group);
      expect(jobs[id].concurrency['cancel-in-progress']).toBe(false);
      expect(JSON.stringify(jobs[id])).toContain('TROPIS_SECRETS');
    }
    const caller = YAML.parse(readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8'));
    expect(caller.on.pull_request.types).toEqual(['opened', 'synchronize', 'reopened', 'ready_for_review', 'closed']);
    expect(caller.on.push.branches).toEqual(['main']);
    expect(caller.jobs.pipeline.permissions['pull-requests']).toBe('write');
    expect(readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8'))
      .toContain('closed is what removes a branch\'s environment');
    for (const stage of STAGES) {
      const text = stage === 'framework' ? JSON.stringify(jobs.plan) : JSON.stringify(jobs[stage]);
      expect(text).toContain(`run ${stage}`);
    }
    const planRun = String(jobs.plan.steps.find((step) => step.id === 'plan').run);
    expect(planRun).not.toContain('--closed');
    expect(planRun).not.toContain('--no-check');
    expect(planRun).not.toContain('for script in');
    expect(planRun).toContain('environment=$(node .tropis/scripts/pipeline.mjs environment "$HEAD_REF")');
    expect(planRun).toContain('--action "$ACTION"');
    expect(planRun).toContain('--before "$PUSH_BEFORE"');
    expect(planRun).toContain('pr_args=()');
    expect(planRun).toContain('"${pr_args[@]}"');
    expect(jobs.plan.outputs.prose).toBe('${{ steps.plan.outputs.prose }}');
    expect(jobs.plan.outputs.create).toBe('${{ steps.plan.outputs.create }}');
    const create = String(jobs['branch-create'].if);
    expect(create).toContain("needs.plan.outputs.create == 'run'");
    expect(create).not.toContain("github.event.action == 'opened'");
    const createStep = jobs['branch-create'].steps.find(isProjectRun);
    expect(createStep.run).toBe('node .tropis/scripts/pipeline.mjs branch create "$HEAD_REF" --if-open "$PR_NUMBER"');
    expect(createStep.env.PR_NUMBER).toBe('${{ github.event.pull_request.number }}');
    expect(createStep.env.GH_TOKEN).toBe('${{ github.token }}');
  });

  it('starts only branch-remove on a closing pull request, and it decides and removes on its own', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const remove = jobs['branch-remove'];
    expect(remove.needs).toBeUndefined();
    expect(remove.if).toBe(
      "${{ github.event.action == 'closed' && contains(github.event.pull_request.labels.*.name, 'tropis-environment') }}",
    );
    // The label comes from the script, not from a workflow step.
    const createStep = jobs['branch-create'].steps.find((step) => String(step.run).includes('branch create'));
    expect(createStep.run).toBe('node .tropis/scripts/pipeline.mjs branch create "$HEAD_REF" --if-open "$PR_NUMBER"');
    expect(jobs['branch-create'].steps.some((step) => /labels|label /.test(String(step.run)))).toBe(false);
    const planStep = remove.steps.find((step) => step.id === 'plan');
    expect(planStep.run).toContain('git fetch --no-tags --quiet origin "$PR_HEAD" || true');
    expect(planStep.run).toContain('plan --closed --base "$PR_BASE" --head "$PR_HEAD" >> "$GITHUB_OUTPUT"');
    expect(planStep.env).toEqual({
      PR_BASE: '${{ github.event.pull_request.base.sha }}',
      PR_HEAD: '${{ github.event.pull_request.head.sha }}',
    });
    expect(remove.steps[0].with['fetch-depth']).toBe(0);
    const removeStep = remove.steps.find((step) => String(step.run).includes('branch remove'));
    expect(removeStep.if).toBe("steps.plan.outputs.branch == 'filled' && steps.plan.outputs.prose != 'yes'");
    expect(removeStep.run).toBe('node .tropis/scripts/pipeline.mjs branch remove "$HEAD_REF" --summary "$GITHUB_STEP_SUMMARY"');
    expect(remove.steps.indexOf(planStep)).toBeLessThan(remove.steps.indexOf(removeStep));
    // A job runs after a skipped one under !cancelled(), so each job but branch-remove
    // must carry a condition that is false when the plan job did not run.
    const falseWithoutPlan = [
      "github.event.action != 'closed'",
      FRAMEWORK_PASSED,
      "needs.gate.outputs.deploy == 'run'",
    ];
    for (const [id, job] of Object.entries(jobs)) {
      if (id === 'branch-remove' || id === 'branch-sweep') continue;
      const condition = String(job.if ?? '');
      const held = falseWithoutPlan.some((part) => condition.includes(part))
        || /needs\.plan\.outputs\.[\w-]+ == '[^']+'/.test(condition);
      expect([id, held]).toEqual([id, true]);
    }
  });

  /**
   * Whether a job's `if` holds for an event. Knows only the parts these conditions
   * use: github.event_name, github.event.action, github.event.pull_request.draft
   * (from `draft`), always(), !cancelled(), needs.plan.outputs.<name> (from
   * `outputs`), ==, !=, && and ||.
   */
  function holds(condition, event, action = '', outputs = {}, labels = [], draft = false) {
    const expression = String(condition).replace(/^\$\{\{\s*|\s*\}\}$/g, '')
      .replace(/contains\(github\.event\.pull_request\.labels\.\*\.name, '([\w-]+)'\)/g,
        (_, name) => JSON.stringify(labels.includes(name)))
      .replaceAll('github.event.pull_request.draft', JSON.stringify(draft))
      .replaceAll('github.event_name', JSON.stringify(event))
      .replaceAll('github.event.action', JSON.stringify(action))
      .replaceAll('always()', 'true')
      .replaceAll('!cancelled()', 'true')
      .replace(/needs\.plan\.outputs\.([\w-]+)/g, (_, name) => JSON.stringify(outputs[name] ?? ''))
      .replaceAll('!=', '!==')
      .replaceAll('==', '===')
      .replaceAll('!===', '!==');
    expect(expression).toMatch(/^[\s"'\w()|&!=]*$/);
    return Function(`return (${expression});`)();
  }

  it('the closing job starts only for a pull request labelled tropis-environment', () => {
    const remove = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs['branch-remove'];
    expect(remove.if).toContain("github.event.action == 'closed'");
    expect(remove.if).toContain(`contains(github.event.pull_request.labels.*.name, '${ENVIRONMENT_LABEL}')`);
    expect(holds(remove.if, 'pull_request', 'closed', {}, [ENVIRONMENT_LABEL])).toBe(true);
    expect(holds(remove.if, 'pull_request', 'closed', {}, ['bug'])).toBe(false);
    expect(holds(remove.if, 'pull_request', 'closed')).toBe(false);
    expect(holds(remove.if, 'pull_request', 'opened', {}, [ENVIRONMENT_LABEL])).toBe(false);
  });

  const OPEN_ACTIONS = ['opened', 'synchronize', 'reopened', 'ready_for_review'];

  // covers unit: deciding-and-framework-checks-share-one-job#1, paperwork-pull-request-runs-one-job#1, shipping-an-item-closes-its-issues#4, item-ships-only-with-every-criterion-covered#1
  it('runs the framework checks in the plan job, between the plan and host steps', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    expect(jobs.framework).toBeUndefined();
    const steps = jobs.plan.steps;
    const kinds = steps.map((step) => step.id ?? step.name ?? String(step.uses).replace(/@.*$/, ''));
    // keep, kept and the unnamed TROPIS_PACKAGES_READY step restore installed packages:
    // framework-checks-workflow.test.js holds them.
    // runner warns when TROPIS_RUNS_ON is ignored: runner-choice.test.js holds it.
    expect(kinds).toEqual(['actions/checkout', 'sweep', 'actions/setup-node', 'plan', 'keep', 'kept', 'undefined', 'framework', 'issues', 'criteria', 'item', 'gate', 'runner', 'host', 'clean']);
    expect(steps[0].with['fetch-depth']).toBe(0);
    const framework = steps.find((step) => step.id === 'framework');
    expect(framework.if).toBe("${{ steps.plan.outputs.framework == 'run' }}");
    expect(framework.run).toBe('npm --prefix .tropis ci\nnode .tropis/scripts/pipeline.mjs run framework --output "$GITHUB_OUTPUT"\n');
    expect(framework['continue-on-error']).toBeUndefined();
    const env = framework.env ?? {};
    expect(env.TROPIS_SECRETS).toBeUndefined();
    expect(env.GH_TOKEN).toBeUndefined();
    expect(jobs.plan.outputs.framework).toBe('${{ steps.plan.outputs.framework }}');
    expect(jobs.plan.outputs['framework-result']).toBe("${{ (steps.issues.outcome == 'failure' || steps.criteria.outcome == 'failure' || steps.item.outcome == 'failure') && 'failure' || steps.framework.outcome }}");
    const host = steps.at(-2);
    expect(host.name).toBe('host');
    expect(host.if).toBe('${{ !cancelled() }}');
  });

  // covers unit: code-stages-run-before-the-review-record#1, code-stages-run-before-the-review-record#2
  it('carries the plans with no review record from the framework step to both gate steps', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    expect(jobs.plan.outputs['review-record']).toBe('${{ steps.framework.outputs.review-record }}');
    const own = jobs.plan.steps.find((s) => s.id === 'gate');
    expect(own.if).toContain("steps.framework.outputs.review-record == ''");
    expect(own.env.REVIEW_RECORD).toBe('${{ steps.framework.outputs.review-record }}');
    expect(String(own.run)).toContain('"review-record=$REVIEW_RECORD"');
    const job = jobs.gate.steps.find((s) => s.id === 'gate');
    expect(job.env.REVIEW_RECORD).toBe('${{ needs.plan.outputs.review-record }}');
    expect(String(job.run)).toContain('"review-record=$REVIEW_RECORD"');
  });

  // covers unit: paperwork-pull-request-runs-one-job#1
  it('decides the gate in the plan job when the plan starts no stage job', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const step = jobs.plan.steps.find((s) => s.id === 'gate');
    expect(step.name).toBe('gate');
    expect(step.if).toContain("steps.framework.outcome != 'failure'");
    expect(step.if).toContain("steps.issues.outcome != 'failure'");
    expect(step.if).toContain("steps.criteria.outcome != 'failure'");
    expect(step.if).toContain("steps.item.outcome != 'failure'");
    for (const stage of ['sanity', 'unit', 'integration', 'end-to-end']) {
      expect(step.if).toContain(`steps.plan.outputs.${stage} != 'run'`);
    }
    expect(step.if).toContain("steps.plan.outputs.end-to-end-on != 'environment'");
    expect(step.env.FRAMEWORK).toBe("${{ (steps.issues.outcome == 'failure' || steps.criteria.outcome == 'failure' || steps.item.outcome == 'failure') && 'failure' || steps.framework.outcome }}");
    const run = String(step.run);
    expect(run).toContain('"framework=$FRAMEWORK"');
    for (const stage of ['sanity', 'unit', 'integration', 'end-to-end', 'end-to-end-deployed']) {
      expect(run).toContain(`"${stage}=skipped"`);
    }
    const writes = run.split('\n').filter((line) => line.includes('gated=yes'));
    expect(writes).toHaveLength(1);
    expect(run.indexOf('deploy=run')).toBeLessThan(run.indexOf('gated=yes'));
    expect(run).toMatch(/if \[ "\$decision" != "deploy=run" \]; then\n\s+echo "gated=yes" >> "\$GITHUB_OUTPUT"\n\s*fi/);
    expect(jobs.plan.outputs.gated).toBe('${{ steps.gate.outputs.gated }}');
  });

  // covers unit: item-ships-only-with-every-criterion-covered#1
  it('checks the criteria of the items a pull request ships after the framework checks, on a pull request only', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const step = jobs.plan.steps.find((s) => s.id === 'criteria');
    expect(step.if).toBe("${{ github.event_name == 'pull_request' && steps.framework.outcome == 'success' }}");
    expect(step.run).toBe('node .tropis/scripts/criteria-covered.mjs check --base "$PR_BASE" --head "$PR_HEAD"');
    expect(step.env).toEqual({
      PR_BASE: '${{ github.event.pull_request.base.sha }}',
      PR_HEAD: '${{ github.event.pull_request.head.sha }}',
    });
    expect(step['continue-on-error']).toBeUndefined();
  });

  // covers unit: requested-work-has-a-backlog-item#4
  it('checks that a pull request names its backlog item after the framework checks, on a pull request only', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const step = jobs.plan.steps.find((s) => s.id === 'item');
    expect(step.if).toBe("${{ github.event_name == 'pull_request' && steps.framework.outcome == 'success' }}");
    expect(step.run).toBe('node .tropis/scripts/backlog-item-named.mjs check --base "$PR_BASE" --head "$PR_HEAD" --pull-request "$PR_NUMBER" --summary "$GITHUB_STEP_SUMMARY"');
    expect(step.env).toEqual({
      GH_TOKEN: '${{ github.token }}',
      PR_BASE: '${{ github.event.pull_request.base.sha }}',
      PR_HEAD: '${{ github.event.pull_request.head.sha }}',
      PR_NUMBER: '${{ github.event.pull_request.number }}',
    });
    expect(step['continue-on-error']).toBeUndefined();
  });

  // covers unit: shipping-an-item-closes-its-issues#4
  it('checks the issues a pull request closes after the framework checks, on a pull request only', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const step = jobs.plan.steps.find((s) => s.id === 'issues');
    expect(step.if).toBe("${{ github.event_name == 'pull_request' && steps.framework.outcome == 'success' }}");
    expect(step.run).toBe('node .tropis/scripts/closing-issues.mjs check --base "$PR_BASE" --head "$PR_HEAD" --pull-request "$PR_NUMBER"');
    expect(step.env).toEqual({
      GH_TOKEN: '${{ github.token }}',
      PR_BASE: '${{ github.event.pull_request.base.sha }}',
      PR_HEAD: '${{ github.event.pull_request.head.sha }}',
      PR_NUMBER: '${{ github.event.pull_request.number }}',
    });
    expect(step['continue-on-error']).toBeUndefined();
  });

  // covers unit: paperwork-pull-request-runs-one-job#2, paperwork-pull-request-runs-one-job#3
  it('skips the gate job only when the plan job wrote gated=yes', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const events = [['push', ''], ...OPEN_ACTIONS.map((action) => ['pull_request', action])];
    for (const [event, action] of events) {
      expect([event, action, holds(jobs.gate.if, event, action, { gated: 'yes' })]).toEqual([event, action, false]);
      for (const gated of ['', 'no', 'YES']) {
        expect([event, action, gated, holds(jobs.gate.if, event, action, { gated })]).toEqual([event, action, gated, true]);
      }
      expect([event, action, holds(jobs.gate.if, event, action)]).toEqual([event, action, true]);
    }
  });

  // covers unit: paperwork-pull-request-runs-one-job#1, paperwork-pull-request-runs-one-job#3
  it('runs the plan job\'s own gate step: gated=yes only from a passing gate that deploys nothing', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const text = String(jobs.plan.steps.find((s) => s.id === 'gate').run);
    const quiet = { sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' };
    const cases = [
      { name: 'push, nothing to deploy', event: 'push', plan: { framework: 'run', ...quiet, deploy: 'skipped', branch: 'empty' }, framework: 'success', status: 0, gated: true },
      { name: 'push that deploys', event: 'push', plan: { framework: 'run', ...quiet, deploy: 'run', branch: 'empty' }, framework: 'success', status: 0, gated: false },
      { name: 'pull request, nothing to deploy', event: 'pull_request', plan: { framework: 'run', ...quiet, deploy: 'skipped', branch: 'filled' }, framework: 'success', status: 0, gated: true },
      { name: 'pull request with a branch deploy', event: 'pull_request', plan: { framework: 'run', ...quiet, deploy: 'empty', branch: 'filled' }, framework: 'success', status: 0, gated: false },
      { name: 'failed framework checks', event: 'push', plan: { framework: 'run', ...quiet, deploy: 'skipped', branch: 'empty' }, framework: 'failure', status: 1, gated: false },
    ];
    for (const item of cases) {
      const root = mkdtempSync(join(tmpdir(), 'tropis-gate-step-'));
      temps.push(root);
      mkdirSync(join(root, '.tropis'));
      symlinkSync(join(blueprint, 'scripts'), join(root, '.tropis/scripts'));
      const output = join(root, 'output');
      const summary = join(root, 'summary.md');
      writeFileSync(output, '');
      const result = spawnSync('bash', ['-e', '-c', text], {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env,
          EVENT_NAME: item.event,
          BRANCH: item.plan.branch,
          FRAMEWORK: item.framework,
          PLAN_LINES: `${Object.entries(item.plan).map(([key, value]) => `${key}=${value}`).join('\n')}\n`,
          GITHUB_OUTPUT: output,
          GITHUB_STEP_SUMMARY: summary,
        },
      });
      expect([item.name, result.status === 0 ? 0 : 1, result.stderr]).toEqual([item.name, item.status, result.stderr]);
      expect([item.name, /^gated=yes$/m.test(readFileSync(output, 'utf8'))]).toEqual([item.name, item.gated]);
      expect(readFileSync(output, 'utf8')).not.toMatch(/gated=(?!yes$)/m);
    }
  });

  // covers unit: deciding-and-framework-checks-share-one-job#1, deciding-and-framework-checks-share-one-job#3
  it('starts a stage only when the framework checks passed, or the plan skipped them', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const cases = [
      [{ framework: 'run', 'framework-result': 'success' }, true],
      [{ framework: 'skipped', 'framework-result': 'skipped' }, true],
      [{ framework: 'run', 'framework-result': 'failure' }, false],
      [{ framework: 'run', 'framework-result': 'skipped' }, false],
      [{ framework: 'run', 'framework-result': '' }, false],
    ];
    for (const stage of ['sanity', 'unit', 'integration', 'end-to-end']) {
      for (const [outputs, expected] of cases) {
        for (const event of ['push', 'pull_request']) {
          const held = holds(jobs[stage].if, event, event === 'push' ? '' : 'synchronize', { ...outputs, [stage]: 'run' });
          expect([stage, event, outputs, held]).toEqual([stage, event, outputs, expected]);
        }
      }
      expect([stage, holds(jobs[stage].if, 'push', '', { framework: 'run', 'framework-result': 'success', [stage]: 'skipped' })])
        .toEqual([stage, false]);
    }
    expect(String(jobs['end-to-end-deployed'].if)).toContain(FRAMEWORK_PASSED);
  });

  // covers unit: deciding-and-framework-checks-share-one-job#2, deciding-and-framework-checks-share-one-job#3
  it('the gate reads the framework checks\' outcome from the plan job', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const step = jobs.gate.steps.find((s) => s.id === 'gate');
    expect(step.env.FRAMEWORK).toBe('${{ needs.plan.outputs.framework-result }}');
    expect(String(step.run)).toContain('"framework=$FRAMEWORK"');
  });

  // covers unit: pipeline-runs-when-a-pull-request-is-ready#1
  it('starts no job on a draft pull request, and runs once it is marked ready', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    for (const id of ['plan', 'gate']) {
      for (const action of ['opened', 'synchronize', 'reopened']) {
        expect([id, action, 'draft', holds(jobs[id].if, 'pull_request', action, {}, [], true)]).toEqual([id, action, 'draft', false]);
        expect([id, action, 'ready', holds(jobs[id].if, 'pull_request', action, {}, [], false)]).toEqual([id, action, 'ready', true]);
      }
      expect([id, 'ready_for_review', holds(jobs[id].if, 'pull_request', 'ready_for_review', {}, [], false)]).toEqual([id, 'ready_for_review', true]);
      expect([id, 'push', holds(jobs[id].if, 'push', '', {}, [], false)]).toEqual([id, 'push', true]);
    }
    expect(String(jobs['branch-remove'].if)).not.toContain('draft');
    for (const [id, job] of Object.entries(jobs)) {
      if (id === 'plan' || id === 'gate') continue;
      expect([id, String(job.if ?? '').includes('pull_request.draft')]).toEqual([id, false]);
    }
  });

  it('runs plan and gate only for a push or an open pull request\'s event', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    for (const id of ['plan', 'gate']) {
      expect([id, 'push', holds(jobs[id].if, 'push')]).toEqual([id, 'push', true]);
      for (const action of OPEN_ACTIONS) {
        expect([id, action, holds(jobs[id].if, 'pull_request', action)]).toEqual([id, action, true]);
      }
      expect([id, 'closed', holds(jobs[id].if, 'pull_request', 'closed')]).toEqual([id, 'closed', false]);
      for (const event of ['schedule', 'workflow_dispatch']) {
        expect([id, event, holds(jobs[id].if, event)]).toEqual([id, event, false]);
      }
    }
  });

  // covers unit: sweep-starts-no-job-without-a-branch-slot#2, sweep-starts-no-job-without-a-branch-slot#3, sweep-starts-no-job-without-a-branch-slot#4
  it('sweeps on a push that has list.sh, daily and by hand, apart from any pull request, and a failed sweep on a push leaves the run green', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const sweep = jobs['branch-sweep'];
    expect(sweep).toBeDefined();
    expect(sweep.needs).toBe('plan');
    expect(String(sweep.if)).toMatch(/^\$\{\{ !cancelled\(\) && /);
    expect(holds(sweep.if, 'push', '', { sweep: 'run' })).toBe(true);
    expect(holds(sweep.if, 'push', '', { sweep: 'skipped' })).toBe(false);
    expect(holds(sweep.if, 'push', '', {})).toBe(false);
    for (const event of ['schedule', 'workflow_dispatch']) {
      expect([event, holds(sweep.if, event, '', {})]).toEqual([event, true]);
      expect([event, holds(sweep.if, event, '', { sweep: 'skipped' })]).toEqual([event, true]);
    }
    for (const action of [...OPEN_ACTIONS, 'closed']) {
      expect([action, holds(sweep.if, 'pull_request', action, { sweep: 'run' })]).toEqual([action, false]);
    }
    expect(sweep['continue-on-error']).toBe("${{ github.event_name == 'push' }}");
    expect(holds(sweep['continue-on-error'], 'push')).toBe(true);
    expect(holds(sweep['continue-on-error'], 'schedule')).toBe(false);
    expect(sweep.concurrency.group).toBe('tropis-branch-sweep-${{ github.repository }}');
    expect(sweep.concurrency['cancel-in-progress']).toBe(false);
    expect(sweep.steps.slice(0, 2)).toEqual(jobs['branch-remove'].steps.slice(0, 2));
    const step = sweep.steps.find((s) => String(s.run).includes('branch sweep'));
    expect(step.run).toBe('node .tropis/scripts/pipeline.mjs branch sweep --summary "$GITHUB_STEP_SUMMARY"');
    expect(step.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(step.env.TROPIS_SECRETS).toBe('${{ toJSON(secrets) }}');
    expect(Object.keys(jobs).indexOf('branch-sweep')).toBe(Object.keys(jobs).indexOf('branch-remove') + 1);
  });

  // covers unit: sweep-starts-no-job-without-a-branch-slot#1
  it('the plan job reports whether a push may sweep, from whether pipeline/branch/list.sh exists', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    expect(jobs.plan.outputs.sweep).toBe('${{ steps.sweep.outputs.sweep }}');
    const steps = jobs.plan.steps;
    const step = steps.find((s) => s.id === 'sweep');
    expect(step).toBeDefined();
    expect(step.if).toBeUndefined();
    expect(steps.indexOf(step)).toBeLessThan(steps.indexOf(steps.find((s) => s.id === 'plan')));
    for (const [withList, expected] of [[true, 'sweep=run\n'], [false, 'sweep=skipped\n']]) {
      const dir = mkdtempSync(join(tmpdir(), 'tropis-sweep-'));
      try {
        if (withList) {
          mkdirSync(join(dir, 'pipeline/branch'), { recursive: true });
          writeFileSync(join(dir, 'pipeline/branch/list.sh'), 'echo x\n');
        }
        const out = join(dir, 'github-output');
        writeFileSync(out, '');
        const result = spawnSync('bash', ['-c', step.run], { cwd: dir, env: { ...process.env, GITHUB_OUTPUT: out }, encoding: 'utf8' });
        expect([withList, result.status]).toEqual([withList, 0]);
        expect([withList, readFileSync(out, 'utf8')]).toEqual([withList, expected]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  // covers unit: branch-environment-net-cannot-fail-silently#2
  it('the plan job says on the summary and as a warning that a filled slot without list.sh sweeps nothing', () => {
    const step = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8'))
      .jobs.plan.steps.find((s) => s.id === 'sweep');
    expect(step.run).toContain(NO_LIST_PARAGRAPH);
    const cases = [
      ['filled without list.sh', [...BRANCH_SCRIPTS], 'sweep=skipped\n', true],
      ['filled with list.sh', [...BRANCH_SCRIPTS, 'list.sh'], 'sweep=run\n', false],
      ['no slot', [], 'sweep=skipped\n', false],
    ];
    for (const [label, scripts, expected, warns] of cases) {
      const dir = mkdtempSync(join(tmpdir(), 'tropis-sweep-'));
      try {
        for (const name of scripts) write(dir, `pipeline/branch/${name}`, 'exit 0\n');
        const out = join(dir, 'github-output');
        const summary = join(dir, 'summary.md');
        writeFileSync(out, '');
        writeFileSync(summary, '');
        const result = spawnSync('bash', ['-c', step.run], {
          cwd: dir, env: { ...process.env, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: summary }, encoding: 'utf8',
        });
        expect([label, result.status]).toEqual([label, 0]);
        expect([label, readFileSync(out, 'utf8')]).toEqual([label, expected]);
        expect([label, readFileSync(summary, 'utf8')]).toEqual([label, warns ? `${NO_LIST_PARAGRAPH}\n\n` : '']);
        expect([label, result.stdout]).toEqual([label, warns ? `::warning::${NO_LIST_PARAGRAPH.replaceAll('**', '')}\n` : '']);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
    const withoutSummary = mkdtempSync(join(tmpdir(), 'tropis-sweep-'));
    try {
      for (const name of BRANCH_SCRIPTS) write(withoutSummary, `pipeline/branch/${name}`, 'exit 0\n');
      const out = join(withoutSummary, 'github-output');
      const env = { ...process.env, GITHUB_OUTPUT: out };
      delete env.GITHUB_STEP_SUMMARY;
      const result = spawnSync('bash', ['-c', step.run], { cwd: withoutSummary, env, encoding: 'utf8' });
      expect(result.status).toBe(0);
    } finally {
      rmSync(withoutSummary, { recursive: true, force: true });
    }
  });

  // covers unit: draft-pull-request-takes-the-token-when-ready#2
  it('the caller starts the pipeline daily and by hand, besides a push and a pull request', () => {
    const caller = YAML.parse(readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8'));
    expect(caller.on.push.branches).toEqual(['main']);
    expect(caller.on.pull_request.types).toEqual(['opened', 'synchronize', 'reopened', 'ready_for_review', 'closed']);
    const own = YAML.parse(readFileSync(join(blueprint, '.github/workflows/pipeline.yml'), 'utf8'));
    expect(own.on.pull_request.types).toContain('ready_for_review');
    expect(caller.on.schedule).toHaveLength(1);
    expect(caller.on.schedule[0].cron).toMatch(/^\S+ \S+ \* \* \*$/);
    expect(Object.keys(caller.on)).toContain('workflow_dispatch');
  });

  const CANCEL_GROUP = "${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' && format('pull-request-{0}', github.event.pull_request.number) || github.run_id }}";
  const CANCEL_IN_PROGRESS = "${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' }}";

  // covers unit: a-superseded-pull-request-run-is-cancelled#1, a-superseded-pull-request-run-is-cancelled#2
  it('the caller cancels a pull request\'s run in progress on a push to it, and no other run', () => {
    const caller = YAML.parse(readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8'));
    const { concurrency } = caller;
    expect(concurrency).toBeDefined();
    expect(concurrency.group).toBe(CANCEL_GROUP);
    expect(concurrency['cancel-in-progress']).toBe(CANCEL_IN_PROGRESS);
    // holds() cannot evaluate format() or || between strings, so the group is checked by its text.
    const [synchronizeBranch, fallback] = concurrency.group.split(' || ');
    expect(synchronizeBranch).toContain("github.event.action == 'synchronize'");
    expect(synchronizeBranch).toContain('github.event.pull_request.number');
    expect(fallback).toBe('github.run_id }}');
    expect(holds(concurrency['cancel-in-progress'], 'pull_request', 'synchronize')).toBe(true);
    for (const action of ['opened', 'reopened', 'closed']) {
      expect([action, holds(concurrency['cancel-in-progress'], 'pull_request', action)]).toEqual([action, false]);
    }
    for (const event of ['push', 'schedule', 'workflow_dispatch']) {
      expect([event, holds(concurrency['cancel-in-progress'], event)]).toEqual([event, false]);
    }
    const own = YAML.parse(readFileSync(join(blueprint, '.github/workflows/pipeline.yml'), 'utf8'));
    expect(own.concurrency).toEqual(concurrency);
  });

  // covers unit: a-superseded-pull-request-run-is-cancelled#5
  it('the caller says beside the cancel how to turn it off, and points at the rule on a suite\'s record', () => {
    const text = readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8');
    expect(text).toContain('delete this block');
    expect(text).toContain('keeps its record of what it wrote off the runner');
    // The rule wraps its bold lead across two lines.
    expect(readFileSync(join(blueprint, 'rules/tests.md'), 'utf8').replace(/\s+/g, ' '))
      .toContain('**A suite that writes to shared services keeps its record of what it wrote off the runner.**');
  });

  // covers unit: a-superseded-pull-request-run-is-cancelled#4
  it('the plan step asks whether a cancel cut the creation short only on a push, and passes the flag on yes', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const planRun = String(jobs.plan.steps.find((step) => step.id === 'plan').run);
    const open = planRun.indexOf('if [ "$ACTION" = "synchronize" ]; then');
    expect(open).toBeGreaterThan(-1);
    const indent = planRun.slice(planRun.lastIndexOf('\n', open) + 1, open);
    const close = planRun.indexOf(`\n${indent}fi\n`, open);
    const call = planRun.indexOf('node .tropis/scripts/pipeline.mjs cancelled-create --branch "$HEAD_REF" --repository "$HEAD_REPO" --summary "$GITHUB_STEP_SUMMARY"');
    const flag = planRun.indexOf('pr_args+=(--cancelled-create)');
    expect(close).toBeGreaterThan(open);
    for (const [name, at] of [['call', call], ['flag', flag]]) {
      expect([name, at > open && at < close]).toEqual([name, true]);
    }
  });

  it('reads the plan under !cancelled(), and starts no job for a stage the plan does not run', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    for (const [id, job] of Object.entries(jobs)) {
      if (![].concat(job.needs ?? []).includes('plan')) continue;
      const condition = String(job.if ?? '');
      expect([id, condition.includes('!cancelled()') || condition.includes('always()')]).toEqual([id, true]);
    }
    for (const stage of ['sanity', 'unit', 'integration', 'end-to-end']) {
      const condition = String(jobs[stage].if);
      expect(condition).toContain(FRAMEWORK_PASSED);
      expect(condition).toContain(`needs.plan.outputs.${stage} == 'run'`);
    }
  });

  it('declares token permissions only on the jobs that ask GitHub, and the caller grants them', () => {
    const template = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8'));
    expect(template.permissions).toBeUndefined();
    expect(template.jobs.plan.permissions).toEqual({ actions: 'read', contents: 'read', 'pull-requests': 'read' });
    for (const [id, job] of Object.entries(template.jobs)) {
      if (id !== 'plan') expect([id, job.permissions]).toEqual([id, undefined]);
    }
    const text = readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8');
    const granted = YAML.parse(text).jobs.pipeline.permissions;
    for (const id of ['plan']) {
      for (const [name, level] of Object.entries(template.jobs[id].permissions)) {
        expect([id, name, ['read', 'write'].includes(granted[name]) && (level === 'read' || granted[name] === 'write')])
          .toEqual([id, name, true]);
      }
    }
    expect(permissionGaps([{ path: 'caller.yml', parsed: YAML.parse(text) }]).gaps).toEqual([]);
    // This repository's own caller leaves out the daily and by-hand triggers: it has no
    // pipeline/branch/, so there is no environment for a sweep to remove.
    const withoutSweepTriggers = (t) => t.replace(/ {2}# A daily sweep[\s\S]*?\n {2}workflow_dispatch:\n/, '');
    expect(withoutSweepTriggers(text)).not.toBe(text);
    // Nor does it grant the label's write, or say why: it creates no environment to label.
    const asInstalled = (t) => withoutSweepTriggers(t)
      .replace(/ The pull request write is for the label[^\n]*\n\s*# create puts[^\n]*\n\s*# removes the environment\./, '')
      .replace('pull-requests: write', 'pull-requests: read');
    expect(asInstalled(text)).not.toBe(withoutSweepTriggers(text));
    expect(withoutSweepTriggers(readFileSync(join(blueprint, '.github/workflows/pipeline.yml'), 'utf8')))
      .toBe(asInstalled(text));
  });

  // covers unit: deciding-and-framework-checks-share-one-job#1
  it('tests the pull request\'s own deployed commit in a job of its own, which the gate waits for', () => {
    const text = readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8');
    const jobs = YAML.parse(text).jobs;
    const job = jobs['end-to-end-deployed'];
    expect(job.needs).toEqual(['plan', 'sanity', 'unit', 'integration', 'branch-create']);
    const condition = String(job.if);
    for (const part of [
      '!cancelled()',
      "end-to-end-on == 'environment'",
      FRAMEWORK_PASSED,
      'needs.sanity.result',
      'needs.unit.result',
      'needs.integration.result',
      "needs.branch-create.result != 'failure'",
    ]) expect(condition).toContain(part);
    const commands = job.steps.filter(isProjectRun).map((step) => step.run);
    expect(commands).toEqual([
      'node .tropis/scripts/pipeline.mjs branch deploy "$HEAD_REF"',
      'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$HEAD_REF" --tests "$TESTS" --summary "$GITHUB_STEP_SUMMARY"',
      'node .tropis/scripts/coverage-summary.mjs end-to-end >> "$GITHUB_STEP_SUMMARY"',
      EVIDENCE_LINK,
      CLEAN,
    ]);
    expect(String(jobs['end-to-end'].if)).toContain("end-to-end-on != 'environment'");
    expect([].concat(jobs['end-to-end'].needs)).toEqual(['plan']);
    expect(jobs.plan.outputs['end-to-end-on']).toBe('${{ steps.plan.outputs.end-to-end-on }}');
    const planRun = String(jobs.plan.steps.find((step) => step.id === 'plan').run);
    expect(planRun).toContain('--event "$EVENT_NAME"');
    const gateRun = String(jobs.gate.steps.find((step) => step.id === 'gate').run);
    expect(gateRun).toContain('end-to-end-deployed=$END_TO_END_DEPLOYED');
  });

  // covers unit: end-to-end-evidence-on-every-run#1, end-to-end-evidence-on-every-run#3
  // covers unit: evidence-is-searched-before-it-is-uploaded#10, evidence-is-searched-before-it-is-uploaded#11
  it('keeps what the end-to-end stage wrote on every run that was not cancelled, in each of its jobs, and links it from the summary', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    for (const name of ['end-to-end', 'end-to-end-deployed', 'end-to-end-main']) {
      const steps = jobs[name].steps;
      const stage = steps.findIndex((step) => String(step.run).startsWith('node .tropis/scripts/pipeline.mjs run end-to-end'));
      expect(stage).toBeGreaterThan(-1);
      const uploads = steps.filter((step) => step.with?.path === 'end-to-end-evidence/');
      expect(uploads).toHaveLength(1);
      const [upload] = uploads;
      expect(steps.indexOf(upload)).toBeGreaterThan(stage);
      expect(upload.id).toBe('evidence');
      expect(steps[stage].id).toBe('stage');
      expect(upload.if).toBe("${{ !cancelled() && steps.stage.outputs.evidence == 'checked' }}");
      expect(upload.uses).toMatch(/^actions\/upload-artifact@/);
      expect(upload.with).toEqual({
        name: 'end-to-end-evidence',
        path: 'end-to-end-evidence/',
        'retention-days': 7,
        'if-no-files-found': 'ignore',
      });
      const link = steps[steps.indexOf(upload) + 1];
      expect(link.if).toBe("${{ !cancelled() && steps.evidence.outputs.artifact-url != '' }}");
      expect(link.run).toBe(EVIDENCE_LINK);
      expect(link.env).toEqual({ EVIDENCE_URL: '${{ steps.evidence.outputs.artifact-url }}' });
      expect(steps.at(-2)).toBe(link);
    }
  });

  // covers unit: end-to-end-evidence-on-every-run#2, end-to-end-evidence-on-every-run#3
  it('tells the project where the end-to-end stage keeps evidence, how to list it on the summary, and what keeping it costs', () => {
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('wrote to `end-to-end-evidence/` at the project root is kept as an artifact named `end-to-end-evidence` for 7 days on every run that was not cancelled, passed or failed');
    expect(guide).toContain('An absent or empty folder uploads nothing');
    expect(guide).toContain('append Markdown to the file `$GITHUB_STEP_SUMMARY` names');
    expect(guide).toContain('counts against the repository\'s storage for GitHub Actions');
    expect(guide).not.toContain('If the stage fails, whatever it wrote to `end-to-end-evidence/`');
  });

  // covers unit: evidence-is-searched-before-it-is-uploaded#10, evidence-is-searched-before-it-is-uploaded#11
  it('keeps what a failed integration stage wrote, and tells the project where to write it', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const steps = jobs.integration.steps;
    const run = steps.findIndex((step) => step.run === 'node .tropis/scripts/pipeline.mjs run integration');
    expect(run).toBeGreaterThan(-1);
    const upload = steps.at(-2);
    expect(steps.indexOf(upload)).toBeGreaterThan(run);
    expect(steps[run].id).toBe('stage');
    expect(upload.if).toBe("${{ failure() && steps.stage.outputs.evidence == 'checked' }}");
    expect(upload.uses).toMatch(/^actions\/upload-artifact@/);
    expect(upload.with).toEqual({
      name: 'integration-evidence',
      path: 'integration-evidence/',
      'retention-days': 7,
      'if-no-files-found': 'ignore',
    });
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('wrote to `integration-evidence/` at the project root is kept as an artifact named `integration-evidence` for 7 days');
    expect(guide).toContain('A run that writes no such folder uploads nothing');
  });

  // covers unit: deciding-and-framework-checks-share-one-job#4
  // covers unit: staging-checks-a-tagged-release-candidate#1, release-waits-for-the-main-branch-end-to-end-tests#1
  it('runs every stage between framework and deploy on the commit it deploys to staging, then tags it and deploys the tag', () => {
    const stagingPath = join(blueprint, 'templates/github/tropis-staging.yml');
    const stagingText = readFileSync(stagingPath, 'utf8');
    const staging = YAML.parse(stagingText);
    expect(Object.keys(staging.jobs)).toEqual(['framework', 'stages', 'deploy']);
    expect(staging.on.workflow_call.inputs.commit.required).toBe(true);
    const between = STAGES.filter((stage) => stage !== 'framework' && stage !== 'deploy');
    expect(staging.jobs.stages.strategy.matrix.stage).toEqual(between);
    expect(staging.jobs.stages.strategy['fail-fast']).toBe(false);
    expect([].concat(staging.jobs.stages.needs)).toEqual(['framework']);
    expect([].concat(staging.jobs.deploy.needs)).toEqual(['stages']);
    expect(staging.jobs.deploy.if).toBeUndefined();
    expect(staging.jobs.deploy.concurrency).toEqual({
      group: 'tropis-staging-${{ github.repository }}',
      'cancel-in-progress': false,
    });
    expect(staging.name).toBe('Tropis deploy to staging');
    expect(staging.jobs.framework.uses).toBe('./.github/workflows/tropis-framework-checks.yml');
    expect(staging.jobs.framework.with).toEqual({
      'node-version': '${{ inputs.node-version }}',
      ref: '${{ inputs.commit }}',
    });
    const checkouts = (job) => (job.steps || []).filter((step) => String(step.uses).startsWith('actions/checkout'));
    for (const id of ['stages', 'deploy']) {
      const steps = checkouts(staging.jobs[id]);
      expect(steps.length).toBeGreaterThan(0);
      for (const step of steps) expect(step.with.ref).toBe('${{ inputs.commit }}');
    }
    const deployCheckout = checkouts(staging.jobs.deploy)[0];
    expect(deployCheckout.with['fetch-depth']).toBe(0);
    const stageRuns = staging.jobs.stages.steps.filter((step) => String(step.run).includes('pipeline.mjs run '));
    const deployRun = staging.jobs.deploy.steps.find((step) => String(step.run).includes('staging deploy'));
    const tagRun = staging.jobs.deploy.steps.find((step) => String(step.run).includes('staging tag'));
    expect(tagRun.run).toBe('node .tropis/scripts/pipeline.mjs staging tag "$VERSION" --main "origin/$MAIN_BRANCH"');
    expect(tagRun.env.VERSION).toBe('${{ inputs.version }}');
    expect(tagRun.env.MAIN_BRANCH).toBe('${{ github.event.repository.default_branch }}');
    expect(tagRun.if).toBeUndefined();
    // A runner of the project's own may have no Node until this step.
    const setup = staging.jobs.deploy.steps.findIndex((step) => step.uses?.startsWith('actions/setup-node@'));
    expect(setup).toBeGreaterThan(-1);
    expect(setup).toBeLessThan(staging.jobs.deploy.steps.indexOf(tagRun));
    expect(staging.jobs.deploy.steps.indexOf(tagRun)).toBeLessThan(staging.jobs.deploy.steps.indexOf(deployRun));
    expect(staging.on.workflow_call.inputs.version.required).toBe(true);
    expect(deployRun.env.TROPIS_SECRETS).toBe('${{ toJSON(secrets) }}');
    // A step for each stage, since each names its own secrets.
    expect(stageRuns.map((step) => [step.if, step.run, step.env.TROPIS_SECRETS])).toEqual(staging.jobs.stages.strategy.matrix.stage
      .map((stage) => [`\${{ matrix.stage == '${stage}' }}`, `node .tropis/scripts/pipeline.mjs run ${stage}`, '${{ toJSON(secrets) }}']));
    expect(deployRun.run).toBe('node .tropis/scripts/pipeline.mjs staging deploy --summary "$GITHUB_STEP_SUMMARY"');
    const stagesAt = stagingText.indexOf('\n  stages:');
    expect(stagingText.slice(0, stagesAt)).toContain('no gate');
    expect(stagingText.slice(0, stagesAt)).toContain('skips none');

    const checks = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-framework-checks.yml'), 'utf8'));
    const checksCheckout = checks.jobs.checks.steps.find((step) => String(step.uses).startsWith('actions/checkout'));
    expect(checksCheckout.with.ref).toBe('${{ inputs.ref }}');
    expect(checks.on.workflow_call.inputs.ref.default).toBe('');
    const pipelineText = readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8');
    expect(YAML.parse(pipelineText).jobs.framework).toBeUndefined();
    expect(pipelineText).not.toContain('tropis-framework-checks.yml');
    expect(pipelineText).not.toContain('inputs.commit');

    const callerPath = join(blueprint, 'templates/staging-caller.yml');
    const callerText = readFileSync(callerPath, 'utf8');
    const caller = YAML.parse(callerText);
    expect(caller.name).toBe('Deploy to staging');
    expect(caller['run-name']).toBe('Deploy to staging ${{ inputs.commit || github.sha }}');
    expect(Object.keys(caller.on)).toEqual(['workflow_dispatch']);
    expect(caller.on.workflow_dispatch.inputs.commit.required).toBe(false);
    expect(Object.values(caller.jobs).map((job) => job.uses)).toEqual(['./.github/workflows/tropis-staging.yml']);
    expect(callerText).toContain('${{ inputs.commit || github.sha }}');
    expect(callerText).toContain('gh workflow run staging.yml --ref main -f commit=<commit> -f version=<version>');
    expect(caller.on.workflow_dispatch.inputs.version.required).toBe(true);
    expect(caller.jobs.staging.with.version).toBe('${{ inputs.version }}');
    // What asking for the main branch's owed tests reads; a caller that names one permission grants no other.
    expect(caller.jobs.staging.permissions).toEqual({ actions: 'read', checks: 'read', contents: 'write', 'pull-requests': 'read' });
    expect(tagRun.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(callerText).toContain('never by an agent');
  });

  // covers unit: draft-pull-request-takes-the-token-when-ready#3
  it('plans from a passed commit only on a push to a pull request, a draft marked ready and a push to main, and never for staging', () => {
    const pipelineText = readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8');
    const planStep = YAML.parse(pipelineText).jobs.plan.steps.find((step) => step.id === 'plan');
    expect(planStep.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(planStep.env.HEAD_REPO).toBe('${{ github.event.pull_request.head.repo.full_name }}');
    const run = String(planStep.run);
    expect(run.match(/passed --branch/g)).toHaveLength(1);
    expect(run.match(/passed --merged/g)).toHaveLength(1);
    expect(run).toMatch(/"\$EVENT_NAME" = "pull_request" \] && \{ \[ "\$ACTION" = "synchronize" \] \|\| \[ "\$ACTION" = "ready_for_review" \]; \}[\s\S]*passed --branch "\$HEAD_REF" --repository "\$HEAD_REPO"/);
    expect(run).toMatch(/elif \[ "\$EVENT_NAME" = "push" \][\s\S]*passed --merged "\$PUSH_SHA"/);
    expect(run).toContain('git fetch --no-tags --quiet origin "$passed" || true');
    expect(run).toContain('passed_args=(--passed "$passed")');
    expect(run).toContain('"${passed_args[@]}"');
    const staging = readFileSync(join(blueprint, 'templates/github/tropis-staging.yml'), 'utf8');
    expect(staging).not.toContain('pipeline.mjs passed');
    expect(staging).not.toContain('pipeline.mjs plan');
    expect(staging).not.toContain('--passed');
  });

  // covers unit: draft-pull-request-takes-the-token-when-ready#3, draft-pull-request-takes-the-token-when-ready#4
  it('a draft marked ready runs only what had not passed', () => {
    const planStep = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8'))
      .jobs.plan.steps.find((step) => step.id === 'plan');
    const root = repository();
    mkdirSync(join(root, 'pipeline'));
    for (const stage of ['sanity', 'unit', 'integration', 'deploy']) writeFileSync(join(root, 'pipeline', `${stage}.sh`), 'exit 0\n');
    const base = commit(root, 'base');
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/a.js'), 'export const a = 1;\n');
    const head = commit(root, 'head');
    mkdirSync(join(root, '.tropis'));
    symlinkSync(join(blueprint, 'scripts'), join(root, '.tropis/scripts'));
    writeFileSync(join(root, '.git/info/exclude'), '.tropis\n');
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    const log = join(bin, 'calls.log');
    writeFileSync(log, '');
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "${log}"
case "$*" in
  "api repos/acme/app/actions/runs/77") printf '%s' '{"workflow_id": 5}'; exit 0 ;;
  "api repos/acme/app/actions/workflows/5/runs?event=pull_request&branch=fix%2Fa&per_page=10") printf '%s' '{"workflow_runs": [{"id": 3, "head_sha": "${head}", "head_repository": {"full_name": "acme/app"}}]}'; exit 0 ;;
  "api repos/acme/app/actions/runs/3/jobs?per_page=100") printf '%s' '{"jobs": [{"name": "pipeline / plan", "conclusion": "success"}, {"name": "pipeline / gate", "conclusion": "success"}]}'; exit 0 ;;
esac
echo "stub gh: unexpected call: $*" >&2
exit 99
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const runStep = (action) => {
      const out = join(bin, `output-${action}`);
      const summary = join(bin, `summary-${action}`);
      writeFileSync(out, '');
      writeFileSync(summary, '');
      writeFileSync(log, '');
      const result = spawnSync('bash', ['-c', String(planStep.run)], {
        cwd: root,
        encoding: 'utf8',
        env: {
          PATH: `${bin}:${process.env.PATH}`,
          HOME: process.env.HOME,
          GITHUB_ACTIONS: 'true',
          GITHUB_REPOSITORY: 'acme/app',
          GITHUB_RUN_ID: '77',
          GH_TOKEN: 'stub',
          EVENT_NAME: 'pull_request',
          ACTION: action,
          HEAD_REF: 'fix/a',
          HEAD_REPO: 'acme/app',
          PR_BASE: base,
          PR_INTO_MAIN: 'true',
          PR_HEAD: head,
          PUSH_BEFORE: '',
          PUSH_SHA: '',
          GITHUB_OUTPUT: out,
          GITHUB_STEP_SUMMARY: summary,
        },
      });
      return { result, output: readFileSync(out, 'utf8'), calls: readFileSync(log, 'utf8') };
    };
    const planLines = (output) => output.split('lines<<PLAN_EOF\n')[1].split('PLAN_EOF')[0].split('\n').filter((line) => line !== '');

    const ready = runStep('ready_for_review');
    expect(ready.result.status).toBe(0);
    const readyLines = planLines(ready.output);
    for (const line of ['framework=run', 'sanity=skipped', 'unit=skipped', 'integration=skipped', 'create=skipped', `passed=${head}`]) {
      expect(readyLines).toContain(line);
    }
    const plan = Object.fromEntries(readyLines.map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    const skipped = { sanity: 'skipped', unit: 'skipped', integration: 'skipped', 'end-to-end': 'skipped' };
    expect(gateDecision({ plan, results: resultsOf(skipped), event: 'pull_request', branch: 'filled' })).toBe('skipped');

    const opened = runStep('opened');
    expect(opened.result.status).toBe(0);
    const openedLines = planLines(opened.output);
    for (const line of ['sanity=run', 'unit=run', 'integration=run']) expect(openedLines).toContain(line);
    expect(openedLines.some((line) => line.startsWith('passed='))).toBe(false);
    expect(opened.calls).not.toContain('workflows/5/runs');
  });

  // covers unit: release-tags-cannot-move#1
  // covers unit: release-tags-cannot-move#2
  it('the tag ruleset blocks moving a v* tag, lets only an admin bypass it, and blocks neither creation nor deletion', () => {
    const ruleset = JSON.parse(readFileSync(join(blueprint, 'templates/github/release-tag-ruleset.json'), 'utf8'));
    expect(ruleset.target).toBe('tag');
    expect(ruleset.enforcement).toBe('active');
    expect(ruleset.conditions.ref_name.include).toEqual(['refs/tags/v*']);
    expect(ruleset.bypass_actors).toEqual([{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }]);
    expect(ruleset.rules.map((r) => r.type)).toEqual(['update']);
  });

  it('the ruleset requires a pull request and the gate, and lets nobody bypass it', () => {
    const ruleset = JSON.parse(readFileSync(join(blueprint, 'templates/github/main-branch-ruleset.json'), 'utf8'));
    const caller = YAML.parse(readFileSync(join(blueprint, 'templates/pipeline-caller.yml'), 'utf8'));
    const template = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8'));
    expect(template.jobs.gate).toBeDefined();
    expect(ruleset.enforcement).toBe('active');
    expect(ruleset.bypass_actors).toEqual([]);
    expect(ruleset.conditions.ref_name.include).toEqual(['~DEFAULT_BRANCH']);
    const rule = (type) => ruleset.rules.find((r) => r.type === type);
    expect(ruleset.rules.map((r) => r.type).sort()).toEqual([
      'deletion',
      'non_fast_forward',
      'pull_request',
      'required_status_checks',
    ]);
    expect(rule('pull_request').parameters.required_approving_review_count).toBe(0);
    const checks = rule('required_status_checks').parameters;
    expect(checks.strict_required_status_checks_policy).toBe(true);
    expect(checks.required_status_checks.map((c) => c.context)).toEqual([`${Object.keys(caller.jobs)[0]} / gate`]);
  });
});

describe('the end-to-end tests a change reaches', () => {
  const LIST = [
    '# What every screen shares comes first.',
    'src/shared/ e2e/helpers/ -> all',
    'src/billing/legacy/ -> none',
    'src/billing/ -> e2e/billing.spec.js e2e/invoice-*.spec.js',
    'src/home.js -> e2e/home.spec.js',
    'tools/ -> none',
    '',
  ].join('\n');
  const TESTS = ['e2e/billing.spec.js', 'e2e/home.spec.js', 'e2e/invoice-one.spec.js', 'e2e/invoice-two.spec.js', 'e2e/users.spec.js'];

  /** A project with the list on main; `base` is main's commit. */
  function project({ list = LIST, slot = false } = {}) {
    const root = repository();
    write(root, 'pipeline/prose.txt', 'docs/\n');
    write(root, 'pipeline/unit.sh', 'exit 0\n');
    write(root, 'pipeline/end-to-end.sh', 'printf "%s" "${TROPIS_TEST_FILES-unset}" > "$PWD/seen.txt"\n');
    write(root, 'pipeline/end-to-end-tests.txt', 'e2e/\n!e2e/helpers/\n');
    if (list !== null) write(root, 'pipeline/end-to-end-reach.txt', list);
    for (const path of [...TESTS, 'e2e/helpers/login.js', 'src/shared/a.js', 'src/billing/a.js', 'src/billing/legacy/a.js',
      'src/home.js', 'src/other.js', 'tools/a.js', 'docs/a.md']) write(root, path, 'before\n');
    if (slot) fillBranchSlot(root);
    return { root, base: commit(root, 'base') };
  }
  function change(root, ...paths) {
    for (const path of paths) write(root, path, 'after\n');
    return commit(root, `change ${paths.join(' ')}`);
  }
  function plan(root, base, { event = 'pull_request', args = [], env = { GITHUB_REPOSITORY: '' } } = {}) {
    const summary = join(root, '.git', 'summary.md');
    rmSync(summary, { force: true });
    const result = runPipeline(root, ['plan', '--base', base, '--event', event, '--summary', summary, ...args], { env });
    expect([result.status, result.stderr.startsWith('plan') || result.stderr === '']).toEqual([0, true]);
    const { stages, lines } = parsePlan(result.stdout);
    return {
      stages, lines, tests: stages['end-to-end-tests'], stderr: result.stderr, summary: existsSync(summary) ? readFileSync(summary, 'utf8') : '',
    };
  }

  const GATE_PASSED = [{ name: 'pipeline / gate', conclusion: 'success' }];
  /** The jobs of a main-branch run, by what became of its end-to-end tests; null is no run at all. */
  const RUNS = {
    passed: { status: 'completed', jobs: [{ name: 'pipeline / end-to-end', conclusion: 'skipped' }, { name: 'pipeline / end-to-end-main', conclusion: 'success' }] },
    // The next run starts when this one's tests end, so its gate may still be to come.
    ending: { status: 'in_progress', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'success' }] },
    'nothing owed': { status: 'completed', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'skipped' }, ...GATE_PASSED] },
    failed: { status: 'completed', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'failure' }, { name: 'pipeline / gate', conclusion: 'failure' }] },
    cancelled: { status: 'completed', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'cancelled' }] },
    'timed out': { status: 'completed', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'timed_out' }] },
    'cut short': { status: 'completed', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'cancelled', steps: [{ name: 'Set up job' }] }] },
    'stopped before': { status: 'completed', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'skipped' }, { name: 'pipeline / gate', conclusion: 'failure' }] },
    running: { status: 'in_progress', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: null }] },
    'running again': { status: 'in_progress', attempt: 2, jobs: [{ name: 'pipeline / end-to-end-main', conclusion: null }] },
    // Its other stages still run, so the job that waits for them is not listed yet.
    early: { status: 'in_progress', jobs: [{ name: 'pipeline / end-to-end', conclusion: 'skipped' }] },
    'gate to come': { status: 'in_progress', jobs: [{ name: 'pipeline / end-to-end-main', conclusion: 'skipped' }] },
    missing: null,
  };

  /**
   * project(), with a stub gh that answers from files for the merges made here. The base
   * commit's run passed unless `baseRun` says otherwise. `merge` lands a change through a
   * pull request whose run was green, as one squash commit on main.
   */
  function mainBranch({ baseRun = 'passed', ...options } = {}) {
    const { root, base } = project(options);
    const bin = mkdtempSync(join(tmpdir(), 'tropis-gh-'));
    temps.push(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
echo "$2" >> "${bin}/calls"
cat "${bin}/$(printf '%s' "$2" | tr '/?&=' '____')" 2>/dev/null && exit 0
echo "gh: Not Found (HTTP 404)" >&2
exit 1
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const env = { PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: 'acme/app' };
    const answer = (path, value) => writeFileSync(join(bin, `repos/acme/app/${path}`.replace(/[/?&=]/g, '_')), JSON.stringify(value));
    let ids = 0;
    const runsAt = (event, sha, run) => {
      ids += 1;
      if (run) answer(`actions/runs/${ids}/jobs?per_page=100`, { jobs: run.jobs });
      answer(`actions/workflows/pipeline.yml/runs?event=${event}&head_sha=${sha}&per_page=10`, {
        workflow_runs: run ? [{ id: ids, head_sha: sha, status: run.status, run_attempt: run.attempt ?? 1, html_url: `https://example.com/runs/${ids}` }] : [],
      });
    };
    const mainRun = (sha, run) => runsAt('push', sha, RUNS[run]);
    /** Its branch's runs, newest first, as [commit, end-to-end job, its conclusion]; [commit] alone is one whose jobs GitHub does not give yet. */
    const branchRuns = (number, ...runs) => answer(`actions/workflows/pipeline.yml/runs?event=pull_request&branch=fix%2F${number}&per_page=10`, {
      workflow_runs: runs.map(([sha, job, conclusion]) => {
        ids += 1;
        if (job) answer(`actions/runs/${ids}/jobs?per_page=100`, { jobs: [{ name: `pipeline / ${job}`, conclusion }, ...GATE_PASSED] });
        return { id: ids, head_sha: sha, head_repository: { full_name: 'acme/app' } };
      }),
    });
    const pull = (sha, passed, number) => {
      answer(`commits/${sha}/pulls`, [{ number, merge_commit_sha: sha, head: { sha: passed, ref: `fix/${number}`, repo: { full_name: 'acme/app' } } }]);
      runsAt('pull_request', passed, { status: 'completed', jobs: GATE_PASSED });
      branchRuns(number, [passed, 'end-to-end', 'success']);
    };
    mainRun(base, baseRun);
    let number = 0;
    function merge(paths, run = 'missing', before = () => {}) {
      number += 1;
      git(root, 'checkout', '-q', '-b', `topic-${number}`);
      before();
      for (const path of paths) write(root, path, `after ${number}\n`);
      const passed = commit(root, `topic ${number}`);
      git(root, 'checkout', '-q', 'main');
      git(root, 'merge', '-q', '--squash', `topic-${number}`);
      const sha = commit(root, `squash ${number}`);
      pull(sha, passed, number);
      mainRun(sha, run);
      return { sha, passed };
    }
    function owed(...args) {
      const summary = join(bin, 'summary.md');
      rmSync(summary, { force: true });
      const result = runPipeline(root, ['owed', '--summary', summary, ...args], { env });
      expect(result.status).toBe(0);
      const value = /^end-to-end-tests=(.*)\n$/.exec(result.stdout)[1];
      return { tests: value.startsWith('[') ? JSON.parse(value) : value, stderr: result.stderr, summary: readFileSync(summary, 'utf8') };
    }
    const calls = () => (existsSync(join(bin, 'calls')) ? readFileSync(join(bin, 'calls'), 'utf8').trim().split('\n') : []);
    return { root, base, bin, env, merge, owed, pull, branchRuns, mainRun, answer, calls };
  }
  const without = (...ran) => TESTS.filter((test) => !ran.includes(test));

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#1
  it('reads entries in order, each to all, to none or to patterns of tests', () => {
    expect(parseReach(LIST)).toEqual({
      entries: [
        { line: 2, patterns: ['src/shared/', 'e2e/helpers/'], reaches: 'all' },
        { line: 3, patterns: ['src/billing/legacy/'], reaches: [] },
        { line: 4, patterns: ['src/billing/'], reaches: ['e2e/billing.spec.js', 'e2e/invoice-*.spec.js'] },
        { line: 5, patterns: ['src/home.js'], reaches: ['e2e/home.spec.js'] },
        { line: 6, patterns: ['tools/'], reaches: [] },
      ],
      problems: [],
    });
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#1, end-to-end-runs-the-tests-a-change-can-reach#2
  it.each([
    ['the tests its entry names', ['src/billing/a.js'], ['e2e/billing.spec.js', 'e2e/invoice-one.spec.js', 'e2e/invoice-two.spec.js']],
    ['those of every file together', ['src/billing/a.js', 'src/home.js', 'tools/a.js'], TESTS.slice(0, 4)],
    ['a changed test, with no entry for it', ['e2e/users.spec.js'], ['e2e/users.spec.js']],
    ['a new test', ['e2e/new.spec.js'], ['e2e/new.spec.js']],
    ['a changed test beside a file that reaches none', ['e2e/users.spec.js', 'tools/a.js'], ['e2e/users.spec.js']],
    ['only the code\'s, leaving prose and framework files out', ['src/home.js', 'docs/a.md', '.claude/x.md'], ['e2e/home.spec.js']],
    ['the first entry\'s, where two match', ['src/billing/legacy/a.js', 'src/home.js'], ['e2e/home.spec.js']],
  ])('gives a pull request %s', (_, paths, expected) => {
    const { root, base } = project();
    change(root, ...paths);
    const planned = plan(root, base);
    expect(planned.stages['end-to-end']).toBe('run');
    expect(JSON.parse(planned.tests)).toEqual(expected);
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#2, end-to-end-runs-the-tests-a-change-can-reach#3
  it('runs every test for a file no entry matches, and names the file', () => {
    const { root, base } = project();
    change(root, 'src/other.js', 'src/home.js');
    const planned = plan(root, base);
    expect(planned.tests).toBe('all');
    expect(planned.summary).toBe('**Every end-to-end test runs:** no entry of pipeline/end-to-end-reach.txt matches `src/other.js`.\n\n');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#1, end-to-end-runs-the-tests-a-change-can-reach#3
  it.each([
    ['an entry that reaches all', (root) => change(root, 'src/shared/a.js'), 'src/shared/a.js reaches all of them (line 2 of the list)'],
    ['a helper kept among the tests', (root) => change(root, 'e2e/helpers/login.js'), 'e2e/helpers/login.js reaches all of them (line 2 of the list)'],
    ['a list with a problem', (root) => {
      write(root, 'pipeline/end-to-end-reach.txt', `${LIST}src/gone/ -> none\n`);
      return change(root, 'src/home.js');
    }, 'the list has a problem: pipeline/end-to-end-reach.txt:7: src/gone/ matches no file'],
    ['tests that are all there are', (root) => change(root, ...TESTS), 'the change reaches each of them'],
  ])('runs every test for %s, and says why', (_, arrange, why) => {
    const { root, base } = project();
    arrange(root);
    const planned = plan(root, base);
    expect(planned.tests).toBe('all');
    expect(planned.summary).toBe(`**Every end-to-end test runs:** ${why}.\n\n`);
  });

  // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
  it('runs every test on a pull request into another branch, since it can land on the main one with no new run', () => {
    const { root, base } = project();
    change(root, 'tools/a.js');
    const planned = plan(root, base, { args: ['--other-base'] });
    expect([planned.stages['end-to-end'], planned.tests]).toEqual(['run', 'all']);
    expect(planned.summary).toBe('**Every end-to-end test runs:** the pull request merges into another branch than the main one.\n\n');
    expect(runPipeline(root, ['plan', '--base', base, '--event', 'push', '--other-base']).status).toBe(2);
    const step = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs.plan.steps.find(({ id }) => id === 'plan');
    expect(step.env.PR_INTO_MAIN).toBe('${{ github.event.pull_request.base.ref == github.event.repository.default_branch }}');
    expect(step.run).toMatch(/if \[ "\$PR_INTO_MAIN" != "true" \]; then\s+pr_args\+=\(--other-base\)/);
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#2
  it('runs every test, not none, when no list says which files are tests', () => {
    const { root, base } = project();
    rmSync(join(root, 'pipeline/end-to-end-tests.txt'));
    const passed = commit(root, 'no list of tests');
    const planned = plan(root, base);
    expect(planned.stages['end-to-end']).toBe('run');
    expect(planned.tests).toBe('all');
    expect(planned.summary).toContain('**Every end-to-end test runs:** the list has a problem: pipeline/end-to-end-tests.txt lists no file');
    // The pull request that merged so ran them all, so the main branch owes none.
    const main = mainBranch();
    main.merge(['src/home.js'], 'cancelled', () => rmSync(join(main.root, 'pipeline/end-to-end-tests.txt')));
    main.merge(['docs/a.md'], 'running', () => write(main.root, 'pipeline/end-to-end-tests.txt', 'e2e/\n!e2e/helpers/\n'));
    expect(main.owed().tests).toBe('none');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#2
  it('runs every test when the base is missing', () => {
    const { root } = project();
    change(root, 'src/home.js');
    const planned = plan(root, '0'.repeat(40));
    expect(planned.tests).toBe('all');
    expect(planned.summary).toContain('the changed files could not be told');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#2
  it('reads a renamed file under both names, a deleted one, and a name outside ASCII', () => {
    const { root, base } = project();
    git(root, 'mv', 'src/home.js', 'src/billing/home.js');
    write(root, 'pipeline/end-to-end-reach.txt', LIST.replace('src/home.js ->', 'src/h* src/caf* ->').replace('tools/ ', 'tools/ pipeline/ '));
    write(root, 'src/café.js', 'x\n');
    write(root, 'src/hut.js', 'x\n');
    git(root, 'rm', '-q', 'e2e/users.spec.js');
    commit(root, 'moves');
    const planned = plan(root, base);
    expect(planned.tests).toBe('all');
    expect(planned.summary).toContain('the change reaches each of them');
    git(root, 'reset', '-q', '--hard', base);
    git(root, 'mv', 'src/other.js', 'src/billing/other.js');
    commit(root, 'a move out of a place no entry covers');
    expect(plan(root, base).summary).toContain('matches `src/other.js`');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#3
  it('names the chosen tests on the summary', () => {
    const { root, base } = project();
    change(root, 'src/home.js');
    expect(plan(root, base).summary).toBe('**End-to-end tests this change reaches**, 1 of 5, by pipeline/end-to-end-reach.txt: '
      + '`e2e/home.spec.js`. The main branch runs the others after the merge.\n\n');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#3
  it('lets no file name write Markdown of its own into the summary', () => {
    const { root, base } = project();
    change(root, 'src/a`<b>.js');
    expect(plan(root, base).summary).toContain('matches `src/a?<b>.js`');
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#3
  it('plans none when the change reaches no test: nothing runs on an environment, and the gate passes and says why', () => {
    const { root, base } = project({ slot: true });
    change(root, 'tools/a.js');
    const planned = plan(root, base);
    expect(planned.stages['end-to-end']).toBe('none');
    expect(planned.stages['end-to-end-on']).toBe('runner');
    expect(planned.tests).toBeUndefined();
    expect(planned.summary).toContain('**No end-to-end test runs:** the change reaches none');
    const summary = join(root, '.git', 'gate.md');
    const gate = runPipeline(root, [
      'gate', '--plan', '-', '--event', 'pull_request', '--branch', 'filled', '--summary', summary,
      'framework=success', 'sanity=skipped', 'unit=success', 'integration=skipped', 'end-to-end=skipped', 'end-to-end-deployed=skipped',
    ], { input: `${planned.lines.join('\n')}\n` });
    expect([gate.status, gate.stdout]).toEqual([0, 'deploy=skipped\n']);
    const table = readFileSync(summary, 'utf8');
    expect(table).toContain('| end-to-end | none — the change reaches no end-to-end test |');
    expect(table).toContain("| deploy | skipped — the change reaches no end-to-end test, so nothing is deployed to the branch's environment |");
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#4, main-branch-runs-only-the-end-to-end-tests-still-owed#1
  it('starts the stage on the push of a merge whose pull request ran some tests, or none, and only the other stages stay skipped', () => {
    for (const [path, owing] of [['src/home.js', 4], ['tools/a.js', 5]]) {
      const main = mainBranch({ slot: true });
      const { passed } = main.merge([path], 'running');
      const planned = plan(main.root, main.base, { event: 'push', args: ['--passed', passed], env: main.env });
      expect(planned.stages).toMatchObject({
        framework: 'skipped', unit: 'skipped', 'end-to-end': 'run', 'end-to-end-on': 'environment', 'end-to-end-owed': 'yes', passed,
      });
      expect(planned.tests).toBeUndefined();
      expect(planned.stderr).toContain(owing === 5 ? '**Every end-to-end test runs on the main branch:** each of them is owed.'
        : '**End-to-end tests the main branch owes**, 4 of 5');
      expect(planned.summary).toBe('');
    }
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#4, main-branch-runs-only-the-end-to-end-tests-still-owed#1
  it('starts none after a pull request that ran every test, or prose alone, when the run before passed', () => {
    for (const path of ['src/shared/a.js', 'docs/a.md']) {
      const main = mainBranch();
      const { passed } = main.merge([path], 'running');
      const planned = plan(main.root, main.base, { event: 'push', args: ['--passed', passed], env: main.env });
      expect(planned.stages).toMatchObject({ 'end-to-end': 'skipped', 'end-to-end-on': 'runner' });
      expect(planned.stages).not.toHaveProperty('end-to-end-owed');
      expect(main.owed().tests).toBe('none');
    }
  });

  // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
  it('starts the stage on any push while an earlier merge is still owed, prose included', () => {
    for (const path of ['src/shared/a.js', 'docs/a.md']) {
      const main = mainBranch({ slot: true });
      const first = main.merge(['src/home.js'], 'failed');
      const { passed } = main.merge([path], 'running');
      const planned = plan(main.root, first.sha, { event: 'push', args: ['--passed', passed], env: main.env });
      expect(planned.stages).toMatchObject({ 'end-to-end': 'run', 'end-to-end-on': 'environment', 'end-to-end-owed': 'yes' });
      expect(main.owed().tests).toBe('all');
    }
  });

  it('leaves the plan of a commit without the list as it was, when the list is not committed yet', () => {
    const { root, base } = project({ list: null });
    const head = change(root, 'docs/a.md');
    write(root, 'pipeline/end-to-end-reach.txt', LIST);
    expect(plan(root, base, { event: 'push', args: ['--head', head] }).stages['end-to-end']).toBe('skipped');
  });

  // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
  it('starts the whole stage on a push that cannot ask, and on one whose code passed nowhere, without asking', () => {
    const { root, base } = project();
    const passed = change(root, 'src/shared/a.js');
    const planned = plan(root, base, { event: 'push', args: ['--passed', passed] });
    expect(planned.stages).toMatchObject({ unit: 'skipped', 'end-to-end': 'run', 'end-to-end-owed': 'yes' });
    expect(planned.stderr).toContain('**Every end-to-end test runs on the main branch:** GITHUB_REPOSITORY is not set, so GitHub cannot be asked.');
    const main = mainBranch();
    main.merge(['src/home.js']);
    expect(plan(main.root, main.base, { event: 'push', env: main.env }).stages).toMatchObject({ unit: 'run', 'end-to-end': 'run', 'end-to-end-owed': 'yes' });
    expect(main.calls()).toEqual([]);
  });

  describe('what the main branch owes', () => {
    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('is what the merged pull request did not run, by its own change when main moved before the merge', () => {
      const main = mainBranch();
      git(main.root, 'checkout', '-q', '-b', 'topic');
      const passed = change(main.root, 'src/home.js');
      git(main.root, 'checkout', '-q', 'main');
      const moved = change(main.root, 'docs/a.md');
      main.mainRun(moved, 'nothing owed');
      git(main.root, 'merge', '-q', '--squash', 'topic');
      const sha = commit(main.root, 'squash');
      main.pull(sha, passed, 7);
      main.mainRun(sha, 'running');
      const { tests, summary, stderr } = main.owed();
      expect(tests).toEqual(without('e2e/home.spec.js'));
      expect(summary).toBe(`**End-to-end tests the main branch owes**, 4 of 5, which the pull requests merged since \`${moved.slice(0, 7)}\` passed did not run: `
        + `${tests.map((test) => `\`${test}\``).join(', ')}.\n\n`);
      expect(stderr).toContain(`owed: ${sha.slice(0, 7)} adds 4; its run has not finished\n`);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it.each([
      ['passed', 'src/billing/a.js', ['e2e/home.spec.js', 'e2e/users.spec.js']],
      ['ending', 'src/billing/a.js', ['e2e/home.spec.js', 'e2e/users.spec.js']],
      ['nothing owed', 'src/billing/a.js', ['e2e/home.spec.js', 'e2e/users.spec.js']],
      ['failed', 'docs/a.md', 'all'],
      ['timed out', 'docs/a.md', 'all'],
      ['cut short', 'docs/a.md', 'all'],
      ['running', 'docs/a.md', 'all'],
      ['cancelled', 'src/shared/a.js', without('e2e/home.spec.js')],
      ['stopped before', 'src/shared/a.js', without('e2e/home.spec.js')],
      ['missing', 'src/shared/a.js', without('e2e/home.spec.js')],
    ])('after an earlier merge whose run is %s and a change to %s, is %j', (run, path, expected) => {
      const main = mainBranch();
      main.merge(['src/home.js'], run);
      main.merge([path], 'running');
      expect(main.owed().tests).toEqual(expected);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('counts a commit GitHub also gives a later pull request for with its own', () => {
      const main = mainBranch();
      const first = main.merge(['src/home.js'], 'cancelled');
      const second = main.merge(['src/shared/a.js'], 'running');
      main.answer(`commits/${first.sha}/pulls`, [{ number: 2, merge_commit_sha: second.sha, head: { sha: second.passed } },
        { number: 1, merge_commit_sha: first.sha, head: { sha: first.passed, ref: 'fix/1', repo: { full_name: 'acme/app' } } }]);
      expect(main.owed().tests).toEqual(without('e2e/home.spec.js'));
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('is every test again when a run is started again, and after an earlier one was, until it passes', () => {
      const main = mainBranch();
      const { sha } = main.merge(['src/shared/a.js'], 'running');
      expect(main.owed().tests).toBe('none');
      main.mainRun(sha, 'running again');
      expect(main.owed().summary).toContain(`the run on ${sha.slice(0, 7)} was started again`);
      main.merge(['src/home.js'], 'running');
      expect(main.owed().tests).toBe('all');
      main.mainRun(sha, 'passed');
      expect(main.owed().tests).toEqual(without('e2e/home.spec.js'));
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('starts the job on a prose push while an earlier run may still fail, and narrows once that has passed', () => {
      const main = mainBranch();
      const first = main.merge(['src/shared/a.js'], 'running');
      const { passed } = main.merge(['docs/a.md'], 'running');
      const planned = plan(main.root, first.sha, { event: 'push', args: ['--passed', passed], env: main.env });
      expect(planned.stages).toMatchObject({ 'end-to-end': 'run', 'end-to-end-owed': 'yes' });
      expect(planned.stderr).toContain(`the run on ${first.sha.slice(0, 7)} has not finished`);
      main.mainRun(first.sha, 'ending');
      expect(main.owed().tests).toBe('none');
      main.mainRun(first.sha, 'gate to come');
      expect(main.owed().tests).toBe('none');
      main.mainRun(first.sha, 'early');
      expect(main.owed().tests).toBe('all');
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('is every test when the list or the list of tests was away since a run that passed', () => {
      const list = 'pipeline/end-to-end-reach.txt';
      const away = mainBranch();
      away.merge(['src/home.js'], 'cancelled');
      away.merge([], 'nothing owed', () => rmSync(join(away.root, list)));
      away.merge([], 'running', () => write(away.root, list, LIST));
      expect(away.owed().summary).toMatch(/[0-9a-f]{7} did not keep pipeline\/end-to-end-reach\.txt, and no run since has passed/);
      const tests = mainBranch();
      tests.merge(['src/home.js'], 'cancelled');
      tests.merge([], 'running', () => rmSync(join(tests.root, 'pipeline/end-to-end-tests.txt')));
      expect(tests.owed()).toMatchObject({ tests: 'all', summary: expect.stringContaining('lists no file of the project') });
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('adds up several merges, and judges each by the list as it stood then', () => {
      const main = mainBranch();
      main.merge(['src/home.js'], 'cancelled');
      main.merge(['src/billing/a.js'], 'cancelled');
      expect(main.owed().tests).toBe('all');
      // By the list that came next, the first change would have run every test and owe none.
      const second = mainBranch();
      second.merge(['src/home.js'], 'cancelled');
      second.merge([], 'cancelled', () => write(second.root, 'pipeline/end-to-end-reach.txt',
        LIST.replace('src/shared/', 'src/shared/ pipeline/').replace('-> e2e/home.spec.js', '-> e2e/*.spec.js')));
      expect(second.owed().tests).toEqual(without('e2e/home.spec.js'));
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('leaves out a test that is gone since', () => {
      const main = mainBranch();
      main.merge(['src/home.js'], 'cancelled');
      main.merge(['src/shared/a.js'], 'cancelled', () => {
        rmSync(join(main.root, 'e2e/users.spec.js'));
      });
      expect(main.owed().tests).toEqual(without('e2e/home.spec.js', 'e2e/users.spec.js'));
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('counts the commits of a rebase merge once, with the last of them', () => {
      const main = mainBranch();
      git(main.root, 'checkout', '-q', '-b', 'topic');
      change(main.root, 'src/home.js');
      const passed = change(main.root, 'src/billing/a.js');
      git(main.root, 'checkout', '-q', 'main');
      git(main.root, '-c', 'user.name=The host', '-c', 'user.email=host@example.com', 'cherry-pick', '--no-ff', 'topic~1', 'topic');
      const last = git(main.root, 'rev-parse', 'HEAD');
      const first = git(main.root, 'rev-parse', 'HEAD^');
      expect(last).not.toBe(passed);
      main.pull(last, passed, 7);
      main.answer(`commits/${first}/pulls`, [{ number: 7, merge_commit_sha: last, head: { sha: passed } }]);
      main.mainRun(last, 'running');
      main.mainRun(first, 'missing');
      expect(main.owed().tests).toEqual(['e2e/users.spec.js']);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('still counts commits pushed on their own when a later pull request holds them too', () => {
      const main = mainBranch();
      const pushed = change(main.root, 'src/shared/a.js');
      const last = change(main.root, 'docs/b.md');
      main.mainRun(pushed, 'missing');
      main.mainRun(last, 'stopped before');
      const { sha, passed } = main.merge(['docs/a.md'], 'running');
      for (const commit of [pushed, last]) main.answer(`commits/${commit}/pulls`, [{ number: 1, merge_commit_sha: sha, head: { sha: passed } }]);
      expect(main.owed().summary).toContain(`${pushed.slice(0, 7)} was not merged from a pull request`);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('is every test unless a run of the pull request passed the tests on the code it merged', () => {
      const main = mainBranch();
      git(main.root, 'checkout', '-q', '-b', 'topic');
      const before = change(main.root, 'src/shared/a.js');
      const code = change(main.root, 'src/home.js');
      const passed = change(main.root, 'docs/a.md');
      const dropped = change(main.root, 'src/billing/a.js');
      git(main.root, 'checkout', '-q', 'main');
      git(main.root, 'merge', '-q', '--squash', passed);
      const sha = commit(main.root, 'squash');
      main.pull(sha, passed, 7);
      main.mainRun(sha, 'running');
      const skipped = [passed, 'end-to-end', 'skipped'];
      // A pull request of prose stacked on code that never passed carries it under a green gate.
      main.branchRuns(7, skipped);
      expect(main.owed().summary).toContain('no run of pull request #7 is found in which its end-to-end tests passed on the code it merged');
      main.branchRuns(7, skipped, [dropped, 'end-to-end', 'success'], [code, 'end-to-end', 'failure'], [before, 'end-to-end', 'success']);
      expect(main.owed().tests).toBe('all');
      main.branchRuns(7, skipped, [code, 'end-to-end-deployed', 'success']);
      expect(main.owed().tests).toBe('none');
    });

    // covers unit: main-branch-finds-the-passed-run-right-after-a-merge#2, main-branch-finds-the-passed-run-right-after-a-merge#3
    it('finds the run that passed the tests past a newer one whose jobs cannot be read, and names that one when none did', () => {
      const main = mainBranch();
      const { passed } = main.merge(['src/home.js'], 'running');
      main.branchRuns(1, [passed], [passed, 'end-to-end', 'success']);
      expect(main.owed().tests).toEqual(without('e2e/home.spec.js'));
      main.branchRuns(1, [passed], [passed], [passed, 'end-to-end', 'skipped']);
      const listed = join(main.bin, 'repos_acme_app_actions_workflows_pipeline.yml_runs_event_pull_request_branch_fix%2F1_per_page_10');
      const [newest] = JSON.parse(readFileSync(listed, 'utf8')).workflow_runs;
      const { tests, summary } = main.owed();
      expect(tests).toBe('all');
      expect(summary).toBe(`**Every end-to-end test runs on the main branch:** the jobs of run ${newest.id} could not be read: could not ask GitHub `
        + `(gh api repos/acme/app/actions/runs/${newest.id}/jobs?per_page=100): gh: Not Found (HTTP 404).\n\n`);
    });

    // covers unit: main-branch-finds-the-passed-run-right-after-a-merge#3
    it('is every test when the jobs of a main-branch run cannot be read, whatever passed before it', () => {
      const main = mainBranch();
      const { sha } = main.merge(['src/shared/a.js'], 'passed');
      main.merge(['docs/a.md'], 'running');
      expect(main.owed().tests).toBe('none');
      main.answer(`actions/workflows/pipeline.yml/runs?event=push&head_sha=${sha}&per_page=10`, { workflow_runs: [{ id: 900, head_sha: sha, status: 'completed' }] });
      expect(main.owed()).toMatchObject({ tests: 'all', summary: expect.stringContaining('the jobs of run 900 could not be read: ') });
    });

    // covers unit: main-branch-finds-the-passed-run-right-after-a-merge#4
    it('is nothing after a merge of prose, planned by the workflow while the run its closing started cannot be read', () => {
      const main = mainBranch({ slot: true });
      const { sha, passed } = main.merge(['docs/a.md'], 'running');
      const query = `actions/workflows/pipeline.yml/runs?event=pull_request&head_sha=${passed}&per_page=10`;
      main.answer('actions/runs/77', { workflow_id: 'pipeline.yml' });
      main.answer('actions/runs/800/jobs?per_page=100', { jobs: GATE_PASSED });
      main.answer(query, { workflow_runs: [{ id: 801, head_sha: passed, status: 'in_progress' }, { id: 800, head_sha: passed, status: 'completed' }] });
      mkdirSync(join(main.root, '.tropis'), { recursive: true });
      symlinkSync(join(blueprint, 'scripts'), join(main.root, '.tropis/scripts'));
      const step = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs.plan.steps.find(({ id }) => id === 'plan');
      const output = join(main.bin, 'output');
      const result = spawnSync('bash', ['-c', step.run], {
        cwd: main.root,
        encoding: 'utf8',
        env: {
          ...main.env, HOME: process.env.HOME, GITHUB_ACTIONS: 'true', GITHUB_RUN_ID: '77', EVENT_NAME: 'push',
          PUSH_BEFORE: main.base, PUSH_SHA: sha, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: join(main.bin, 'step-summary'),
        },
      });
      expect(result.status).toBe(0);
      expect(main.calls()).toContain('repos/acme/app/actions/runs/801/jobs?per_page=100');
      const lines = readFileSync(output, 'utf8').split('\n');
      for (const line of [`passed=${passed}`, 'unit=skipped', 'end-to-end=skipped', 'end-to-end-on=runner']) expect(lines).toContain(line);
      expect(lines).not.toContain('end-to-end-owed=yes');
      expect(main.owed().tests).toBe('none');
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('counts the tests the run that passed was given, when the branch took main in and backed it out', () => {
      const main = mainBranch();
      git(main.root, 'checkout', '-q', '-b', 'topic');
      const ran = change(main.root, 'src/home.js');
      git(main.root, 'checkout', '-q', 'main');
      main.mainRun(change(main.root, 'src/billing/a.js'), 'passed');
      git(main.root, 'checkout', '-q', 'topic');
      git(main.root, 'merge', '-q', '-m', 'take main in', 'main');
      git(main.root, 'checkout', '-q', ran, '--', 'src/billing/a.js');
      const passed = commit(main.root, 'back it out');
      git(main.root, 'checkout', '-q', 'main');
      git(main.root, 'merge', '-q', '--squash', 'topic');
      const sha = commit(main.root, 'squash');
      main.pull(sha, passed, 7);
      main.branchRuns(7, [passed, 'end-to-end', 'skipped'], [ran, 'end-to-end', 'success']);
      main.mainRun(sha, 'running');
      expect(main.owed().tests).toEqual(without('e2e/home.spec.js'));
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('asks for no such run when the change reaches no test', () => {
      const main = mainBranch();
      const { passed } = main.merge(['tools/a.js'], 'running');
      main.branchRuns(1, [passed, 'end-to-end', 'skipped']);
      expect(main.owed().summary).toContain('each of them is owed');
      expect(main.calls().some((call) => call.includes('branch='))).toBe(false);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it('is every test after a merge of prose whose pull request has no green run', () => {
      const main = mainBranch();
      const { passed } = main.merge(['docs/a.md'], 'running');
      expect(main.owed().tests).toBe('none');
      main.answer(`actions/workflows/pipeline.yml/runs?event=pull_request&head_sha=${passed}&per_page=10`, { workflow_runs: [] });
      expect(main.owed().tests).toBe('all');
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('is asked for any commit, and names the state of each run that settled nothing', () => {
      const main = mainBranch();
      const first = main.merge(['src/home.js'], 'failed');
      const second = main.merge(['src/billing/a.js'], 'cancelled');
      main.merge(['src/shared/a.js'], 'passed');
      expect(main.owed().tests).toBe('none');
      expect(main.owed().summary).toContain('**No end-to-end test is owed on the main branch:**');
      const { tests, stderr } = main.owed('--commit', second.sha);
      expect(tests).toBe('all');
      expect(stderr).toContain(`owed: ${second.sha.slice(0, 7)} adds 2; its run ran none of them\nowed: ${first.sha.slice(0, 7)} adds every test; its end-to-end run failed\n`);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#2
    it.each([
      ['GitHub refuses the runs', (main, { sha }) => rmSync(join(main.bin, `repos_acme_app_actions_workflows_pipeline.yml_runs_event_push_head_sha_${sha}_per_page_10`)),
        'could not ask GitHub', '`actions: read`'],
      ['GitHub refuses the pull requests', (main, { sha }) => rmSync(join(main.bin, `repos_acme_app_commits_${sha}_pulls`)), 'could not ask GitHub', '`pull-requests: read`'],
      ['a commit of code came from no pull request', (main, { sha }) => main.answer(`commits/${sha}/pulls`, []), 'was not merged from a pull request'],
      ['its pull request has no green run', (main, { passed }) => main.answer(`actions/workflows/pipeline.yml/runs?event=pull_request&head_sha=${passed}&per_page=10`, { workflow_runs: [] }),
        'pull request #1 has no green run at'],
      ['the commit that passed is unknown to git', (main, { sha }) => main.pull(sha, 'd'.repeat(40), 1), 'could not be fetched'],
      ['the merge holds other code than passed', (main, { sha }) => main.pull(sha, main.base, 1), 'holds other code than pull request #1 passed with'],
      ['the branch itself was pushed', (main, { sha }) => main.pull(sha, sha, 1), 'was pushed as pull request #1 had it, not merged'],
      ['no run that passed is found', (main) => { main.mainRun(main.base, 'missing'); main.answer(`commits/${main.base}/pulls`, []); },
        `no run of the main branch that passed was found in its last ${OWED_COMMITS} commits`],
    ])('is every test when %s', (_, spoil, why, permission = '') => {
      const main = mainBranch();
      const landed = main.merge(['src/home.js'], 'running');
      expect(main.owed().tests).toEqual(without('e2e/home.spec.js'));
      spoil(main, landed);
      const { tests, summary, stderr } = main.owed();
      expect(tests).toBe('all');
      expect(summary).toMatch(/^\*\*Every end-to-end test runs on the main branch:\*\* /);
      expect(summary).toContain(why);
      expect(stderr).toContain(permission);
    });

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('is nothing more after prose pushed with no pull request, and everything after a rebase merge that only ends in prose', () => {
      const main = mainBranch();
      const pushed = change(main.root, 'docs/a.md');
      main.answer(`commits/${pushed}/pulls`, []);
      main.mainRun(pushed, 'cancelled');
      expect(main.owed().tests).toBe('none');
      git(main.root, 'checkout', '-q', '-b', 'topic');
      change(main.root, 'tools/a.js');
      write(main.root, 'docs/a.md', 'last\n');
      const passed = commit(main.root, 'prose last');
      git(main.root, 'checkout', '-q', 'main');
      git(main.root, '-c', 'user.name=The host', '-c', 'user.email=host@example.com', 'cherry-pick', '--no-ff', 'topic~1', 'topic');
      const last = git(main.root, 'rev-parse', 'HEAD');
      main.pull(last, passed, 7);
      main.mainRun(last, 'running');
      const first = git(main.root, 'rev-parse', 'HEAD^');
      main.answer(`commits/${first}/pulls`, [{ number: 7, merge_commit_sha: last, head: { sha: passed } }]);
      main.mainRun(first, 'missing');
      expect(main.owed().tests).toBe('all');
    });

    it('is nothing in a project without the list, and is asked for a commit git knows', () => {
      const main = mainBranch({ list: null });
      main.merge(['src/home.js'], 'running');
      const result = runPipeline(main.root, ['owed'], { env: main.env });
      expect([result.status, result.stdout]).toEqual([0, 'end-to-end-tests=none\n']);
      expect(main.calls()).toEqual([]);
      for (const args of [['--commit', 'nowhere'], ['--commit'], ['--since', 'HEAD'], ['--commit', 'HEAD', '--commit', 'HEAD']]) {
        expect(runPipeline(main.root, ['owed', ...args], { env: main.env }).status).toBe(2);
      }
    });
  });

  it('runs none again on a pull request whose code passed already', () => {
    const { root, base } = project();
    const passed = change(root, 'src/home.js');
    change(root, 'docs/a.md');
    const planned = plan(root, base, { args: ['--passed', passed] });
    expect(planned.stages['end-to-end']).toBe('skipped');
    expect(planned.tests).toBeUndefined();
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#7
  it('changes nothing in a project without the list', () => {
    const { root, base } = project({ list: null, slot: true });
    const passed = change(root, 'src/home.js');
    const planned = plan(root, base);
    expect(planned.lines).toEqual([
      'framework=run', 'sanity=empty', 'unit=run', 'integration=empty', 'end-to-end=run', 'deploy=empty',
      'end-to-end-on=environment', 'branch=filled',
    ]);
    expect(planned.summary).toBe('');
    const pushed = plan(root, base, { event: 'push', args: ['--passed', passed] });
    expect(pushed.stages).toMatchObject({ 'end-to-end': 'skipped', 'end-to-end-on': 'runner' });
    expect(runPipeline(root, ['reach']).stdout).toBe('reach: no pipeline/end-to-end-reach.txt, so a pull request runs every end-to-end test\n');
    expect(reachFindings(root)).toEqual([]);
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#6
  it.each([
    ['tools/ ->', ':1 is not an entry: write path patterns, ->, then end-to-end tests, none or all'],
    ['tools/ none', ':1 is not an entry: write path patterns, ->, then end-to-end tests, none or all'],
    ['-> none', ':1 is not an entry: write path patterns, ->, then end-to-end tests, none or all'],
    ['tools/ -> none e2e/home.spec.js', ':1 mixes all or none with other words: each stands alone after ->'],
    ['lib/ tools/ -> none', ':1: lib/ matches no file'],
    ['tools/ -> e2e/gone.spec.js', ':1: e2e/gone.spec.js names no end-to-end test that exists'],
    ['tools/ -> src/home.js', ':1: src/home.js is not a test pipeline/end-to-end-tests.txt lists'],
    ['# nothing yet', ' has no entry'],
  ])('finds what is wrong with %j', (list, problem) => {
    const { root } = project({ list: `${list}\n` });
    expect(reachFindings(root)).toEqual([`pipeline/end-to-end-reach.txt${problem}`]);
    const said = runPipeline(root, ['reach']);
    expect([said.status, said.stderr]).toEqual([1, `pipeline/end-to-end-reach.txt${problem}\n`]);
  });

  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#6
  it('finds a list of tests that lists none', () => {
    const { root } = project({ list: 'tools/ -> none\n' });
    rmSync(join(root, 'pipeline/end-to-end-tests.txt'));
    expect(reachFindings(root)).toEqual(['pipeline/end-to-end-tests.txt lists no file of the project, so '
      + 'pipeline/end-to-end-reach.txt cannot tell which files are end-to-end tests']);
  });

  it('says how much the list covers, and with --base what the committed change would run', () => {
    const { root, base } = project();
    expect(runPipeline(root, ['reach']).stdout).toBe('reach: 5 entries, 5 end-to-end tests\nreach: no entry names e2e/users.spec.js\n');
    change(root, 'src/home.js');
    expect(runPipeline(root, ['reach', '--base', base]).stdout).toContain('**End-to-end tests this change reaches**, 1 of 5');
    git(root, 'reset', '-q', '--hard', base);
    change(root, 'docs/a.md');
    expect(runPipeline(root, ['reach', '--base', base]).stdout).toContain('reach: the end-to-end stage is skipped for this change\n');
    expect(runPipeline(root, ['reach', '--base']).status).toBe(2);
    expect(runPipeline(root, ['reach', '--head', base]).status).toBe(2);
  });

  describe('run end-to-end --tests', () => {
    const seen = (root) => readFileSync(join(root, 'seen.txt'), 'utf8');

    // covers unit: end-to-end-runs-the-tests-a-change-can-reach#2
    it('gives the stage the chosen tests, one a line, and nothing for all or without the option', () => {
      const { root } = project();
      const inherited = { env: { TROPIS_TEST_FILES: 'other.js' } };
      expect(runPipeline(root, ['run', 'end-to-end', '--tests', JSON.stringify(TESTS.slice(0, 2))], inherited).status).toBe(0);
      expect(seen(root)).toBe('e2e/billing.spec.js\ne2e/home.spec.js');
      for (const args of [['--tests', 'all'], []]) {
        expect(runPipeline(root, ['run', 'end-to-end', ...args], inherited).status).toBe(0);
        expect(seen(root)).toBe('unset');
      }
    });

    it.each([
      [['end-to-end', '--tests', ''], 'run: --tests needs all or a JSON array'],
      [['end-to-end', '--tests', '[]'], 'run: --tests needs all, or a JSON array of paths as plan prints it'],
      [['end-to-end', '--tests', 'e2e/home.spec.js'], 'run: --tests needs all, or a JSON array of paths as plan prints it'],
      [['end-to-end', '--tests', '["../x.js"]'], 'run: --tests ../x.js is not a path inside the project'],
      [['end-to-end', '--tests', '["e2e/gone.js"]'], 'run: --tests e2e/gone.js is not a file'],
      [['end-to-end', '--tests', 'all', '--tests', 'all'], 'run: unknown argument --tests'],
      [['end-to-end', '--tests', 'all', '--file', 'e2e/home.spec.js'], 'run: --tests and --file each choose the tests: give one'],
      [['unit', '--tests', 'all'], 'run: '],
      [['unit', '--summary', 'x.md'], 'run: '],
    ])('refuses %j with exit 2 and runs nothing', (args, message) => {
      const { root } = project();
      const result = runPipeline(root, ['run', ...args]);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(message);
      expect(existsSync(join(root, 'seen.txt'))).toBe(false);
    });

    // covers unit: end-to-end-runs-the-tests-a-change-can-reach#5
    it('names the tests a failed stage says failed, in its message, its annotation and the summary', () => {
      const { root } = project();
      const summary = join(root, 'summary.md');
      write(root, 'pipeline/end-to-end.sh', 'printf "e2e/home.spec.js: opens\\n\\ne2e/home.spec.js: opens\\ne2e/users.spec.js: adds one\\n" >> "$TROPIS_FAILED_TESTS"\nexit 4\n');
      const result = runPipeline(root, ['run', 'end-to-end', '--summary', summary], { env: { GITHUB_ACTIONS: 'true' } });
      expect(result.status).toBe(4);
      const said = `${FAILED_TESTS}e2e/home.spec.js: opens, e2e/users.spec.js: adds one`;
      expect(result.stderr.split('\n')).toContain(said);
      expect(result.stderr.split('\n').find((line) => line.startsWith('::error'))).toContain(said);
      expect(readFileSync(summary, 'utf8')).toBe('**End-to-end tests that failed:**\n\n- `e2e/home.spec.js: opens`\n- `e2e/users.spec.js: adds one`\n\n');
    });

    // covers unit: end-to-end-runs-the-tests-a-change-can-reach#5
    it('says when a failed stage named none, only where the project keeps the list', () => {
      for (const [list, told] of [[LIST, true], [null, false]]) {
        const { root } = project({ list });
        write(root, 'pipeline/end-to-end.sh', 'rm "$TROPIS_FAILED_TESTS"\nexit 4\n');
        const result = runPipeline(root, ['run', 'end-to-end']);
        expect(result.status).toBe(4);
        expect(result.stderr.includes('the stage named no failed test')).toBe(told);
      }
    });

    it('says nothing of tests a passing stage named', () => {
      const { root } = project();
      write(root, 'pipeline/end-to-end.sh', 'echo flaky >> "$TROPIS_FAILED_TESTS"\n');
      const result = runPipeline(root, ['run', 'end-to-end']);
      expect([result.status, result.stderr]).toEqual([0, '']);
    });
  });

  describe('in the shipped workflow', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;

    // covers unit: end-to-end-runs-the-tests-a-change-can-reach#2, end-to-end-runs-the-tests-a-change-can-reach#3
    it('passes the chosen tests to both jobs of a pull request, and starts neither when the plan says none', () => {
      expect(jobs.plan.outputs['end-to-end-tests']).toBe('${{ steps.plan.outputs.end-to-end-tests }}');
      expect(jobs.plan.steps.find((step) => step.id === 'plan').run).toContain('--event "$EVENT_NAME" --summary "$GITHUB_STEP_SUMMARY"');
      for (const id of ['end-to-end', 'end-to-end-deployed']) {
        const step = jobs[id].steps.find(({ run }) => String(run).includes('run end-to-end'));
        expect(step.env.TESTS).toMatch(/needs\.plan\.outputs\.end-to-end-tests \|\| 'all' }}$/);
      }
      // A plan of none says runner, so the deployed job does not start either.
      expect(String(jobs['end-to-end'].if)).toContain("end-to-end == 'run'");
      expect(endToEndOn({ stages: planOf({ 'end-to-end': 'none' }), branch: 'filled', event: 'pull_request', reach: true })).toBe('runner');
    });

    const OWED = 'node .tropis/scripts/pipeline.mjs owed --commit "$COMMIT" --summary "$GITHUB_STEP_SUMMARY" >> "$GITHUB_OUTPUT"';

    // covers unit: main-branch-runs-only-the-end-to-end-tests-still-owed#1
    it('asks what is owed once the job has its turn, with the whole history, and does nothing more on none', () => {
      expect(jobs.plan.outputs['end-to-end-owed']).toBe('${{ steps.plan.outputs.end-to-end-owed }}');
      for (const id of ['end-to-end', 'end-to-end-main']) {
        const { steps, concurrency } = jobs[id];
        expect(concurrency).toMatchObject({ 'cancel-in-progress': false, queue: 'max' });
        const owed = steps.findIndex((step) => step.run === OWED);
        expect(steps[owed]).toMatchObject({ id: 'owed', env: { COMMIT: '${{ github.sha }}', GH_TOKEN: '${{ github.token }}' } });
        const after = steps.filter((step, index) => index > owed && /pipeline\.mjs (branch|run) /.test(String(step.run)));
        expect(after).toHaveLength(id === 'end-to-end' ? 1 : 3);
        for (const step of after) expect(step.if).toBe("${{ steps.owed.outputs.end-to-end-tests != 'none' }}");
        expect(after.at(-1).run).toContain('--tests "$TESTS"');
        expect(after.at(-1).env.TESTS).toMatch(/^\$\{\{ steps\.owed\.outputs\.end-to-end-tests /);
      }
      expect(jobs['end-to-end-main'].steps[0].with['fetch-depth']).toBe(0);
      // A run that is no push, or owes nothing, has a group, a shallow checkout and a choice of its own.
      const whenOwed = "needs.plan.outputs.end-to-end-owed == 'yes'";
      expect(jobs['end-to-end'].steps[0].with['fetch-depth']).toBe(`\${{ ${whenOwed} && '0' || '1' }}`);
      expect(jobs['end-to-end'].concurrency.group).toBe(`\${{ ${whenOwed} && format('tropis-end-to-end-main-{0}', github.repository) `
        + "|| format('tropis-end-to-end-{0}', github.run_id) }}");
      expect(jobs['end-to-end'].steps.find((step) => step.id === 'owed').if).toBe(`\${{ ${whenOwed} }}`);
    });

    // covers unit: end-to-end-runs-the-tests-a-change-can-reach#4, end-to-end-runs-the-tests-a-change-can-reach#5
    it('runs what is owed on the merged commit in the main branch\'s own environment, one run at a time, before the gate', () => {
      const job = jobs['end-to-end-main'];
      expect(job.needs).toEqual(['plan', 'sanity', 'unit', 'integration']);
      expect(String(job.if)).toContain("github.event_name == 'push'");
      expect(String(job.if)).toContain("end-to-end-on == 'environment'");
      expect(String(jobs['end-to-end-deployed'].if)).toContain("github.event_name == 'pull_request'");
      expect(job.concurrency).toEqual({
        group: 'tropis-env-${{ github.repository }}-end-to-end-main', 'cancel-in-progress': false, queue: 'max',
      });
      expect(job.steps.filter(isProjectRun).map((step) => step.run)).toEqual([
        OWED,
        'node .tropis/scripts/pipeline.mjs branch create end-to-end-main',
        'node .tropis/scripts/pipeline.mjs branch deploy end-to-end-main',
        'node .tropis/scripts/pipeline.mjs run end-to-end --branch end-to-end-main --tests "$TESTS" --summary "$GITHUB_STEP_SUMMARY"',
        'node .tropis/scripts/coverage-summary.mjs end-to-end >> "$GITHUB_STEP_SUMMARY"',
        EVIDENCE_LINK,
        CLEAN,
      ]);
      expect(environmentName(END_TO_END_MAIN)).toBe('end-to-end-main');
      expect(jobs.gate.steps.find((step) => step.id === 'gate').env.END_TO_END_DEPLOYED)
        .toBe("${{ github.event_name == 'push' && needs.end-to-end-main.result || needs.end-to-end-deployed.result }}");
    });
  });
});

describe('installed packages', () => {
  const RUNNER = { RUNNER_OS: 'Linux', RUNNER_ARCH: 'X64', ImageOS: 'ubuntu24' };
  // Built from scratch so a machine running these tests inside GitHub Actions leaks nothing in.
  function runClean(root, args, env = {}) {
    const base = { ...process.env };
    for (const name of ['GITHUB_ENV', 'TROPIS_PACKAGES_READY', 'RUNNER_OS', 'RUNNER_ARCH', 'ImageOS', 'RUNNER_ENVIRONMENT']) delete base[name];
    return spawnSync(process.execPath, [pipeline, ...args], { cwd: root, encoding: 'utf8', env: { ...base, ...env } });
  }
  const keyOf = (stdout) => /^key=(.*)$/m.exec(stdout)[1];
  const pathsOf = (stdout) => {
    const match = /^paths<<TROPIS_KEEP_EOF\n([\s\S]*?)\nTROPIS_KEEP_EOF\n/m.exec(stdout);
    return match ? match[1].split('\n') : null;
  };
  function projectWithLocks() {
    const root = repository();
    write(root, 'pipeline/install.sh', 'npm ci\n');
    write(root, 'package-lock.json', '{"a":1}\n');
    write(root, 'web/package-lock.json', '{"b":1}\n');
    write(root, '.tropis/package-lock.json', '{"c":1}\n');
    write(root, 'vendor/node_modules/x/package-lock.json', '{"d":1}\n');
    write(root, 'README.md', 'one\n');
    commit(root, 'base');
    return root;
  }

  describe('keep', () => {
    it('keeps nothing without pipeline/install.sh', () => {
      const root = repository();
      write(root, 'package-lock.json', '{}\n');
      commit(root, 'base');
      const result = runClean(root, ['keep'], RUNNER);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('key=\n');
      expect(result.stderr).toContain('keep: no pipeline/install.sh, nothing kept');
    });

    it('keeps nothing with install.sh but no lock file and no keep.txt', () => {
      const root = repository();
      write(root, 'pipeline/install.sh', 'true\n');
      commit(root, 'base');
      const result = runClean(root, ['keep'], RUNNER);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('key=\n');
      expect(result.stderr).toContain('keep: no lock file and no pipeline/keep.txt line, nothing kept');
    });

    // covers unit: self-hosted-runners-install-packages-fresh#1, self-hosted-runners-install-packages-fresh#2
    it('keeps nothing on a self-hosted runner, and says why in its log', () => {
      const root = projectWithLocks();
      const result = runClean(root, ['keep'], { ...RUNNER, RUNNER_ENVIRONMENT: 'self-hosted' });
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('key=\n');
      expect(result.stderr).toContain("keep: a self-hosted runner (RUNNER_ENVIRONMENT=self-hosted), so GitHub's caches are skipped");
      expect(result.stderr).toContain('slower than installing fresh');
    });

    // covers unit: self-hosted-runners-install-packages-fresh#3
    it('keys a GitHub-hosted runner exactly as when the runner environment is unset', () => {
      const root = projectWithLocks();
      const unset = runClean(root, ['keep'], RUNNER);
      const hosted = runClean(root, ['keep'], { ...RUNNER, RUNNER_ENVIRONMENT: 'github-hosted' });
      expect(hosted.status).toBe(0);
      expect(hosted.stdout).toBe(unset.stdout);
      expect(keyOf(hosted.stdout)).not.toBe('');
      expect(hosted.stderr).toBe(unset.stderr);
    });

    it('keys on the runner and Node, and keeps node_modules beside each project lock file', () => {
      const root = projectWithLocks();
      const result = runClean(root, ['keep'], RUNNER);
      expect(result.status).toBe(0);
      expect(keyOf(result.stdout).startsWith(`tropis-packages-Linux-X64-ubuntu24-node${process.versions.node}-`)).toBe(true);
      expect(keyOf(result.stdout)).toMatch(/-[0-9a-f]{64}$/);
      expect(result.stdout).toBe(`key=${keyOf(result.stdout)}\npaths<<TROPIS_KEEP_EOF\nnode_modules\nweb/node_modules\nTROPIS_KEEP_EOF\n`);
    });

    it('changes the key with a lock file, install.sh or the image, and with nothing else', () => {
      const root = projectWithLocks();
      const first = keyOf(runClean(root, ['keep'], RUNNER).stdout);
      expect(keyOf(runClean(root, ['keep'], RUNNER).stdout)).toBe(first);
      write(root, 'README.md', 'two\n');
      commit(root, 'unrelated');
      expect(keyOf(runClean(root, ['keep'], RUNNER).stdout)).toBe(first);
      expect(keyOf(runClean(root, ['keep'], { ...RUNNER, ImageOS: 'ubuntu22' }).stdout)).not.toBe(first);
      write(root, 'web/package-lock.json', '{"b":2}\n');
      commit(root, 'lock');
      const afterLock = keyOf(runClean(root, ['keep'], RUNNER).stdout);
      expect(afterLock).not.toBe(first);
      write(root, 'pipeline/install.sh', 'npm ci --ignore-scripts\n');
      commit(root, 'install');
      const afterInstall = keyOf(runClean(root, ['keep'], RUNNER).stdout);
      expect(afterInstall).not.toBe(first);
      expect(afterInstall).not.toBe(afterLock);
    });

    it('keeps each path keep.txt names, last, keyed on its version file', () => {
      const root = projectWithLocks();
      write(root, 'pipeline/keep.txt', '# browsers\n\n~/.cache/ms-playwright browsers.txt\n');
      write(root, 'browsers.txt', '1\n');
      commit(root, 'keep');
      const result = runClean(root, ['keep'], RUNNER);
      expect(result.status).toBe(0);
      expect(pathsOf(result.stdout)).toEqual(['node_modules', 'web/node_modules', '~/.cache/ms-playwright']);
      write(root, 'browsers.txt', '2\n');
      commit(root, 'browsers');
      expect(keyOf(runClean(root, ['keep'], RUNNER).stdout)).not.toBe(keyOf(result.stdout));
    });

    it('fails naming a keep.txt line that is not two fields, or whose version file is missing', () => {
      const root = projectWithLocks();
      write(root, 'pipeline/keep.txt', '~/.cache/tool\n');
      commit(root, 'one field');
      const oneField = runClean(root, ['keep'], RUNNER);
      expect(oneField.status).toBe(1);
      expect(oneField.stderr).toContain('line 1');
      write(root, 'pipeline/keep.txt', '~/.cache/tool missing.txt\n');
      commit(root, 'missing');
      const missing = runClean(root, ['keep'], RUNNER);
      expect(missing.status).toBe(1);
      expect(missing.stderr).toContain('no file missing.txt');
    });
  });

  describe('the install before the first script', () => {
    function stageProject(install) {
      const root = repository();
      if (install !== undefined) write(root, 'pipeline/install.sh', install);
      write(root, 'pipeline/unit.sh', 'echo unit >> order.txt\n');
      commit(root, 'base');
      return root;
    }
    const order = (root) => readFileSync(join(root, 'order.txt'), 'utf8');

    it('runs pipeline/install.sh before the stage and marks the packages ready for later steps', () => {
      const root = stageProject('echo install > order.txt\n');
      const githubEnv = join(root, '..', `${root.split('/').at(-1)}-github-env`);
      writeFileSync(githubEnv, '');
      temps.push(githubEnv);
      const result = runClean(root, ['run', 'unit'], { GITHUB_ENV: githubEnv });
      expect(result.status).toBe(0);
      expect(order(root)).toBe('install\nunit\n');
      expect(result.stdout).toContain('install: pipeline/install.sh\n');
      expect(readFileSync(githubEnv, 'utf8')).toContain('TROPIS_PACKAGES_READY=true\n');
    });

    // covers unit: self-hosted-runners-install-packages-fresh#2
    it('runs pipeline/install.sh on a self-hosted runner, where nothing was restored', () => {
      const root = stageProject('echo install > order.txt\n');
      const result = runClean(root, ['run', 'unit'], { RUNNER_ENVIRONMENT: 'self-hosted' });
      expect(result.status).toBe(0);
      expect(order(root)).toBe('install\nunit\n');
      expect(result.stdout).toContain('install: pipeline/install.sh\n');
    });

    it('does not run pipeline/install.sh when the packages are ready', () => {
      const root = stageProject('echo install > order.txt\n');
      const result = runClean(root, ['run', 'unit'], { TROPIS_PACKAGES_READY: 'true' });
      expect(result.status).toBe(0);
      expect(order(root)).toBe('unit\n');
      expect(result.stdout).toContain('install: packages ready, pipeline/install.sh not run\n');
    });

    it('stops with the status of a failed install, without running the stage', () => {
      const root = stageProject('exit 3\n');
      const result = runClean(root, ['run', 'unit']);
      expect(result.status).toBe(3);
      expect(existsSync(join(root, 'order.txt'))).toBe(false);
      expect(result.stderr).toContain('install: pipeline/install.sh failed');
    });

    it('runs the stage as before without pipeline/install.sh', () => {
      const root = stageProject();
      const result = runClean(root, ['run', 'unit']);
      expect(result.status).toBe(0);
      expect(order(root)).toBe('unit\n');
      expect(result.stdout).not.toMatch(/^install:/m);
    });
  });
});
