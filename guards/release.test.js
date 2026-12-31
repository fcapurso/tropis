// Level: unit
/**
 * This repository's own release job: which version comes next, and how the notes'
 * Unreleased section becomes that version's section. Also what the shipped /release
 * command tells an agent drafting notes. Not shipped to projects.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import YAML from 'yaml';
import {
  checkReleased, docsReady, nextVersion, promote,
} from '../.github/scripts/release.mjs';
import {
  entry as candidateEntry, insertEntry, nextCandidate, passed as candidatePassed, recordEntry,
} from '../.github/scripts/try-candidate.mjs';
import { blocks, fillIns } from '../scripts/installed-files.js';

describe('nextVersion', () => {
  it('starts at 0.1.0 when nothing has been released, whatever the bump', () => {
    expect(nextVersion('patch', '')).toBe('0.1.0');
    expect(nextVersion('minor', '')).toBe('0.1.0');
    expect(nextVersion('major', '')).toBe('0.1.0');
  });

  it('below 1.0, a breaking release raises the middle number and anything else the last', () => {
    expect(nextVersion('major', 'v0.1.3')).toBe('0.2.0');
    expect(nextVersion('minor', 'v0.1.3')).toBe('0.1.4');
    expect(nextVersion('patch', 'v0.2.0')).toBe('0.2.1');
  });

  it('from 1.0, follows semantic versioning', () => {
    expect(nextVersion('major', 'v1.4.2')).toBe('2.0.0');
    expect(nextVersion('minor', 'v1.4.2')).toBe('1.5.0');
    expect(nextVersion('patch', 'v1.4.2')).toBe('1.4.3');
  });

  it('refuses a bump it does not know and a tag it cannot read', () => {
    expect(() => nextVersion('huge', 'v0.1.0')).toThrow(/bump/);
    expect(() => nextVersion('patch', 'release-3')).toThrow(/tag/);
  });
});

const head = '# Releases\n\nIntro.\n\n---\n\n';
const unreleased =
  '## [Unreleased]\n\n### Setting a project up\n\n- You can do X.\n\n' +
  'Checked on staging: yes\n';

describe('promote', () => {
  it('moves Unreleased under the dated version and leaves an empty Unreleased above it', () => {
    expect(promote(`${head}${unreleased}\n---\n`, '0.1.0', '2026-10-16')).toBe(
      `${head}## [Unreleased]\n\n_Nothing yet._\n\n## [0.1.0] — 2026-10-16\n\n` +
        '### Setting a project up\n\n- You can do X.\n\n' +
        'Checked on staging: yes\n\n---\n'
    );
  });

  it('keeps earlier versions below the new one', () => {
    const earlier = '## [0.1.0] — 2026-10-16\n\n- Old.\n';
    const out = promote(`${head}${unreleased}\n${earlier}`, '0.1.1', '2026-11-01');
    expect(out).toContain('## [0.1.1] — 2026-11-01\n\n### Setting a project up');
    expect(out.indexOf('## [0.1.1]')).toBeLessThan(out.indexOf('## [0.1.0]'));
    expect(out).toContain(earlier);
  });

  it('refuses notes with nothing to release', () => {
    expect(() =>
      promote(`${head}## [Unreleased]\n\n_Nothing yet._\n\n---\n`, '0.1.0', '2026-10-16')
    ).toThrow(/Nothing to release/);
  });

  it('refuses notes whose checked line still reads (ask)', () => {
    const asking = unreleased.replace(': yes', ': (ask)');
    expect(() => promote(`${head}${asking}`, '0.1.0', '2026-10-16')).toThrow(/\(ask\)/);
  });

  it('refuses a version the notes already have', () => {
    const earlier = '## [0.1.0] — 2026-10-16\n\n- Old.\n';
    expect(() => promote(`${head}${unreleased}\n${earlier}`, '0.1.0', '2026-11-01')).toThrow(
      /already/
    );
  });

  it('refuses notes without an Unreleased section', () => {
    expect(() => promote(head, '0.1.0', '2026-10-16')).toThrow(/Unreleased/);
  });
});

describe('checkReleased', () => {
  const promoted = promote(`${head}${unreleased}\n---\n`, '0.2.0', '2026-10-31');

  it('passes on notes promoted to the version it is given', () => {
    expect(() => checkReleased(promoted, '0.2.0')).not.toThrow();
  });

  it('refuses notes whose Unreleased section still holds notes', () => {
    expect(() => checkReleased(`${head}${unreleased}\n## [0.2.0] — 2026-10-31\n\n- Old.\n`, '0.2.0')).toThrow(
      /still holds notes/,
    );
  });

  it('refuses a version the notes do not name as the newest', () => {
    expect(() => checkReleased(promoted, '0.3.0')).toThrow(/newest version in the notes is 0\.2\.0, not 0\.3\.0/);
  });

  it('refuses a version not of the form X.Y.Z', () => {
    expect(() => checkReleased(promoted, 'v0.2.0')).toThrow(/of the form X\.Y\.Z/);
    expect(() => checkReleased(promoted, '0.2')).toThrow(/of the form X\.Y\.Z/);
  });

  it('refuses notes with no version below Unreleased', () => {
    expect(() => checkReleased(`${head}## [Unreleased]\n\n_Nothing yet._\n\n---\n`, '0.2.0')).toThrow(
      /no version section/,
    );
  });
});

// Backs main-is-gated-by-the-host (and supersedes the third criterion of
// release-job-checks-the-commit-it-tags) and release-tags-the-notes-commit: the own steps of
// the check job and then of the release job, read from ci.yml and run in a scratch repository
// whose self-check is a stub and whose origin is a bare repository beside it, so nothing real
// is checked or pushed. The notes reach main already promoted; the check job is given the
// commit that carries them, checks it is on main and that its notes name the version. The
// release job, in a checkout of its own, tags that commit and pushes only the tag.
describe('the release and its checks', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const workflow = YAML.parse(readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'));
  const { check, release: tagging } = workflow.jobs;
  const firstOwn = check.steps.findIndex((st) => String(st.uses ?? '').startsWith('actions/setup-node')) + 1;
  // Both jobs' steps in the order they run: a failure in the first job skips the second.
  const after = [...check.steps.slice(firstOwn), ...tagging.steps];
  const tagJobStart = check.steps.length - firstOwn;
  const commitStep = after.findIndex((st) => st.id === 'commit');
  const notesStep = after.findIndex((st) => st.id === 'notes');
  const budgetStep = after.findIndex((st) => st.id === 'budget');
  const checkStep = after.findIndex((st) => (st.run ?? '').trim() === 'bash scripts/check-blueprint.sh');
  const tagStep = after.findIndex((st) => (st.run ?? '').includes('git tag'));

  // covers unit: this-repositorys-checks-cannot-write#1
  it('commits nothing, pushes only the tag, and checks before it tags, in a job that can only read', () => {
    expect(Object.keys(workflow.jobs)).toEqual(['check', 'release', 'docs']);
    expect(check.permissions).toEqual({ contents: 'read' });
    expect(tagging.permissions).toEqual({ contents: 'write' });
    expect(tagging.needs).toBe('check');
    expect(tagging.steps).toHaveLength(2);
    expect(tagging.steps[0].uses).toMatch(/^actions\/checkout@/);
    expect(tagging.steps[0].with).toEqual({ ref: '${{ inputs.commit }}' });
    const inputs = workflow.on.workflow_dispatch.inputs;
    expect(Object.keys(inputs)).toEqual(['version', 'commit']);
    expect(inputs.version.required).toBe(true);
    expect(inputs.commit.required).toBe(true);
    const runs = [...check.steps, ...tagging.steps].map((st) => st.run ?? '').join('\n');
    expect(runs).not.toContain('git commit');
    const pushes = runs.split('\n').map((l) => l.trim()).filter((l) => l.includes('git push'));
    expect(pushes).toEqual(['git push origin "v$VERSION"']);
    expect(commitStep).toBeGreaterThanOrEqual(0);
    expect(notesStep).toBeGreaterThan(commitStep);
    expect(checkStep).toBeGreaterThan(notesStep);
    expect(checkStep).toBeLessThan(tagJobStart);
    expect(tagStep).toBeGreaterThan(tagJobStart);
    expect(budgetStep).toBeGreaterThan(notesStep);
    expect(budgetStep).toBeLessThan(tagStep);
    for (const st of after.slice(commitStep)) {
      expect(st).not.toHaveProperty('if');
      expect(st).not.toHaveProperty('continue-on-error');
    }
    for (const job of [check, tagging]) {
      expect(job).not.toHaveProperty('if');
      expect(job).not.toHaveProperty('continue-on-error');
    }
  });

  // Runs both jobs' steps after setup-node, each job in its own checkout, in a fresh scratch
  // world: a first commit with notes not yet promoted, then the notes commit that promotes
  // them to 0.2.0, both pushed to main. The stub self-check records the commit it saw.
  // `commit` picks what the run is given: 'notes', 'parent' (the first commit), 'side' (a
  // commit on a branch never merged), 'short' (a seven-character hash); `later` adds a
  // commit to main after the notes commit, pushed, which the check job's checkout then
  // starts on. `ruleWords` is how many words rules/a.md holds, against a budget of 10.
  const release = ({
    checkExit = 0, version = '0.2.0', tagFirst = false, commit = 'notes', later = false, ruleWords = 3,
  } = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'release-job-'));
    const origin = join(dir, 'origin.git');
    const work = join(dir, 'work');
    const git = (cwd, ...args) => {
      const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
        cwd,
        encoding: 'utf8',
      });
      if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
      return r.stdout.trim();
    };
    try {
      git(dir, 'init', '-q', '--bare', origin);
      git(dir, 'init', '-q', '-b', 'main', work);
      const notes = join(work, 'RELEASES.md');
      writeFileSync(notes, `${head}${unreleased}\n---\n`);
      mkdirSync(join(work, '.github/scripts'), { recursive: true });
      copyFileSync(join(root, '.github/scripts/release.mjs'), join(work, '.github/scripts/release.mjs'));
      copyFileSync(join(root, '.github/scripts/rule-budget.mjs'), join(work, '.github/scripts/rule-budget.mjs'));
      writeFileSync(join(work, '.github/rule-budgets.json'), JSON.stringify({ 'rules/a.md': 10 }));
      mkdirSync(join(work, 'rules'));
      writeFileSync(join(work, 'rules/a.md'), `${Array(ruleWords).fill('word').join(' ')}\n`);
      mkdirSync(join(work, 'scripts'));
      const stub = join(work, 'scripts/check-blueprint.sh');
      writeFileSync(stub, `#!/usr/bin/env bash\ngit rev-parse HEAD > "${join(dir, 'checked')}"\nexit ${checkExit}\n`);
      chmodSync(stub, 0o755);
      git(work, 'add', '-A');
      git(work, 'commit', '-qm', 'docs(release): notes still unreleased');
      const parent = git(work, 'rev-parse', 'HEAD');
      writeFileSync(notes, promote(`${head}${unreleased}\n---\n`, '0.2.0', '2026-10-31'));
      git(work, 'commit', '-qam', 'docs(release): promote the notes to 0.2.0');
      const notesCommit = git(work, 'rev-parse', 'HEAD');
      git(work, 'remote', 'add', 'origin', origin);
      git(work, 'push', '-q', 'origin', 'main');
      git(work, 'checkout', '-q', '-b', 'side');
      writeFileSync(join(work, 'side.txt'), 'unmerged\n');
      git(work, 'add', '-A');
      git(work, 'commit', '-qm', 'work on a side branch');
      const sideCommit = git(work, 'rev-parse', 'HEAD');
      git(work, 'checkout', '-q', 'main');
      let laterCommit = null;
      if (later) {
        writeFileSync(join(work, 'later.txt'), 'merged after the notes\n');
        git(work, 'add', '-A');
        git(work, 'commit', '-qm', 'feat: work merged after the notes');
        git(work, 'push', '-q', 'origin', 'main');
        laterCommit = git(work, 'rev-parse', 'HEAD');
      }
      if (tagFirst) git(work, 'tag', 'v0.2.0');
      const start = git(origin, 'rev-parse', 'main');
      const given = { notes: notesCommit, parent, side: sideCommit, short: notesCommit.slice(0, 7) }[commit];

      for (const st of after) {
        expect(Object.keys(st.env ?? {}).filter((k) => k !== 'VERSION' && k !== 'COMMIT')).toEqual([]);
      }
      let stoppedAt = -1;
      let output = '';
      const tagged = join(dir, 'tagged');
      for (const [i, st] of after.entries()) {
        if (i === tagJobStart) {
          // What the release job's checkout step gives it: the commit alone, no tag or branch.
          git(dir, 'init', '-q', tagged);
          git(tagged, 'remote', 'add', 'origin', origin);
          git(tagged, 'fetch', '-q', '--no-tags', '--depth=1', `file://${origin}`, given);
          git(tagged, 'checkout', '-q', '--detach', 'FETCH_HEAD');
        }
        if (!st.run) continue;
        const r = spawnSync('bash', ['-e', '-c', st.run], {
          cwd: i < tagJobStart ? work : tagged,
          encoding: 'utf8',
          // The job's own output and summary files, never those of a run this guard is in.
          env: {
            ...process.env,
            VERSION: version,
            COMMIT: given,
            GITHUB_OUTPUT: join(dir, 'output'),
            GITHUB_STEP_SUMMARY: join(dir, 'summary'),
          },
        });
        output = `${r.stdout}${r.stderr}`;
        if (r.status !== 0) {
          stoppedAt = i;
          break;
        }
      }
      let checked = null;
      try {
        checked = readFileSync(join(dir, 'checked'), 'utf8').trim();
      } catch {}
      const onOrigin = (...args) => spawnSync('git', args, { cwd: origin, encoding: 'utf8' }).stdout.trim();
      return {
        stoppedAt,
        output,
        start,
        notesCommit,
        checked,
        workHead: git(work, 'rev-parse', 'HEAD'),
        originMain: git(origin, 'rev-parse', 'main'),
        originTags: git(origin, 'tag', '--list', 'v*'),
        originTagCommit: onOrigin('rev-parse', 'v0.2.0^{commit}'),
        taggedAfterLater: laterCommit ? onOrigin('tag', '--contains', laterCommit) : null,
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('tags the commit it is given, not the head of main, and pushes only the tag', () => {
    const r = release({ later: true });
    expect(r.stoppedAt).toBe(-1);
    expect(r.start).not.toBe(r.notesCommit);
    expect(r.originMain).toBe(r.start);
    expect(r.checked).toBe(r.notesCommit);
    expect(r.originTagCommit).toBe(r.notesCommit);
    expect(r.taggedAfterLater).toBe('');
  });

  it('refuses a commit that is not on main, before the self-check', () => {
    const r = release({ commit: 'side' });
    expect(r.stoppedAt).toBe(commitStep);
    expect(r.output).toMatch(/is not on main/);
    expect(r.checked).toBeNull();
    expect(r.originTags).toBe('');
  });

  it('refuses a short hash, before the self-check', () => {
    const r = release({ commit: 'short' });
    expect(r.stoppedAt).toBe(commitStep);
    expect(r.output).toMatch(/not a full commit hash/);
    expect(r.checked).toBeNull();
    expect(r.originTags).toBe('');
  });

  // covers unit: rule-pruning-keeps-pace#2
  it('tags nothing when a rule file is over its word budget', () => {
    const r = release({ ruleWords: 11 });
    expect(budgetStep).toBeGreaterThanOrEqual(0);
    expect(r.stoppedAt).toBe(budgetStep);
    expect(r.output).toMatch(/rules\/a\.md holds \d+ words, \d+ over its budget of \d+/);
    expect(r.originTags).toBe('');
  });

  it('refuses a commit whose notes do not name the version, before the self-check', () => {
    const r = release({ commit: 'parent' });
    expect(r.stoppedAt).toBe(notesStep);
    expect(r.output).toMatch(/still holds notes/);
    expect(r.checked).toBeNull();
    expect(r.originTags).toBe('');
  });

  it('tags the commit main holds when that is the notes commit', () => {
    const r = release();
    expect(r.stoppedAt).toBe(-1);
    expect(r.originMain).toBe(r.start);
    expect(r.workHead).toBe(r.notesCommit);
    expect(r.checked).toBe(r.start);
    expect(r.originTagCommit).toBe(r.start);
  });

  it('pushes nothing when the self-check fails', () => {
    const r = release({ checkExit: 1 });
    expect(checkStep).toBeGreaterThanOrEqual(0);
    expect(r.stoppedAt).toBe(checkStep);
    expect(r.originTags).toBe('');
    expect(r.originMain).toBe(r.start);
  });

  it('refuses a version the notes do not name, before the self-check', () => {
    const r = release({ version: '0.3.0' });
    expect(r.stoppedAt).toBe(notesStep);
    expect(r.checked).toBeNull();
    expect(r.originTags).toBe('');
  });

  it('refuses a version already tagged', () => {
    const r = release({ tagFirst: true });
    expect(r.stoppedAt).toBe(notesStep);
    expect(r.checked).toBeNull();
    expect(r.originTags).toBe('');
  });
});

// Backs tropis-releases-publish-its-user-docs: once the tag is pushed, ci.yml calls the
// shipped tropis-docs.yml with the tagged commit, when the installed release can build the
// site under userDocs.root; nothing else builds the documentation.
describe('the docs job', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const workflow = YAML.parse(readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'));

  // covers unit: tropis-releases-publish-its-user-docs#1
  it('calls tropis-docs.yml with the tagged commit after the release job, when it can publish', () => {
    const docs = workflow.jobs.docs;
    expect(docs.needs).toEqual(['check', 'release']);
    expect(docs.if).toBe("needs.check.outputs.docs == 'true'");
    expect(docs.uses).toBe('./.github/workflows/tropis-docs.yml');
    expect(docs.with).toEqual({ commit: '${{ inputs.commit }}' });
    expect(docs.secrets).toBe('inherit');
    expect(docs.permissions).toEqual({ contents: 'write' });
    const { steps, outputs } = workflow.jobs.check;
    expect(outputs).toEqual({ docs: '${{ steps.docs.outputs.publish }}' });
    expect(steps.find((st) => st.id === 'docs').run.trim()).toBe('node .github/scripts/release.mjs docs-ready');
  });

  // covers unit: tropis-releases-publish-its-user-docs#3
  it('runs only when started by hand, and the pipeline builds no documentation', () => {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    const pipeline = readFileSync(join(root, '.github/workflows/pipeline.yml'), 'utf8');
    expect(pipeline).not.toContain('tropis-docs.yml');
    expect(pipeline).not.toContain('user-docs.mjs');
  });
});

// Backs tropis-releases-publish-its-user-docs: whether the release installed at the tagged
// commit builds the site under userDocs.root, in scratch project folders.
describe('docsReady', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const project = ({ script = null, settings = null, installed = null } = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-ready-'));
    mkdirSync(join(dir, '.tropis/scripts'), { recursive: true });
    if (script === 'source') {
      for (const file of ['user-docs.mjs', 'user-docs-languages.mjs', 'user-docs-words.mjs', 'user-docs-search.mjs', 'stage-secrets.mjs']) copyFileSync(join(root, 'scripts', file), join(dir, '.tropis/scripts', file));
    } else if (script !== null) writeFileSync(join(dir, '.tropis/scripts/user-docs.mjs'), script);
    if (settings !== null) writeFileSync(join(dir, '.tropis/project.json'), JSON.stringify(settings));
    if (installed !== null) writeFileSync(join(dir, '.tropis/installed.json'), JSON.stringify(installed));
    return dir;
  };
  const older = 'export function settingsOf() { return { off: [] }; }\n';
  const atRoot = { userDocs: { root: '/tropis/' } };

  // covers unit: tropis-releases-publish-its-user-docs#1
  it('publishes only where the installed user-docs.mjs builds under the configured root', async () => {
    expect(await docsReady(project())).toEqual({ publish: false, why: 'the installed release has no user-docs.mjs' });
    expect(await docsReady(project({ script: older }))).toEqual({ publish: true, why: '' });
    expect(await docsReady(project({ script: older, settings: { userDocs: { root: '/' } } })))
      .toEqual({ publish: true, why: '' });
    const old = await docsReady(project({ script: older, settings: atRoot, installed: { version: 'v0.14.0' } }));
    expect(old.publish).toBe(false);
    expect(old.why).toMatch(/v0\.14\.0.*\/tropis\//);
    expect((await docsReady(project({ script: older, settings: atRoot }))).why).toMatch(/an older release/);
    expect(await docsReady(project({ script: 'source', settings: atRoot }))).toEqual({ publish: true, why: '' });
  });

  // covers unit: tropis-releases-publish-its-user-docs#1
  it('writes the answer to GITHUB_OUTPUT and why not to the job summary', () => {
    const dir = project({ script: older, settings: atRoot, installed: { version: 'v0.14.0' } });
    const output = join(dir, 'output');
    const summary = join(dir, 'summary');
    const r = spawnSync(process.execPath, [join(root, '.github/scripts/release.mjs'), 'docs-ready'], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary },
    });
    expect(r.status).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe('publish=false\n');
    expect(readFileSync(summary, 'utf8')).toMatch(/^The documentation was not built: .*v0\.14\.0.*\. The first release tagged with a newer release installed publishes it\.\n/);
    expect(r.stdout).toMatch(/The documentation was not built/);
    const ready = project({ script: 'source', settings: atRoot });
    const ok = spawnSync(process.execPath, [join(root, '.github/scripts/release.mjs'), 'docs-ready'], {
      cwd: ready, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: join(ready, 'output'), GITHUB_STEP_SUMMARY: join(ready, 'summary') },
    });
    expect(ok.status).toBe(0);
    expect(readFileSync(join(ready, 'output'), 'utf8')).toBe('publish=true\n');
    expect(existsSync(join(ready, 'summary'))).toBe(false);
  });
});

// Backs tropis-releases-publish-its-user-docs: this repository's own upload for
// `user-docs.mjs publish`, run in a scratch clone whose origin is a bare repository beside
// it, so nothing real is pushed.
describe('the gh-pages publish script', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const ident = {
    GIT_AUTHOR_NAME: 'tropis-docs', GIT_AUTHOR_EMAIL: 'docs@example.com',
    GIT_COMMITTER_NAME: 'tropis-docs', GIT_COMMITTER_EMAIL: 'docs@example.com',
  };
  const run = (cwd, cmd, args, env = {}) => spawnSync(cmd, args, {
    cwd, encoding: 'utf8', env: { ...process.env, ...ident, ...env },
  });
  const git = (cwd, ...args) => {
    const r = run(cwd, 'git', args);
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const put = (dir, files) => {
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    }
  };

  // A bare origin; a project clone holding the script; gh-pages seeded with `seed` when
  // given; a built folder holding `built`.
  const world = (seed, built) => {
    const dir = mkdtempSync(join(tmpdir(), 'publish-docs-'));
    const origin = join(dir, 'origin.git');
    const project = join(dir, 'project');
    git(dir, 'init', '-q', '--bare', origin);
    git(dir, 'init', '-q', '-b', 'main', project);
    mkdirSync(join(project, 'pipeline/docs'), { recursive: true });
    copyFileSync(join(root, 'pipeline/docs/publish.sh'), join(project, 'pipeline/docs/publish.sh'));
    git(project, 'add', '-A');
    git(project, 'commit', '-qm', 'the project');
    git(project, 'remote', 'add', 'origin', origin);
    git(project, 'push', '-q', 'origin', 'main');
    let seeded = null;
    if (seed) {
      const pages = join(dir, 'pages');
      git(dir, 'init', '-q', '-b', 'gh-pages', pages);
      put(pages, seed);
      git(pages, 'add', '-A');
      git(pages, 'commit', '-qm', 'docs: an earlier version');
      git(pages, 'push', '-q', origin, 'gh-pages');
      seeded = git(pages, 'rev-parse', 'HEAD');
    }
    const out = join(dir, 'out');
    put(out, built);
    const publish = () => run(project, 'bash', ['pipeline/docs/publish.sh', out], { TROPIS_DOCS_REMOTE: '' });
    const onPages = (...args) => run(origin, 'git', args).stdout.trim();
    return { dir, origin, project, seeded, publish, onPages };
  };

  const built = {
    '0.16/b.html': 'b 0.16\n',
    'latest/b.html': 'b latest\n',
    'index.html': 'new index\n',
    'versions.json': '{"latest":"0.16"}\n',
  };

  // covers unit: tropis-releases-publish-its-user-docs#2
  it('replaces the built version, latest/, index.html and versions.json, and keeps every other version', () => {
    const w = world({
      '0.15/a.html': 'a 0.15\n',
      '0.16/stale.html': 'stale\n',
      'latest/a.html': 'a latest\n',
      'latest/old.html': 'old\n',
      'index.html': 'old index\n',
      'versions.json': '{"latest":"0.15"}\n',
    }, built);
    try {
      const r = w.publish();
      expect({ status: r.status, stderr: r.status === 0 ? '' : r.stderr }).toEqual({ status: 0, stderr: '' });
      expect(r.stdout).toMatch(/publish\.sh: pushed [0-9a-f]+ to gh-pages: /);
      expect(w.onPages('ls-tree', '-r', '--name-only', 'gh-pages').split('\n').sort()).toEqual([
        '.nojekyll', '0.15/a.html', '0.16/b.html', 'index.html', 'latest/b.html', 'versions.json',
      ]);
      expect(w.onPages('show', 'gh-pages:0.15/a.html')).toBe('a 0.15');
      expect(w.onPages('show', 'gh-pages:latest/b.html')).toBe('b latest');
      expect(w.onPages('show', 'gh-pages:index.html')).toBe('new index');
      expect(w.onPages('show', 'gh-pages:versions.json')).toBe('{"latest":"0.16"}');
      expect(w.onPages('rev-parse', 'gh-pages^')).toBe(w.seeded);
      expect(git(w.project, 'worktree', 'list').split('\n')).toHaveLength(1);
      expect(git(w.project, 'status', '--porcelain')).toBe('');
    } finally {
      rmSync(w.dir, { recursive: true, force: true });
    }
  });

  // covers unit: tropis-releases-publish-its-user-docs#2
  it('creates gh-pages with no parent when there is none, holding only the built folder', () => {
    const w = world(null, built);
    try {
      const r = w.publish();
      expect({ status: r.status, stderr: r.status === 0 ? '' : r.stderr }).toEqual({ status: 0, stderr: '' });
      expect(w.onPages('ls-tree', '-r', '--name-only', 'gh-pages').split('\n').sort()).toEqual([
        '.nojekyll', '0.16/b.html', 'index.html', 'latest/b.html', 'versions.json',
      ]);
      expect(w.onPages('rev-list', '--count', 'gh-pages')).toBe('1');
      expect(git(w.project, 'worktree', 'list').split('\n')).toHaveLength(1);
    } finally {
      rmSync(w.dir, { recursive: true, force: true });
    }
  });

  // covers unit: tropis-releases-publish-its-user-docs#2
  it('pushes nothing when gh-pages already holds the same documentation', () => {
    const w = world(null, built);
    try {
      expect(w.publish().status).toBe(0);
      const first = w.onPages('rev-parse', 'gh-pages');
      const r = w.publish();
      expect(r.status).toBe(0);
      expect(r.stdout).toMatch(/already holds/);
      expect(w.onPages('rev-parse', 'gh-pages')).toBe(first);
    } finally {
      rmSync(w.dir, { recursive: true, force: true });
    }
  });

  // covers unit: tropis-releases-publish-its-user-docs#2
  it('refuses a folder with no versions.json, and leaves no worktree when the push fails', () => {
    const w = world(null, { '0.16/b.html': 'b\n' });
    try {
      const r = w.publish();
      expect(r.status).not.toBe(0);
      expect(r.stderr).toMatch(/versions\.json/);
      put(join(w.dir, 'out'), { 'versions.json': '{}\n' });
      const failed = run(w.project, 'bash', ['pipeline/docs/publish.sh', join(w.dir, 'out')], {
        TROPIS_DOCS_REMOTE: join(w.dir, 'nowhere.git'),
      });
      expect(failed.status).not.toBe(0);
      expect(git(w.project, 'worktree', 'list').split('\n')).toHaveLength(1);
    } finally {
      rmSync(w.dir, { recursive: true, force: true });
    }
  });
});

// Backs release-notes-read-as-the-reader-would: the drafting stage sets the shape a
// reader can act on. Each phrase is one instruction; rewording one means updating it here.
// Backs a-release-says-what-changed-briefly as well: the steps by hand in full, each
// change in a sentence or two, and a small correction only where it would be noticed.
describe('the /release drafting stage', () => {
  // Whitespace is collapsed so re-wrapping the markdown does not fail the check.
  const command = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
    'utf8'
  );
  const stage3 = command.slice(
    command.indexOf('## Stage 3'),
    command.indexOf('## Stage 4')
  ).replace(/\s+/g, ' ');

  it.each([
    ['a summary first', 'A summary of two or three sentences'],
    ['what to do by hand next', 'What they must do by hand comes next'],
    ['the by-hand steps numbered', 'Number the steps'],
    ['optional steps marked inside the bold lead', 'Optional:'],
    ['the by-hand steps in full', 'These steps are written in full, however short the rest is'],
    ['each change in one or two sentences', 'Each change that matters to them in one or two sentences'],
    ['the how left to a link', 'The how is one link away'],
    ['two sentences at most, the lead included', 'Two sentences at most, and a bold lead counts as one of them'],
    ['a small correction only where it would be noticed', 'A small correction only where someone taking the release would notice it'],
    ['other fixes left out and reported', 'Leave every other fix out, and list it under `Dropped:` in Stage 4'],
    ['the notes kept short, never the steps', 'shorten the changes, never the steps'],
    ['internal terms spelled out', 'Spell out every term'],
    ['changes that do nothing for the reader left out', 'Leave out a change that changes nothing for them'],
    ['dropped changes reported', 'say in Stage 4 that you dropped it'],
    ['paths checked where the reader has them', 'against where the reader actually has it'],
    ['accumulated notes rewritten to the shape', 'rewrite the whole section to the shape above'],
  ])('asks for %s', (_, phrase) => {
    expect(stage3).toContain(phrase);
  });
});

// Backs the README step in /release: refresh first, and ask rather than stop or proceed
// silently when the page is still behind.
describe('the /release README stage', () => {
  const command = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
    'utf8'
  );
  const stage = command.slice(
    command.indexOf('## Stage 1b'),
    command.indexOf('## Stage 2')
  ).replace(/\s+/g, ' ');

  it.each([
    ['it runs only after pre-flight', 'Only after pre-flight has passed'],
    ['manual skips the stage', 'At `manual`, skip this stage'],
    ['an unknown level still refreshes', 'or a level that is none of these — run `/refresh-readme`'],
    ['the push carries only the README commit', 'the push carries only that commit'],
    ['a recorded check is pushed too', 'or the settings file recording a check that found nothing to change — push it'],
    ['a refresh that could not judge is reported', 'stopped before it could judge the page, say why'],
    ['a README still behind asks', 'ask whether to release anyway'],
    ['a no stops the release', 'On no, stop'],
    ['a yes goes on and is remembered', 'On yes, go on, and remember what is behind for Stage 4'],
  ])('says %s', (_, phrase) => {
    expect(stage).toContain(phrase);
  });

  it('sits between pre-flight and scope', () => {
    const at = command.indexOf('## Stage 1b');
    expect(at).toBeGreaterThan(command.indexOf('## Stage 1 —'));
    expect(at).toBeLessThan(command.indexOf('## Stage 2'));
    expect(command).not.toContain('## Stage 0');
  });
});

// Backs release-notes-cover-a-restaged-commit: every way back to staging for a newer
// commit passes through a redraft of the notes, so a release cannot ship a change its
// notes never mention.
describe('the /release way back to staging', () => {
  const command = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
    'utf8'
  ).replace(/\s+/g, ' ');
  const at = command.indexOf('## Back to staging for a newer commit');
  const section = command.slice(at, command.indexOf('## Stage 7'));

  it('has a section between resuming at staging and the promotion', () => {
    expect(at).toBeGreaterThan(command.indexOf('## Resume at staging'));
    expect(at).toBeLessThan(command.indexOf('## Stage 7'));
  });

  // covers unit: staging-checks-a-tagged-release-candidate#2
  // covers unit: staging-checks-a-tagged-release-candidate#5
  it.each([
    ['what merged since the notes commit', "git log <notes commit>..origin/main --format='%h|%s|%(trailers:key=Implements,valueonly)'"],
    ['the notes commit, which the opening defines', "which is since the version's notes commit"],
    ['the backlog mapping', 'Map it onto the backlog as Stage 2 does'],
    ['nothing for readers keeps the notes and names the commits', 'naming each commit and why, keep the notes'],
    ['a redraft to the drafting shape', "Stage 3's shape"],
    ['a redraft of the same version section', "Write those changes into the version's section"],
    ['the version kept', "The version stays, and staging's run gives the newer commit the next candidate number"],
    ['the bump worked out again', 'Work the bump out again'],
    ['a higher version only on the developer\'s word', 'the same one, unless the window now needs a higher one and the developer raises it'],
    ['the developer confirms', 'Confirm with the developer as Stage 4 does'],
    ['staging gets the commit carrying the redraft', 'the commit that landed the redraft'],
  ])('says %s', (_, phrase) => {
    expect(section).toContain(phrase);
  });

  it('is the only place that goes to step 1 with the head of the main branch', () => {
    const elsewhere = command.slice(0, at) + command.slice(at + section.length);
    expect(elsewhere).not.toMatch(/head of (`origin\/main`|the main branch)/);
    expect(elsewhere.split('go *Back to staging for a newer commit*').length - 1).toBe(3);
    expect(elsewhere).toContain('`/release` goes *Back to staging for a newer commit*');
  });
});

describe('the pipeline offer', () => {
  const text = (rel) => readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '..', rel),
    'utf8',
  ).replace(/\s+/g, ' ');
  const bootstrap = text('commands/bootstrap.md');
  const update = text('commands/update.md');
  const workflow = text('framework/workflow.md');
  const offers = text('templates/optional-features.yaml');

  it('tells bootstrap where the caller template and the host commands are', () => {
    expect(bootstrap).toContain('.tropis/templates/pipeline-caller.yml');
    expect(bootstrap).toContain('pipeline.mjs commands');
  });

  it('tells an update how to offer the pipeline and how to adopt it', () => {
    expect(update).toContain('node .tropis/scripts/optional-features.mjs');
    expect(offers).toContain('(tropis|project)-pipeline');
    for (const step of [
      "move each check the project's CI runs today into",
      'list the prose in',
      'push a branch, open a pull request, and read the run summary',
      'Once it is green, delete the old workflows whose work moved',
    ]) {
      expect(offers).toContain(step);
    }
  });

  it('asks bootstrap for the gate, and never applies it', () => {
    expect(bootstrap).toContain(
      'gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json',
    );
    expect(bootstrap).toContain('Allow auto-merge');
    expect(bootstrap).toContain('"ungated": "<reason>"');
    expect(bootstrap).toContain('never run it yourself');
  });

  // covers unit: update-offers-how-to-adopt-each-new-feature#6
  it('has the update offer the gate with the optional features, and never apply it', () => {
    expect(update).not.toContain('main-branch-ruleset.json');
    expect(offers).toContain('--input .tropis/templates/main-branch-ruleset.json');
    expect(offers).toContain('Never apply the ruleset yourself');
    expect(offers).toContain('"ungated": "<reason>"');
  });

  it('creates every branch in a worktree of its own, never in the main checkout', () => {
    expect(update).not.toContain('git switch -c');
    expect(update).toContain('-b update/<target> <the starting point>');
    expect(update).toContain('From here on, run every command in that worktree');
    expect(workflow).toContain(
      'A session creates its branch in a worktree of its own, never in the main checkout.',
    );
    expect(workflow).toContain('-b plan/<id>-<slug> origin/main');
  });

  it('release and refresh-board use a pull request on a gated main', () => {
    for (const command of [text('commands/release.md'), text('commands/refresh-board.md')]) {
      expect(
        command.includes('gh pr merge <N> --auto --squash') || command.includes('merges itself'),
      ).toBe(true);
    }
  });

  it('says an auto-merge does not wait where no check is required', () => {
    expect(workflow).toContain(
      'Where the host marks no check as required, its auto-merge merges at once.',
    );
  });
});

describe('the gate in the workflow', () => {
  const workflow = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../framework/workflow.md'),
    'utf8',
  ).replace(/\s+/g, ' ');

  it('says nothing goes directly to main where it is gated', () => {
    expect(workflow).toContain('Where the main branch is gated, nothing goes directly to');
  });

  it('names the pull request that merges itself', () => {
    expect(workflow).toContain('gh pr merge <N> --auto --squash');
  });

  it('has the dispatching session wait for the status change to merge', () => {
    expect(workflow).toContain('waits until it has merged before the executor starts');
  });

  it('sees a pull request set to merge itself through to a green main branch', () => {
    expect(workflow).toContain('then run `node .tropis/scripts/main-status.mjs --pull-request <N>`');
    expect(workflow).toContain('Setting auto-merge does not finish the job');
    const release = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
      'utf8',
    ).replace(/\s+/g, ' ');
    expect(release.split('node .tropis/scripts/main-status.mjs --pull-request <N>').length - 1)
      .toBeGreaterThanOrEqual(2);
  });

  it('keeps the direct-to-main list for a main that is not gated', () => {
    expect(workflow).toContain('Where it is not gated, what may go directly to');
  });

  // covers unit: claim-steps-cover-an-ungated-project#1
  it('says how a claim lands where the main branch is not gated, in the claim step and in Branching', () => {
    const delivering = workflow.slice(workflow.indexOf('## Delivering a backlog item'));
    const claim = delivering.slice(delivering.indexOf(' 2. Claim it'), delivering.indexOf(' 3. Build the plan'));
    expect(claim).toContain('Where the main branch is not gated, there is no queue and no token');
    expect(claim).toContain('run the overlap check again and push again');
    const branching = workflow.slice(workflow.indexOf('**Where it is not gated, what may go'), workflow.indexOf('**What may skip a pull request'));
    expect(branching).toContain('**The paperwork queue is not for this project.**');
    for (const said of [
      'Where `to-main` answers `yes` for every file in it',
      '`git push origin HEAD:main`',
      '`git fetch origin && git rebase origin/main`** and push again',
      'first run the overlap check again and amend the commit with what it writes',
      'While it says `(a hold)`',
      'the host itself refuses the push',
      'never pushed straight to `main`',
    ]) expect(branching).toContain(said);
  });

  // covers unit: subagent-probe-calls-can-be-read#1
  // covers unit: subagent-probe-calls-can-be-read#2
  it('says where the calls of a probe run as a subagent are read, and what the check rests on without them', () => {
    const from = workflow.indexOf("**Where the tool's command line is not signed in**");
    const clause = workflow.slice(from, workflow.indexOf('**Keep the probe to the route', from));
    for (const said of ['`list_events`', '`CLAUDE_CODE_REMOTE_SESSION_ID`', '`parent_tool_use_id`', '/subagents/agent-<agent id>.jsonl']) {
      expect(clause).toContain(said);
    }
    expect(clause).toContain('**Where neither can be opened, say so in the record.**');
    expect(clause).toContain('is inconclusive, never a pass');
  });

  it('calls a check that passes on a rerun with nothing changed a bug', () => {
    expect(workflow).toContain('A check that passes on a rerun with nothing changed is a bug');
  });

  it('retries no failed check automatically', () => {
    expect(workflow).toContain('Nothing retries a failed check automatically');
  });

  it('leaves the remote branch to the host setting, since auto-merge deletes none', () => {
    expect(workflow).toContain('Automatically delete head branches');
  });
});

describe('the /release steps', () => {
  const command = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
    'utf8',
  );
  const flat = command.replace(/\s+/g, ' ');
  const workflow = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../framework/workflow.md'),
    'utf8',
  ).replace(/\s+/g, ' ');
  const section = (from, to) => {
    const at = command.indexOf(from);
    expect(at).toBeGreaterThanOrEqual(0);
    const end = to ? command.indexOf(to, at) : command.length;
    expect(end).toBeGreaterThan(at);
    return command.slice(at, end).replace(/\s+/g, ' ');
  };

  it('runs staging slot during pre-flight', () => {
    expect(section('## Stage 1 —', '## Stage 1b')).toContain(
      'node .tropis/scripts/pipeline.mjs staging slot',
    );
  });

  // covers unit: release-waits-for-the-main-branch-end-to-end-tests#5
  it('asks what holds the commit in pre-flight, and again before a redraft, and stops there', () => {
    const asks = 'node .tropis/scripts/pipeline.mjs release-hold';
    expect(section('## Stage 1 —', '## Stage 1b')).toContain(`${asks} \`\`\` Stop on exit 1, before any draft`);
    const back = section('## Back to staging for a newer commit', '## Stage 7');
    const at = back.indexOf(`run \`${asks} origin/main\`, and stop on exit 1`);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(back.indexOf('**Otherwise redraft.**'));
  });

  // covers unit: missing-translation-is-seen-before-a-release#5
  it('checks the user documentation during pre-flight, stops on a missing page and asks about old translations', () => {
    const stage1 = section('## Stage 1 —', '## Stage 1b');
    const at = stage1.indexOf("Where docs/user/ holds pages outside any language's folder, and an index.md there or in one: ```bash node .tropis/scripts/user-docs.mjs check ```");
    expect(at).toBeGreaterThan(0);
    expect(stage1.slice(at)).toMatch(/Stop on exit 1 .* a page is missing in one language/);
    expect(stage1.slice(at)).toContain('Where it says the clone is shallow, run `git fetch --unshallow`');
    expect(stage1.slice(at)).toContain('Where it names translations older than their page, show them and ask whether to release with them as they are. On no, stop');
  });

  // covers unit: staging-checks-a-tagged-release-candidate#4
  it('names both endings of the notes in the drafting stage, and never says the check passed before it ran', () => {
    const stage3 = section('## Stage 3', '## Stage 4');
    expect(stage3).toContain('Checked on staging: no — this project does not deploy to staging');
    expect(stage3).toContain('Checked on staging before release; the tag v<version> holds the result.');
    expect(stage3).not.toContain('Checked on staging: yes');
  });

  it('computes the version itself and says whether there is a staging step', () => {
    const stage4 = section('## Stage 4', '## Stage 5');
    expect(stage4).toContain('Version: <current> → <next>');
    expect(stage4).toContain('Staging: step 1, then promote · none — pipeline/staging/ is empty, promote only');
    expect(command).not.toContain('the pipeline computes the number');
  });

  // covers unit: staging-checks-a-tagged-release-candidate#5
  it('resumes a version in the notes that no release tag names, and says what an earlier flow left', () => {
    const opening = section('You are running `/release`.', '## Stage 1 —');
    expect(opening).toContain("The newest version's section has no `v<version>` tag");
    expect(opening).toContain('never makes one');
    // Not the last commit that touched the notes: a project may add to Unreleased as it goes.
    expect(opening).toContain("git log -1 --format=%H --basic-regexp --grep='^chore(release): <version>' origin/main -- <notes file>");
    expect(opening).toContain('**A release dropped after a candidate keeps its version.**');
    for (const old of ['(after staging)', '(after the candidate)', 'Checked on staging: yes', 'Checked on the release candidate: yes']) {
      expect(opening).toContain(old);
    }
    const resume = section('## Resume at staging', '## Back to staging');
    expect(resume).toContain("git tag --list 'v<version>-rc.*' --sort=-v:refname");
    expect(resume).toContain('staging deploy of `<candidate>`');
    // A fix has usually merged elsewhere: without the pull, the steps read old files.
    expect(resume).toContain('`git pull --ff-only`');
    expect(resume).toContain('`origin/release/<version>-check`');
    // A run that failed before it tagged leaves no candidate: its fix must not be missed.
    expect(resume).toContain('Where anything has, a fix for such a run among it, go *Back to staging for a newer commit*');
    expect(section('## Stage 3', '## Stage 4')).toContain('Without such a line it is not this command\'s draft');
    expect(section('## Stage 4', '## Stage 5')).toContain(
      '**A version drafted and never released, as Stage 3 tells it, is used again**',
    );
  });

  it('holds fourteen named fill-ins, the old names as was names, and no unnamed block', () => {
    const named = fillIns(command);
    expect(named.map((f) => f.name)).toEqual([
      'run-from', 'notes-file', 'readers', 'breaking', 'version-files', 'first-release',
      'promote-trigger', 'staging-trigger', 'staging-workflow', 'runs-url',
      'before-preflight', 'breaking-notes', 'notes-also', 'published',
    ]);
    const was = Object.fromEntries(named.map((f) => [f.name, f.was]));
    expect(was['promote-trigger']).toEqual(['trigger', 'release-trigger']);
    expect(was['staging-trigger']).toEqual(['candidate-trigger']);
    expect(was['runs-url']).toEqual(['where-the-run-is-watched']);
    expect(named.every((f) => f.purpose.length > 0)).toBe(true);
    expect(blocks(command)).toHaveLength(named.length);
  });

  it('prints the two steps by their plain names, step 1 before the check and step 2 last', () => {
    expect(flat).toContain('Step 1 of 2 — deploy to staging');
    expect(flat).toContain('Step 2 of 2 — promote to production');
    const order = ['## Stage 5', '## Step 1', '## Stage 6', '## Resume at staging', '## Stage 7', '## Step 2']
      .map((heading) => command.indexOf(heading));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  // covers unit: staging-checks-a-tagged-release-candidate#1
  it('commits the version with the notes before staging, whether or not there is one', () => {
    const stage5 = section('## Stage 5', '## Step 1');
    const both = stage5.slice(0, stage5.indexOf('**Filled slot'));
    expect(both).toContain('chore(release): <version>');
    expect(both).toContain('every version file');
    expect(both).toContain('Bump: <bump>');
    expect(stage5).toContain('**Filled slot — then step 1.** Go to *Step 1*.');
    expect(stage5.slice(stage5.indexOf('**Empty slot'))).toContain('go to *Step 2*');
  });

  it('finds the staging run by its commit, waits for it, and reads its summary', () => {
    const step1 = section('## Step 1', '## Stage 6');
    expect(step1).toContain('gh run list --workflow <staging workflow> --event workflow_dispatch');
    expect(step1).toContain('`displayTitle` contains the full hash');
    expect(step1).toContain('gh run watch <id> --exit-status');
    expect(step1).toContain('gh run view <id> --log');
    expect(step1).toContain('### Deploy to staging');
    expect(step1).toContain('staging deploy of `<candidate>` at `<short hash>`');
  });

  it('drafts the check as /manual-check does, by-hand list first', () => {
    const stage6 = section('## Stage 6', '## Resume at staging');
    expect(stage6).toContain('/manual-check');
    expect(stage6).toContain('`pending` before anything is run');
    expect(stage6).toContain('staging deploy of `<candidate>` at `<short hash>`');
    expect(stage6).toContain('*By hand* list comes first');
  });

  // covers unit: staging-checks-a-tagged-release-candidate#3
  it('lands only the check after a pass, and hands step 2 the last candidate\'s own commit', () => {
    const stage7 = section('## Stage 7', '## Step 2');
    expect(stage7).toContain('**No pull request sets a version or moves notes after the check.**');
    expect(stage7).toContain('any file outside `docs/verification/`');
    expect(stage7).toContain('git rev-parse <candidate>^{commit}');
    expect(stage7).toContain('node .tropis/scripts/main-status.mjs --pull-request <N>');
    expect(stage7).not.toContain('Step 2 of 2');
    expect(command).not.toMatch(/promotion pull request|--staged|--allow/);
  });

  it('prints the promote trigger only in step 2, and never runs a trigger', () => {
    for (const [from, to] of [['## Step 1', '## Stage 6'], ['## Stage 6', '## Resume at staging'],
      ['## Resume at staging', '## Stage 7'], ['## Stage 7', '## Step 2']]) {
      expect(section(from, to)).not.toContain('promote trigger');
    }
    const step2 = section('## Step 2');
    expect(step2).toContain('the promote trigger');
    expect(step2).toContain('Give the merge token back first');
    expect(step2).toContain('promote check');
    expect(step2).toContain('pushes only the tag');
    expect(flat).toContain('an agent must not run a trigger');
    expect(flat).toContain('You never run a trigger, deploy, or tag');
  });

  it('states the promote step in the workflow document', () => {
    expect(workflow).toContain(
      'node .tropis/scripts/pipeline.mjs promote check <commit> --version <X.Y.Z> --message <file>',
    );
    expect(workflow).toContain('It never commits and never pushes a branch');
    expect(workflow).toContain('git tag -a v<X.Y.Z> <commit> -F <file>');
    expect(workflow).toContain("The release is the candidate's own commit");
    expect(workflow).toContain('A release dropped after a candidate keeps its version');
    expect(workflow).not.toContain('promotion pull request');
    expect(workflow).toContain('A promote pipeline never writes to the main branch');
    expect(workflow).toContain('Only a tag of the form `vX.Y.Z` is a release');
    expect(workflow).not.toContain('The tag sits one commit above');
  });

  it('the operator guide says how to apply the gate and how to opt out', () => {
    const guide = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), '../templates/README.md'),
      'utf8',
    ).replace(/\s+/g, ' ');
    expect(guide).toContain(
      'gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json',
    );
    expect(guide).toContain('"ungated": "<the reason>"');
  });

  it('says only a vX.Y.Z tag counts as a release in the operator guide', () => {
    const guide = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), '../templates/README.md'),
      'utf8',
    ).replace(/\s+/g, ' ');
    expect(guide).toContain(
      'Only a tag of the form `vX.Y.Z`, such as `v1.4.0`, counts as a release',
    );
    expect(guide).not.toContain('highest tag matching `v*`');
  });
});

describe('the /release README stage outcomes', () => {
  const command = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
    'utf8',
  );

  it('records every README outcome in the Stage 4 summary', () => {
    const stage4 = command.slice(
      command.indexOf('## Stage 4'),
      command.indexOf('## Stage 5')
    );
    for (const value of ['README: <refreshed', 'up to date', 'behind, released anyway', 'not kept by Tropis']) {
      expect(stage4).toContain(value);
    }
  });
});

describe('the /release last release', () => {
  const command = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../commands/release.md'),
    'utf8',
  );
  const stage2 = command.slice(command.indexOf('## Stage 2'), command.indexOf('## Stage 3'));
  const open = stage2.indexOf('```bash\n');
  const start = open + '```bash\n'.length;
  const body = stage2.slice(start, stage2.indexOf('\n```', start));

  const temps = [];
  afterEach(() => {
    for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function repo() {
    const dir = mkdtempSync(join(tmpdir(), 'tropis-last-release-'));
    temps.push(dir);
    const git = (...args) => {
      const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
        cwd: dir,
        encoding: 'utf8',
      });
      if (result.status !== 0) throw new Error(`${args.join(' ')}\n${result.stderr}`);
    };
    git('init', '-q', '-b', 'main');
    return { dir, git };
  }

  function run(dir) {
    return spawnSync('bash', ['-c', body], { cwd: dir, encoding: 'utf8' });
  }

  it('counts from the last vX.Y.Z tag, past pre-release tags after it', () => {
    const { dir, git } = repo();
    git('commit', '--allow-empty', '-qm', 'a');
    git('tag', 'v1.0.0-rc.1');
    git('commit', '--allow-empty', '-qm', 'b');
    git('tag', 'v1.0.0');
    git('commit', '--allow-empty', '-qm', 'c');
    git('tag', 'v1.1.0-rc.1');
    git('commit', '--allow-empty', '-qm', 'd');
    git('tag', 'v2');
    expect(run(dir).stdout).toBe('v1.0.0\n');
  });

  it('says there is no previous release when only other tags exist', () => {
    const { dir, git } = repo();
    git('commit', '--allow-empty', '-qm', 'only');
    git('tag', 'v1.0.0-rc.1');
    expect(run(dir).stdout).toBe('NO_PREVIOUS_TAG\n');
  });

  it('leaves out a release the commit does not contain', () => {
    const { dir, git } = repo();
    git('commit', '--allow-empty', '-qm', 'a');
    git('tag', 'v1.0.0');
    git('branch', 'other');
    git('checkout', '-q', 'other');
    git('commit', '--allow-empty', '-qm', 'side');
    git('tag', 'v1.1.0');
    git('checkout', '-q', 'main');
    git('commit', '--allow-empty', '-qm', 'later');
    expect(run(dir).stdout).toBe('v1.0.0\n');
  });

  it('says the last release is the highest vX.Y.Z tag this commit contains', () => {
    expect(stage2.replace(/\s+/g, ' ')).toContain(
      'the highest tag of the form `vX.Y.Z` that this commit contains',
    );
  });
});

describe('/next and /release where gh pr is refused', () => {
  const text = (rel) => readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '..', rel),
    'utf8',
  ).replace(/\s+/g, ' ');
  const next = text('commands/next.md');
  const release = text('commands/release.md');
  const workflow = text('framework/workflow.md');
  const LIST = "gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100'";

  it('runs no gh pr command that GraphQL alone answers, other than through the script', () => {
    for (const command of [next, release]) {
      for (const refused of ['gh pr list', 'gh pr view', 'gh pr create', 'mergeCommit']) {
        expect(command).not.toContain(refused);
      }
    }
    expect(next).not.toContain('gh pr merge');
    // Once, in the sentence that says what auto-merge.mjs runs.
    expect(release.split('gh pr merge').length - 1).toBe(1);
    expect(release).toContain('It runs `gh pr merge <N> --auto --squash`, and only where');
  });

  it('lists open pull requests through the REST pulls route', () => {
    // /next lists the plan branches on origin through git instead, on any host (FW-118).
    expect(next).not.toContain('gh api');
    expect(next).toContain('plan branches on `origin`');
    expect(release).toContain(LIST);
  });

  it('opens, sets to merge and reads a pull request by routes a cloud session answers', () => {
    expect(release).toContain("gh api -X POST 'repos/{owner}/{repo}/pulls'");
    expect(release).toContain('node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>');
    expect(release).toContain("gh api 'repos/{owner}/{repo}/pulls/<N>' --jq .merge_commit_sha");
  });

  it('gives a session where gh pr is refused the same commands in the workflow', () => {
    expect(workflow).toContain('**Where `gh pr` is refused.**');
    expect(workflow).toContain('node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>');
    expect(workflow).toContain("gh api -X POST 'repos/{owner}/{repo}/pulls'");
    expect(workflow).not.toContain('with its own GitHub tools in place of `gh pr merge`');
  });
});

describe('try-candidate', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const SLOW = 60000;

  it('takes the next free candidate number of the version, ignoring other versions', () => {
    expect(nextCandidate([], '1.2.3')).toBe('v1.2.3-rc.1');
    expect(nextCandidate(['v1.2.3-rc.2', 'v1.2.30-rc.9'], '1.2.3')).toBe('v1.2.3-rc.3');
    expect(nextCandidate(['v1.2.4-rc.5', 'v1.2.3', 'v1x2x3-rc.7'], '1.2.3')).toBe('v1.2.3-rc.1');
  });

  it('passes on a safe verdict and exit 0 only', () => {
    expect(candidatePassed('check-version: p holds v1; taking v2 is safe.\nmore', 0)).toBe(true);
    expect(candidatePassed('check-version: p holds v1; taking v2 is safe with these steps.\n', 0)).toBe(true);
    expect(candidatePassed('check-version: p holds v1; taking v2 is not now.\n', 0)).toBe(false);
    expect(candidatePassed('check-version: p holds v1; taking v2 is safe.\n', 1)).toBe(false);
  });

  const LOG_HEAD = '# Manual verification log\n\nIntro.\n\n## Entries\n\n';
  const OLD = '### 2026-01-02 — Second (Setup)\n\n- **Result:** pass\n\n### 2026-01-01 — First (Setup)\n\n- **Result:** pass\n';

  it('puts a new entry first under the Entries heading, one blank line apart', () => {
    const out = insertEntry(`${LOG_HEAD}${OLD}`, '### 2026-01-03 — New (Setup)\n\n- **Result:** pass\n');
    expect(out).toBe(`${LOG_HEAD}### 2026-01-03 — New (Setup)\n\n- **Result:** pass\n\n${OLD}`);
    expect(() => insertEntry('# A log\n\nNo heading.\n', 'x')).toThrow('the log has no "## Entries" heading');
  });

  const ENTRY_ARGS = {
    date: '2026-01-03', tag: 'v0.2.0-rc.1', commit: 'a'.repeat(40), output: 'check-version: p is safe.\n', passed: true,
  };

  // covers unit: candidate-try-runs-in-a-cloud-session#3
  it('names the run at the end of the entry\'s Change line when it is given one', () => {
    const change = (text) => text.split('\n').find((line) => line.startsWith('- **Change:**'));
    expect(change(candidateEntry({ ...ENTRY_ARGS, run: 'https://example.invalid/runs/1' })))
      .toMatch(/by `\.github\/scripts\/try-candidate\.mjs`, in https:\/\/example\.invalid\/runs\/1$/);
    expect(change(candidateEntry(ENTRY_ARGS))).toMatch(/by `\.github\/scripts\/try-candidate\.mjs`$/);
  });

  // covers unit: candidate-try-runs-in-a-cloud-session#3
  it('records an entry first under Entries and says whether it passed, and refuses text that is not one', () => {
    const passing = recordEntry(`${LOG_HEAD}${OLD}`, candidateEntry(ENTRY_ARGS));
    expect(passing).toMatchObject({ tag: 'v0.2.0-rc.1', passed: true });
    expect(passing.log).toBe(insertEntry(`${LOG_HEAD}${OLD}`, candidateEntry(ENTRY_ARGS)));
    const failing = recordEntry(`${LOG_HEAD}${OLD}`, candidateEntry({ ...ENTRY_ARGS, output: 'check-version: p is not now.\n', passed: false }));
    expect(failing).toMatchObject({ tag: 'v0.2.0-rc.1', passed: false });
    expect(() => recordEntry(LOG_HEAD, '### 2026-01-03 — Something else (Setup)\n\n- **Result:** pass\n')).toThrow('not a release candidate entry');
    expect(() => recordEntry(LOG_HEAD, 'no heading\n')).toThrow('not a release candidate entry');
  });

  // covers unit: update-check-runs-the-projects-own-checks#4, update-check-runs-the-projects-own-checks#5
  it('tags origin/main with the next candidate, pushes it, runs that tag\'s check against a clone and logs the result', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'try-candidate-test-'));
    try {
      const gitIn = (cwd, ...args) => {
        const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
        if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
        return r.stdout;
      };
      const origin = join(tmp, 'origin.git');
      const repo = join(tmp, 'repo');
      const seen = join(tmp, 'seen.txt');
      gitIn(tmp, 'init', '-q', '--bare', origin);
      mkdirSync(join(repo, 'docs'), { recursive: true });
      mkdirSync(join(repo, 'scripts'), { recursive: true });
      mkdirSync(join(repo, '.github/scripts'), { recursive: true });
      writeFileSync(
        join(repo, 'docs/verification-log.md'),
        `${LOG_HEAD}### 2026-01-01 — An earlier check (Setup)\n\n- **Result:** pass\n`,
      );
      const fake = (verdict) => `import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const own = join(dirname(fileURLToPath(import.meta.url)), '..');
const tags = execFileSync('git', ['-C', own, 'tag', '--points-at', 'HEAD'], { encoding: 'utf8' });
writeFileSync(${JSON.stringify(seen)}, process.argv[2] + '\\n' + tags);
console.log('check-version: ' + process.argv[2] + ' holds v0.1.0; taking v0.2.0-rc.1 is ${verdict}.');
`;
      writeFileSync(join(repo, 'scripts/check-version.mjs'), fake('safe'));
      copyFileSync(join(repoRoot, '.github/scripts/try-candidate.mjs'), join(repo, '.github/scripts/try-candidate.mjs'));
      gitIn(repo, 'init', '-q', '-b', 'main');
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '-qm', 'start');
      gitIn(repo, 'remote', 'add', 'origin', origin);
      gitIn(repo, 'push', '-q', 'origin', 'main');
      gitIn(repo, 'tag', 'v0.2.0-rc.1');
      gitIn(repo, 'push', '-q', 'origin', 'refs/tags/v0.2.0-rc.1');
      gitIn(repo, 'tag', '-d', 'v0.2.0-rc.1');
      const globalConfig = join(tmp, 'gitconfig');
      writeFileSync(globalConfig, '[user]\n\tname = t\n\temail = t@t\n');
      const run = (cwd, ...args) => spawnSync('node', ['.github/scripts/try-candidate.mjs', ...args], {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, GIT_CONFIG_GLOBAL: globalConfig, TMPDIR: tmp },
        timeout: SLOW - 10000,
      });
      // As in the workflow: the tag is made and pushed in one checkout and tried in another.
      const tryIt = () => {
        const tagging = mkdtempSync(join(tmp, 'tagging-'));
        gitIn(tmp, 'clone', '-q', '-b', 'main', origin, tagging);
        const tagged = run(tagging, 'tag', '0.2.0');
        expect(tagged.stderr).toBe('');
        expect(tagged.status).toBe(0);
        expect(tagged.stdout).toMatch(/^v0\.2\.0-rc\.\d+\n$/);
        return run(repo, 'try', tagged.stdout.trim());
      };
      const remoteTag = (tag) => gitIn(repo, 'ls-remote', '--tags', 'origin')
        .split('\n').find((line) => line.endsWith(`refs/tags/${tag}^{}`));
      const firstEntry = () => {
        const log = readFileSync(join(repo, 'docs/verification-log.md'), 'utf8');
        return log.slice(log.indexOf('## Entries')).split('\n### ')[1];
      };

      const head = gitIn(repo, 'rev-parse', 'HEAD').trim();
      const r = tryIt();
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('try-candidate: v0.2.0-rc.2 passed on this repository');
      expect(remoteTag('v0.2.0-rc.2')).toBe(`${head}\trefs/tags/v0.2.0-rc.2^{}`);
      const [given, ...tagsSeen] = readFileSync(seen, 'utf8').split('\n');
      expect(tagsSeen).toContain('v0.2.0-rc.2');
      expect(resolve(given)).not.toBe(resolve(repo));
      expect(firstEntry()).toContain('Release candidate v0.2.0-rc.2 taken by this repository (Setup)');
      expect(firstEntry()).toContain('- **Result:** pass\n');
      expect(gitIn(repo, 'rev-parse', 'HEAD').trim()).toBe(head);

      writeFileSync(join(repo, 'scripts/check-version.mjs'), fake('not now'));
      gitIn(repo, 'commit', '-qam', 'the first entry, and a check that says not now');
      gitIn(repo, 'push', '-q', 'origin', 'main');
      const failing = tryIt();
      expect(failing.status).toBe(1);
      expect(failing.stdout).toContain('try-candidate: v0.2.0-rc.3 failed on this repository');
      expect(remoteTag('v0.2.0-rc.3')).toBe(`${gitIn(repo, 'rev-parse', 'HEAD').trim()}\trefs/tags/v0.2.0-rc.3^{}`);
      expect(firstEntry()).toContain('Release candidate v0.2.0-rc.3');
      expect(firstEntry()).toContain('- **Result:** fail — check-version: ');
      expect(firstEntry()).toContain('is not now.');
      const log = readFileSync(join(repo, 'docs/verification-log.md'), 'utf8');
      expect(log.indexOf('v0.2.0-rc.3')).toBeLessThan(log.indexOf('Release candidate v0.2.0-rc.2'));
      expect(log.indexOf('Release candidate v0.2.0-rc.2')).toBeLessThan(log.indexOf('An earlier check'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, SLOW);

  // covers integration: candidate-try-runs-in-a-cloud-session#3
  it('tags the commit it is given, writes the entry to a file naming the run, and records an entry from a file', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'try-candidate-test-'));
    try {
      const gitIn = (cwd, ...args) => {
        const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
        if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
        return r.stdout;
      };
      const origin = join(tmp, 'origin.git');
      const repo = join(tmp, 'repo');
      gitIn(tmp, 'init', '-q', '--bare', origin);
      mkdirSync(join(repo, 'docs'), { recursive: true });
      mkdirSync(join(repo, 'scripts'), { recursive: true });
      mkdirSync(join(repo, '.github/scripts'), { recursive: true });
      writeFileSync(join(repo, 'docs/verification-log.md'), `${LOG_HEAD}### 2026-01-01 — An earlier check (Setup)\n\n- **Result:** pass\n`);
      writeFileSync(
        join(repo, 'scripts/check-version.mjs'),
        "console.log('check-version: ' + process.argv[2] + ' holds v0.1.0; taking v0.2.0-rc.1 is safe.');\n",
      );
      copyFileSync(join(repoRoot, '.github/scripts/try-candidate.mjs'), join(repo, '.github/scripts/try-candidate.mjs'));
      gitIn(repo, 'init', '-q', '-b', 'main');
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '-qm', 'start');
      const earlier = gitIn(repo, 'rev-parse', 'HEAD').trim();
      writeFileSync(join(repo, 'later.txt'), 'later\n');
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '-qm', 'later');
      gitIn(repo, 'remote', 'add', 'origin', origin);
      gitIn(repo, 'push', '-q', 'origin', 'main');
      gitIn(repo, 'checkout', '-q', '-b', 'side');
      writeFileSync(join(repo, 'side.txt'), 'side\n');
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '-qm', 'not on main');
      const offMain = gitIn(repo, 'rev-parse', 'HEAD').trim();
      gitIn(repo, 'checkout', '-q', 'main');
      const globalConfig = join(tmp, 'gitconfig');
      writeFileSync(globalConfig, '[user]\n\tname = t\n\temail = t@t\n');
      const run = (...args) => spawnSync('node', ['.github/scripts/try-candidate.mjs', ...args], {
        cwd: repo,
        encoding: 'utf8',
        env: { ...process.env, GIT_CONFIG_GLOBAL: globalConfig, TMPDIR: tmp },
        timeout: SLOW - 10000,
      });
      const remoteTags = () => gitIn(repo, 'ls-remote', '--tags', 'origin');
      const entryFile = join(tmp, 'candidate-entry.md');
      const url = 'https://example.invalid/runs/1';

      const off = run('tag', '0.2.0', '--commit', offMain);
      expect(off.status).toBe(1);
      expect(off.stderr).toContain(`${offMain} is not on origin/main.`);
      expect(remoteTags()).toBe('');

      const missing = run('try', 'v0.2.0-rc.1');
      expect(missing.status).toBe(1);
      expect(missing.stderr).toBe('try-candidate: origin has no tag v0.2.0-rc.1.\n');

      const tagged = run('tag', '0.2.0', '--commit', earlier);
      expect(tagged.stderr).toBe('');
      expect(tagged.status).toBe(0);
      expect(tagged.stdout).toBe('v0.2.0-rc.1\n');
      expect(existsSync(entryFile)).toBe(false);
      const r = run('try', 'v0.2.0-rc.1', '--entry', entryFile, '--run', url);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      expect(remoteTags()).toContain(`${earlier}\trefs/tags/v0.2.0-rc.1^{}`);
      const written = readFileSync(entryFile, 'utf8');
      const log = readFileSync(join(repo, 'docs/verification-log.md'), 'utf8');
      expect(log.slice(log.indexOf('## Entries')).startsWith(`## Entries\n\n${written}`)).toBe(true);
      expect(written).toContain(`, in ${url}`);

      // Record into a fresh copy of the log: the entry first, and the exit says the result.
      writeFileSync(join(repo, 'docs/verification-log.md'), `${LOG_HEAD}${OLD}`);
      const recorded = run('record', entryFile);
      expect(recorded.status).toBe(0);
      expect(recorded.stdout).toContain('try-candidate: recorded v0.2.0-rc.1, which passed on this repository');
      expect(readFileSync(join(repo, 'docs/verification-log.md'), 'utf8')).toBe(insertEntry(`${LOG_HEAD}${OLD}`, written));
      const failed = join(tmp, 'failed-entry.md');
      writeFileSync(failed, candidateEntry({ ...ENTRY_ARGS, output: 'check-version: p is not now.\n', passed: false }));
      expect(run('record', failed).status).toBe(1);
      const other = join(tmp, 'other.md');
      writeFileSync(other, 'not an entry\n');
      const refused = run('record', other);
      expect(refused.status).toBe(2);
      expect(refused.stderr).toContain('not a release candidate entry');
      expect(run('record', join(tmp, 'missing.md')).status).toBe(2);
      for (const wrong of [
        [], ['record'], ['0.2.0'], ['tag'], ['tag', 'v0.2.0'], ['tag', '0.2.0', '--commit', 'abc'],
        ['tag', '0.2.0', '--entry', 'x'], ['try', '0.2.0'], ['try', 'v0.2.0-rc.1', '--entry'],
        ['try', 'v0.2.0-rc.1', '--commit', earlier],
      ]) expect([wrong, run(...wrong).status]).toEqual([wrong, 2]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, SLOW);

  // covers integration: verification-log-entries-do-not-collide#2
  it('writes its entry as a file of docs/verification/ when the folder exists, in a try and a record', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'try-candidate-test-'));
    try {
      const gitIn = (cwd, ...args) => {
        const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
        if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
        return r.stdout;
      };
      const origin = join(tmp, 'origin.git');
      const repo = join(tmp, 'repo');
      const folder = join(repo, 'docs/verification');
      gitIn(tmp, 'init', '-q', '--bare', origin);
      mkdirSync(folder, { recursive: true });
      mkdirSync(join(repo, 'scripts'), { recursive: true });
      mkdirSync(join(repo, '.github/scripts'), { recursive: true });
      writeFileSync(join(folder, 'README.md'), '# Manual verification\n');
      writeFileSync(
        join(repo, 'scripts/check-version.mjs'),
        "console.log('check-version: ' + process.argv[2] + ' holds v0.1.0; taking v0.2.0-rc.1 is safe.');\n",
      );
      copyFileSync(join(repoRoot, '.github/scripts/try-candidate.mjs'), join(repo, '.github/scripts/try-candidate.mjs'));
      gitIn(repo, 'init', '-q', '-b', 'main');
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '-qm', 'start');
      gitIn(repo, 'remote', 'add', 'origin', origin);
      gitIn(repo, 'push', '-q', 'origin', 'main');
      const globalConfig = join(tmp, 'gitconfig');
      writeFileSync(globalConfig, '[user]\n\tname = t\n\temail = t@t\n');
      const run = (...args) => spawnSync('node', ['.github/scripts/try-candidate.mjs', ...args], {
        cwd: repo,
        encoding: 'utf8',
        env: { ...process.env, GIT_CONFIG_GLOBAL: globalConfig, TMPDIR: tmp },
        timeout: SLOW - 10000,
      });
      const entryFile = join(tmp, 'candidate-entry.md');

      expect(run('tag', '0.2.0').status).toBe(0);
      const r = run('try', 'v0.2.0-rc.1', '--entry', entryFile);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      const files = readdirSync(folder).filter((f) => f !== 'README.md');
      expect(files).toHaveLength(1);
      expect(files[0]).toMatch(/^\d{4}-\d{2}-\d{2}-release-candidate-v0-2-0-rc-1\.md$/);
      expect(readFileSync(join(folder, files[0]), 'utf8')).toBe(readFileSync(entryFile, 'utf8'));
      expect(r.stdout).toContain(`try-candidate: v0.2.0-rc.1 passed on this repository; the entry is in docs/verification/${files[0]}`);
      expect(existsSync(join(repo, 'docs/verification-log.md'))).toBe(false);

      rmSync(join(folder, files[0]));
      const recordedFile = join(tmp, 'recorded.md');
      writeFileSync(recordedFile, candidateEntry(ENTRY_ARGS));
      const recorded = run('record', recordedFile);
      expect(recorded.stderr).toBe('');
      expect(recorded.status).toBe(0);
      expect(readdirSync(folder).sort()).toEqual(['2026-01-03-release-candidate-v0-2-0-rc-1.md', 'README.md']);
      expect(readFileSync(join(folder, '2026-01-03-release-candidate-v0-2-0-rc-1.md'), 'utf8')).toBe(candidateEntry(ENTRY_ARGS));
      expect(recorded.stdout).toContain(
        'try-candidate: recorded v0.2.0-rc.1, which passed on this repository; the entry is in docs/verification/2026-01-03-release-candidate-v0-2-0-rc-1.md',
      );
      expect(existsSync(join(repo, 'docs/verification-log.md'))).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, SLOW);

  // covers unit: candidate-try-runs-in-a-cloud-session#1, this-repositorys-checks-cannot-write#1
  it('has a workflow started by hand only, that tags the commit with its own token, then tries it with one that can only read and publishes the entry', () => {
    const workflow = YAML.parse(readFileSync(join(repoRoot, '.github/workflows/try-candidate.yml'), 'utf8'));
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(Object.keys(workflow.on.workflow_dispatch.inputs).sort()).toEqual(['commit', 'version']);
    expect(workflow['run-name']).toBe('Try v${{ inputs.version }} on ${{ inputs.commit }}');
    expect(Object.keys(workflow.jobs)).toEqual(['tag', 'try']);
    const { tag, try: trying } = workflow.jobs;
    const runOf = (job) => job.steps.find((step) => (step.run ?? '').includes('.github/scripts/try-candidate.mjs'));
    expect(tag.permissions).toEqual({ contents: 'write' });
    expect(runOf(tag).run).toContain('tag=$(node .github/scripts/try-candidate.mjs tag "$VERSION" --commit "$COMMIT")');
    expect(tag.outputs).toEqual({ tag: '${{ steps.tag.outputs.tag }}' });
    expect(runOf(tag).id).toBe('tag');
    expect(trying.needs).toBe('tag');
    expect(trying.permissions).toEqual({ contents: 'read' });
    expect(runOf(trying).env).toEqual({ TAG: '${{ needs.tag.outputs.tag }}' });
    expect(runOf(trying).run).toContain('try-candidate.mjs try "$TAG"');
    for (const option of ['--entry', '--run']) expect(runOf(trying).run).toContain(option);
    const upload = trying.steps.find((step) => String(step.uses ?? '').startsWith('actions/upload-artifact@'));
    expect(upload.with.name).toBe('candidate-entry');
    expect(upload.if).toBe('always()');
  });
});

// The command is export-ignored, so this describe skips in the export; the self-check runs
// this guard again with FRAMEWORK_ROOT on its full copy of HEAD, which keeps the command.
// It runs only where the tree is this repository, which has its own release script: a
// project composed from the source has /release too, unfilled.
const releaseRoot = process.env.FRAMEWORK_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), '..');
const releaseCommand = join(releaseRoot, '.claude/commands/release.md');
const describeIf = existsSync(releaseCommand) && existsSync(join(releaseRoot, '.github/scripts/release.mjs'))
  ? describe
  : describe.skip;

describeIf('this repository\'s /release', () => {
  // covers unit: update-check-runs-the-projects-own-checks#4, candidate-try-runs-in-a-cloud-session#2
  it('tries the candidate on this repository in its notes-file block, and the script exists', () => {
    const block = fillIns(readFileSync(releaseCommand, 'utf8')).find((f) => f.name === 'notes-file');
    expect(block).toBeDefined();
    const text = block.body.join('\n');
    expect(text).toContain('.github/scripts/try-candidate.mjs');
    expect(text).toContain('docs/verification/');
    expect(text).toContain('Tried on this repository');
    expect(text).toContain('try-candidate.yml');
    expect(text).toContain('try-candidate.mjs record');
    expect(text).toContain('whose title is `Try v<version> on <hash>`');
    expect(existsSync(resolve(dirname(releaseCommand), '../../.github/workflows/try-candidate.yml'))).toBe(true);
    expect(existsSync(resolve(dirname(releaseCommand), '../../.github/scripts/try-candidate.mjs'))).toBe(true);
  });

  // covers unit: plain-english-requests-reach-the-right-command#3
  it('runs the trigger probe in its before-preflight block, and the script and its record exist', () => {
    const block = fillIns(readFileSync(releaseCommand, 'utf8')).find((f) => f.name === 'before-preflight');
    expect(block).toBeDefined();
    const text = block.body.join('\n');
    expect(text).toContain('trigger-probe.mjs run');
    expect(text).toContain('docs/trigger-probes.md');
    expect(text).toContain('--only <command>');
    expect(existsSync(join(releaseRoot, '.github/scripts/trigger-probe.mjs'))).toBe(true);
    expect(existsSync(join(releaseRoot, 'docs/trigger-probes.md'))).toBe(true);
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#2
  it('looks for newer releases of the shipped actions in its before-preflight block', () => {
    const block = fillIns(readFileSync(releaseCommand, 'utf8')).find((f) => f.name === 'before-preflight');
    expect(block).toBeDefined();
    const text = block.body.join('\n');
    expect(text).toContain('shipped-actions.mjs report');
    expect(text).toContain('CONTRIBUTING.md');
    expect(existsSync(join(releaseRoot, '.github/scripts/shipped-actions.mjs'))).toBe(true);
  });

  const commandsDir = join(releaseRoot, '.claude/commands');
  const prune = () => readFileSync(join(commandsDir, 'rule-prune.md'), 'utf8').replace(/\s+/g, ' ');

  // covers unit: rule-pruning-keeps-pace#6
  it('runs /rule-prune, not /rule-trial, in its before-preflight block', () => {
    const block = fillIns(readFileSync(releaseCommand, 'utf8')).find((f) => f.name === 'before-preflight');
    expect(block).toBeDefined();
    const text = block.body.join('\n');
    expect(text).toContain('/rule-prune');
    expect(text).not.toContain('/rule-trial');
    expect(existsSync(join(commandsDir, 'rule-prune.md'))).toBe(true);
    expect(existsSync(join(commandsDir, 'rule-trial.md'))).toBe(false);
  });

  // covers unit: rule-pruning-keeps-pace#3
  it('/rule-prune tidies a file over its budget and has every change checked', () => {
    const text = prune();
    expect(text).toContain('rule-budget.mjs report');
    expect(text).toContain('without deleting or weakening any instruction');
    expect(text).toContain('treat that list as a claim to check');
    expect(text).toContain('Take back every change the check did not find sound');
  });

  // covers unit: rule-pruning-keeps-pace#4
  it('/rule-prune removes an instruction only on three runs with it and three without', () => {
    const text = prune();
    expect(text).toContain('three runs with it and three without');
    expect(text).toContain('scored by a fresh agent that does not know which run is which');
    expect(text).toContain('said nowhere else is not removed');
  });

  // covers unit: rule-pruning-keeps-pace#5
  it('/rule-prune records each pass and merges only on the developer\'s word', () => {
    const text = prune();
    expect(text).toContain('rule-budget.mjs record');
    expect(text).toContain('Do not set it to merge');
    expect(text).toContain('only on the developer\'s word');
  });
});
