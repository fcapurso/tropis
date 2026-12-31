// Level: integration
/**
 * Tests scripts/optional-features.mjs in throwaway repositories, holds the shipped list,
 * templates/optional-features.yaml, to what setup installs, and reads the texts that send
 * an agent to the script: /update, setup and the operator guide. Reads files beside it,
 * never FRAMEWORK_ROOT.
 */
import {
  copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import { CHOICES, patternRegex, standing } from '../scripts/optional-features.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const read = (p) => readFileSync(resolve(repo, p), 'utf8');
const LIST = 'templates/optional-features.yaml';
const FEATURES = YAML.parse(read(LIST)).features;
const ALL = FEATURES.map((f) => f.id);
const COMMAND = 'node .tropis/scripts/optional-features.mjs';

// Git run only in the invented project, with its own identity and none of the caller's
// configuration.
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd, encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

/**
 * A repository whose one commit holds `files`, with the script and the list then installed
 * in the working tree, as a take leaves them.
 */
function inProject(files, check) {
  const root = mkdtempSync(join(tmpdir(), 'optional-features-'));
  const write = (rel, text) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  };
  try {
    git(root, 'init', '-q');
    for (const [rel, text] of Object.entries({ 'README.md': 'x\n', ...files })) write(rel, text);
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'before the update');
    mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
    mkdirSync(join(root, '.tropis/templates'), { recursive: true });
    for (const f of ['optional-features.mjs', 'propose-upstream.mjs', 'load-yaml.mjs', 'today.js']) {
      copyFileSync(join(repo, 'scripts', f), join(root, '.tropis/scripts', f));
    }
    copyFileSync(join(repo, LIST), join(root, '.tropis', LIST));
    symlinkSync(join(repo, 'node_modules'), join(root, '.tropis/node_modules'));
    write('.gitignore', '.tropis/node_modules\n');
    return check({
      root,
      write,
      commit: () => { git(root, 'add', '-A'); git(root, 'commit', '-qm', 'the update'); },
      settings: () => JSON.parse(readFileSync(join(root, '.tropis/project.json'), 'utf8')),
      run: (...args) => {
        const r = spawnSync('node', ['.tropis/scripts/optional-features.mjs', ...args], { cwd: root, encoding: 'utf8', env: GIT_ENV });
        return { status: r.status, out: r.stdout, err: r.stderr };
      },
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const INSTALLED = { '.tropis/installed.json': '{ "version": "v0.10.0" }\n' };
const settings = (doc) => ({ '.tropis/project.json': `${JSON.stringify(doc)}\n` });
/** The ids offered, in order, each feature's paragraph starting its own line. */
const offered = (out) => [...out.matchAll(/^([a-z-]+) — /gm)].map((m) => m[1]);
const paragraph = (out, id) => {
  const from = out.search(new RegExp(`^${id} — `, 'm'));
  return from === -1 ? null : out.slice(from).split('\n\n')[0];
};
const line = (out, label) => out.split('\n').find((l) => l.startsWith(label)) ?? '';

describe('what an update offers', () => {
  // covers integration: update-offers-how-to-adopt-each-new-feature#1
  it('offers every feature not decided, whichever release brought it, and says which are new', () => {
    inProject({ ...INSTALLED, '.tropis/templates/test-strategy.md': 'x\n', '.tropis/templates/readme-skeleton.md': 'x\n' }, ({ run }) => {
      const { status, out, err } = run();
      expect([status, err]).toEqual([0, '']);
      const waiting = line(out, 'Not offered until');
      expect([...offered(out), ...FEATURES.filter((f) => waiting.includes(`${f.id} (needs ${f.needs})`)).map((f) => f.id)].sort())
        .toEqual([...ALL].sort());
      expect(paragraph(out, 'test-strategy-page')).not.toContain('(new in this update)');
      expect(paragraph(out, 'readme-upkeep')).not.toContain('(new in this update)');
      expect(paragraph(out, 'architecture-page')).toContain('(new in this update)');
      expect(paragraph(out, 'pipeline')).toContain('(new in this update)');
    });
  });

  // covers integration: update-offers-how-to-adopt-each-new-feature#5
  it('offers the test strategy page to a project that took the release without choosing', () => {
    inProject({ ...INSTALLED, '.tropis/templates/test-strategy.md': read('templates/test-strategy.md') }, ({ run }) => {
      expect(offered(run().out)).toContain('test-strategy-page');
    });
  });

  it('calls nothing new while a project is being set up', () => {
    inProject({}, ({ run }) => expect(run().out).not.toContain('(new in this update)'));
  });

  // covers integration: update-offers-how-to-adopt-each-new-feature#1
  it('does not offer what the last commit already uses', () => {
    inProject({
      ...INSTALLED,
      'docs/playbooks/test-strategy.md': '# Test strategy\n',
      '.github/workflows/ci.yml': 'jobs:\n  p:\n    uses: ./.github/workflows/tropis-pipeline.yml\n',
      'allowed-licences.yaml': 'licences: [MIT]\n',
    }, ({ run }) => {
      const { out } = run();
      for (const id of ['test-strategy-page', 'pipeline', 'dependency-licences']) expect(offered(out)).not.toContain(id);
      expect(line(out, 'Already in use')).toBe('Already in use: pipeline, test-strategy-page, dependency-licences.');
      // What needed the pipeline is open now.
      expect(offered(out)).toContain('main-branch-gate');
    });
  });

  // covers integration: update-offers-how-to-adopt-each-new-feature#5
  it('does not take what the update has just written, or a page still holding its template comment, for a choice', () => {
    const skeleton = read('templates/user-docs/index.md');
    inProject(INSTALLED, ({ run, write, commit }) => {
      write('docs/user/index.md', skeleton);
      write('docs/playbooks/test-strategy.md', '# Test strategy\n');
      let { out } = run();
      expect(paragraph(out, 'user-docs')).toContain('Here, but never filled in: docs/user/index.md');
      expect(paragraph(out, 'test-strategy-page')).toContain('Written here but not committed');
      commit();
      ({ out } = run());
      expect(offered(out)).toContain('user-docs');
      expect(offered(out)).not.toContain('test-strategy-page');
    });
  });

  // covers integration: user-docs-writing-reaches-every-agent#3
  it('offers a writing style once the documentation is in use, until the project has written one', () => {
    const docs = { ...INSTALLED, 'docs/user/index.md': '# Overview\n' };
    inProject(INSTALLED, ({ run }) => {
      const { out } = run();
      expect(offered(out)).not.toContain('user-docs-style');
      expect(line(out, 'Not offered until')).toContain('user-docs-style (needs user-docs)');
    });
    inProject({
      ...docs, 'docs/Voice-and-tone.md': 'x\n', 'docs/invoices.md': 'x\n', 'docs/milestones.md': 'x\n', 'docs/user/guides/tone.md': 'x\n',
    }, ({ run }) => {
      const said = paragraph(run().out, 'user-docs-style');
      expect(said).toContain('.claude/rule-additions/user-docs.md');
      expect(said).toContain('May already do this job here: docs/Voice-and-tone.md\n');
    });
    inProject({ ...docs, '.claude/rule-additions/user-docs.md': 'Ours.\n' }, ({ run }) => {
      const { out } = run();
      expect(offered(out)).not.toContain('user-docs-style');
      expect(line(out, 'Already in use')).toContain('user-docs-style');
    });
  });

  it('takes a setting that already answers, and only the value that does', () => {
    const uses = { '.github/workflows/ci.yml': 'jobs:\n  p:\n    uses: ./.github/workflows/tropis-pipeline.yml\n' };
    inProject({ ...INSTALLED, ...uses, ...settings({ ungated: 'free plan', public: true, userDocs: { off: ['all'] } }) }, ({ run }) => {
      expect(line(run().out, 'Answered by a setting')).toBe('Answered by a setting in .tropis/project.json: main-branch-gate (ungated), own-runners (public), user-docs (userDocs.off).');
    });
    inProject({ ...INSTALLED, ...uses, ...settings({ public: false, userDocs: { off: ['migration'] } }) }, ({ run }) => {
      expect(offered(run().out)).toEqual(expect.arrayContaining(['main-branch-gate', 'own-runners', 'user-docs']));
    });
  });
});

describe('what the project already does', () => {
  // covers integration: update-offers-how-to-adopt-each-new-feature#2
  it("names the project's own files that may do the job, and never Tropis's", () => {
    inProject({
      ...INSTALLED,
      'docs/Testing-Notes.md': 'x\n',
      'docs/architecture.md': '# Ours\n',
      'website/mkdocs.yml': 'x\n',
      'docs/user/guide/start.md': 'x\n',
      '.github/workflows/checks.yml': 'on: push\n',
      '.github/workflows/tropis-docs.yml': 'x\n',
      '.claude/rules/architecture.md': 'x\n',
      'docs/superpowers/specs/architecture.md': 'x\n',
    }, ({ run, write }) => {
      // What the update has just written is not the project's practice.
      write('docs/testing.md', 'x\n');
      const { out } = run();
      const found = (id) => paragraph(out, id).split('\n').find((l) => l.includes('May already do this job here'));
      expect(found('test-strategy-page')).toBe('  May already do this job here: docs/Testing-Notes.md');
      expect(found('architecture-page')).toBe('  May already do this job here: docs/architecture.md');
      expect(found('user-docs')).toBe('  May already do this job here: website/mkdocs.yml');
      expect(found('pipeline')).toBe('  May already do this job here: .github/workflows/checks.yml');
      expect(found('dependency-licences')).toContain('no file matches');
    });
  });

  it('reads patterns as its list writes them', () => {
    const matches = (pattern, path) => patternRegex(pattern).test(path);
    expect(matches('**/*test*strateg*', 'test-strategy.md')).toBe(true);
    expect(matches('**/*test*strateg*', 'docs/a/test_strategy.md')).toBe(true);
    expect(matches('{e2e,integration}/**', 'e2e/a/b.ts')).toBe(true);
    expect(matches('{e2e,integration}/**', 'x/e2e/a.ts')).toBe(false);
    expect(matches('pipeline/*-tests.txt', 'pipeline/a/b-tests.txt')).toBe(false);
    expect(matches('app.json', 'appxjson')).toBe(false);
    expect(matches('**/*licen{c,s}e*', 'scripts/licences.py')).toBe(true);
    // A bracket is read as itself, so a pattern written with one would find nothing.
    for (const f of FEATURES) expect([f.id, f.candidates.filter((p) => /[[\]]/.test(p))]).toEqual([f.id, []]);
  });
});

describe('what each offer says', () => {
  it('prints every part of a feature an agent has to act on', () => {
    inProject(INSTALLED, ({ run }) => {
      const flat = (text) => text.replace(/\s+/g, ' ').trim();
      for (const f of FEATURES) {
        const out = flat(run('show', f.id).out);
        for (const [label, text] of [
          ['What it gives', f.gives], ['Only when', f.onlyWhen], ['Whether it is already in use', f.seenBy],
          ['Look also for', f.lookFor], ['To adopt it', f.adopt],
          ["To move the project's practice into it", f.move], ['To decline it', f.decline ?? 'Only record it.'],
        ]) if (text) expect(out).toContain(`${label}: ${flat(text)}`);
      }
    });
  });

  it('sees each feature a project uses, from the files a project that uses it has', () => {
    const uses = (file) => ({ '.github/workflows/ci.yml': `jobs:\n  p:\n    uses: ./.github/workflows/${file}\n` });
    const coverage = (first) => ({ 'docs/playbooks/test-coverage.yaml': `screens:\n  - ${first}\n` });
    const using = {
      pipeline: [uses('tropis-pipeline.yml'), uses('project-pipeline.yml')],
      'test-strategy-page': [{ 'docs/playbooks/test-strategy.md': '# Test strategy\n' }],
      'test-coverage-file': [coverage('id: home')],
      'screen-sources': [coverage('id: home\n    sources: [src/home/**]'), coverage('sources: [src/home/**]\n    id: home')],
      'stage-test-lists': [{ 'pipeline/integration-tests.txt': 'x\n' }],
      'end-to-end-reach': [{ 'pipeline/end-to-end-reach.txt': 'src/ -> all\n' }],
      'branch-environments': [{ 'pipeline/branch/create.sh': 'x\n' }],
      'one-test-workflow': [uses('tropis-one-test.yml')],
      staging: [{ 'pipeline/staging/deploy.sh': 'x\n' }],
      'deploy-environments': ['deploy', 'staging'].map((job) => ({ '.github/workflows/ci.yml': `jobs:\n  p:\n    with:\n      ${job}-environment: main-deploy\n` })),
      'user-docs': [{ 'docs/user/index.md': '# Demo\n' }],
      'user-docs-publishing': [{ 'pipeline/docs/publish.sh': 'x\n' }],
      'user-docs-link-preview': [{ settings: { userDocs: { description: 'x', image: 'x.png' } } }],
      'user-docs-style': [{ '.claude/rule-additions/user-docs.md': 'Ours.\n' }],
      'user-docs-languages': [{ 'docs/user/nl-NL/index.md': '# Demo\n' }, { 'docs/user/fr/index.md': '# Demo\n' }, { 'docs/user/fil-PH/index.md': '# Demo\n' }],
      'architecture-page': [{ 'docs/architecture.md': '<!-- generated: modules -->\n' }],
      'readme-upkeep': [{ 'docs/readme/readme.yaml': 'level: manual\n' }],
      'dependency-licences': [{ 'allowed-licences.yaml': 'x\n' }],
    };
    const guides = { files: ['docs/user/guides/index.md'], read: () => '# Guides\n' };
    expect(standing(FEATURES, { settings: {}, committed: guides, working: guides, before: null })
      .find((s) => s.feature.id === 'user-docs-languages').state).not.toBe('in use');
    expect(Object.keys(using).sort()).toEqual(FEATURES.filter((f) => f.inUse).map((f) => f.id).sort());
    for (const [id, projects] of Object.entries(using)) {
      for (const { settings: set = {}, ...files } of projects) {
        const view = { files: Object.keys(files), read: (f) => files[f] };
        const { state } = standing(FEATURES, { settings: set, committed: view, working: view, before: null }).find((s) => s.feature.id === id);
        expect([id, state]).toEqual([id, 'in use']);
      }
    }
  });
});

describe('the choice', () => {
  // covers integration: update-offers-how-to-adopt-each-new-feature#3
  it('offers five ways to answer, and records each', () => {
    expect(Object.keys(CHOICES)).toEqual(['adopted', 'moved', 'hybrid', 'declined', 'proposed']);
    inProject(INSTALLED, ({ run }) => {
      const { out } = run();
      for (const choice of Object.keys(CHOICES)) {
        expect(out).toMatch(new RegExp(`^ {5}${choice} +\\S`, 'm'));
        expect(run('record', 'architecture-page', choice, '--why', 'it suits us')).toEqual({
          status: 0, err: '', out: `Recorded in .tropis/project.json: architecture-page, ${choice}.\n`,
        });
      }
      expect(out).toContain('docs/BLUEPRINT-UPSTREAM.md');
    });
  });

  // covers integration: update-offers-how-to-adopt-each-new-feature#4
  it('is kept beside the other settings, stops the offer, and can be read and dropped', () => {
    inProject({ ...INSTALLED, ...settings({ name: 'Demo', userDocs: { root: '/x/' } }) }, ({ run, settings: now }) => {
      run('record', 'architecture-page', 'declined', '--why', 'one file, no layers');
      const doc = now();
      expect(doc.name).toBe('Demo');
      expect(doc.userDocs).toEqual({ root: '/x/' });
      expect(doc.optionalFeatures).toEqual({
        'architecture-page': { choice: 'declined', on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), why: 'one file, no layers' },
      });
      const { out } = run();
      expect(offered(out)).not.toContain('architecture-page');
      expect(line(out, 'Chosen')).toBe('Chosen, in .tropis/project.json: architecture-page (declined).');
      const shown = run('show', 'architecture-page').out;
      expect(shown).toContain('What it gives:');
      expect(shown).toContain('Chosen: declined (not taken), on ');
      expect(shown).toContain('because: one file, no layers');
      expect(run('forget', 'architecture-page').status).toBe(0);
      expect(offered(run().out)).toContain('architecture-page');
    });
  });

  // covers integration: update-offers-how-to-adopt-each-new-feature#4
  it('says what else still answers a declined feature, when it is shown and when it is dropped', () => {
    const uses = { '.github/workflows/ci.yml': 'jobs:\n  p:\n    uses: ./.github/workflows/tropis-pipeline.yml\n' };
    const off = { ungated: 'free plan', userDocs: { off: ['migration', 'all'] } };
    inProject({ ...INSTALLED, ...uses, ...settings(off), 'docs/readme/readme.yaml': 'level: manual\n' }, ({ run }) => {
      for (const id of ['main-branch-gate', 'user-docs', 'readme-upkeep']) run('record', id, 'declined', '--why', 'not now');
      expect(run('show', 'main-branch-gate').out).toContain('Before taking it: remove "ungated" from .tropis/project.json (the pipeline\'s `host` step then fails until the main branch has its gate).');
      expect(run('show', 'readme-upkeep').out).toContain('The project also answers it in: docs/readme/readme.yaml');
      expect(run('show', 'user-docs').out).toContain('Before taking it: take "all" out of "userDocs.off" in .tropis/project.json');
      expect(run('forget', 'main-branch-gate').out).toContain('main-branch-gate: it is not offered while a setting answers it: to be offered it, remove "ungated" from .tropis/project.json');
      expect(run('show', 'main-branch-gate').out).toMatch(/: to be offered it, remove "ungated" .*its gate\)\.\n$/);
      expect(run('forget', 'user-docs').out).toContain('take "all" out of "userDocs.off" in .tropis/project.json.');
      expect(run('forget', 'readme-upkeep').out).toContain('it is not offered while the project answers it in: docs/readme/readme.yaml.');
      expect(run('show', 'readme-upkeep').out).toContain('Already in use, or answered, in: docs/readme/readme.yaml.');
      for (const choice of ['adopted', 'moved', 'hybrid']) {
        run('record', 'main-branch-gate', choice, '--why', 'now');
        expect(run('show', 'main-branch-gate').out).toContain('At odds with the choice, a setting says no to it: remove "ungated"');
      }
      // The tags can be protected where the main branch is not.
      run('record', 'release-tag-ruleset', 'adopted');
      expect(run('show', 'release-tag-ruleset').out).not.toContain('says no to it');
      run('record', 'one-test-workflow', 'declined', '--why', 'not now');
      expect(run('forget', 'one-test-workflow').out).toContain('it is offered again once branch-environments is taken.');
      run('record', 'architecture-page', 'declined', '--why', 'not now');
      expect(run('forget', 'architecture-page').out).toBe('Forgot the choice on architecture-page: the next update offers it again.\n');
    });
  });

  it('never says to take back that the project is public', () => {
    inProject({ ...INSTALLED, ...settings({ public: true }) }, ({ run }) => {
      const says = [run('show', 'own-runners').out];
      run('record', 'own-runners', 'declined', '--why', 'public');
      says.push(run('show', 'own-runners').out, run('forget', 'own-runners').out);
      for (const out of says) expect(out).not.toMatch(/remove "public"|to be offered it/i);
      for (const out of says) expect(out).toContain('it does not apply to a project whose .tropis/project.json says "public": true.');
      expect(says[2]).toBe('Forgot the choice on own-runners: it does not apply to a project whose .tropis/project.json says "public": true.\n');
    });
  });

  it('names the files in use, and what a feature a setting answers needs first', () => {
    const calls = 'jobs:\n  p:\n    uses: ./.github/workflows/tropis-pipeline.yml\n';
    inProject({ ...INSTALLED, '.github/workflows/a.yml': 'on: push\n', '.github/workflows/b.yml': calls }, ({ run }) => {
      expect(run('show', 'pipeline').out).toContain('Already in use, or answered, in: .github/workflows/b.yml.');
    });
    inProject({ ...INSTALLED, ...settings({ ungated: 'free plan' }) }, ({ run }) => {
      expect(run('show', 'main-branch-gate').out).toMatch(/, and take pipeline first\.\n$/);
    });
  });

  it('takes a call of a shipped workflow in any usual form, and not a commented-out one', () => {
    for (const [id, file] of [['pipeline', 'tropis-pipeline.yml'], ['one-test-workflow', 'tropis-one-test.yml']]) {
      const { contains } = FEATURES.find((f) => f.id === id).inUse[0];
      const holds = (text) => new RegExp(contains, 'm').test(`jobs:\n${text}\n`);
      for (const text of [`    uses: ./.github/workflows/${file}`, `    uses: "./.github/workflows/${file}"`, `  p: { uses: ./.github/workflows/${file} }`, `    "uses": ./.github/workflows/${file}`, `    'uses' : ./.github/workflows/${file}`]) {
        expect([text, holds(text)]).toEqual([text, true]);
      }
      for (const text of [`    # uses: ./.github/workflows/${file}`, `      - run: echo "uses: ./.github/workflows/${file}"`]) {
        expect([text, holds(text)]).toEqual([text, false]);
      }
    }
  });

  it('opens what needs a feature once that is taken, and not when it is declined', () => {
    inProject(INSTALLED, ({ run }) => {
      expect(line(run().out, 'Not offered until')).toContain('screen-sources (needs test-coverage-file)');
      run('record', 'test-coverage-file', 'declined', '--why', 'too small');
      expect(line(run().out, 'Not offered until')).toContain('screen-sources (needs test-coverage-file)');
      run('record', 'test-coverage-file', 'moved');
      expect(offered(run().out)).toContain('screen-sources');
    });
  });

  it('refuses what it cannot record or read, writing nothing', () => {
    inProject({ ...INSTALLED, ...settings({ name: 'Demo' }) }, ({ run, write, settings: now }) => {
      for (const [args, says] of [
        [['record', 'no-such', 'adopted'], 'no optional feature no-such.'],
        [['record', 'pipeline', 'maybe'], 'the choice must be one of: adopted,'],
        [['record', 'pipeline', 'declined'], 'declined needs a reason'],
        [['record', 'pipeline', 'hybrid'], 'hybrid needs a reason'],
        [['record', 'pipeline', 'proposed'], 'proposed needs a reason'],
        [['record', 'pipeline', 'adopted', '--why'], 'usage:'],
        [['forget', 'pipeline'], 'pipeline has no recorded choice.'],
        [['list'], 'usage:'],
      ]) {
        const r = run(...args);
        expect([args, r.status, r.out]).toEqual([args, 1, '']);
        expect(r.err).toContain(`optional-features: ${says}`);
      }
      expect(now()).toEqual({ name: 'Demo' });
      write('.tropis/project.json', '{ "optionalFeatures": { "pipeline": "no" } }');
      expect(run().err).toContain('"optionalFeatures.pipeline" in .tropis/project.json must hold a "choice"');
      write('.tropis/project.json', '{');
      expect(run().err).toBe('optional-features: .tropis/project.json is not valid JSON.\n');
    });
  });
});

describe("a better version of the project's own", () => {
  const ASKS = "Choices where it is not settled whether the project's own version goes to Tropis";
  /** The ids listed as recorded without the question settled. */
  const unasked = (out) => (out.includes(ASKS) ? [...out.slice(out.indexOf(ASKS)).matchAll(/^- ([a-z-]+) \(/gm)].map((m) => m[1]) : []);
  const record = (features) => settings({ optionalFeatures: features });
  const OLD = {
    'architecture-page': { choice: 'declined', on: '2026-12-23', why: 'ours checks itself against the code' },
    'test-strategy-page': { choice: 'hybrid', on: '2026-12-23', why: 'kept our own levels' },
    'dependency-licences': { choice: 'adopted', on: '2026-12-23' },
    'readme-upkeep': { choice: 'proposed', on: '2026-12-23', why: 'ours is generated' },
  };

  // covers integration: a-better-local-version-is-proposed-to-tropis#1
  // covers integration: a-better-local-version-is-proposed-to-tropis#2
  // covers integration: a-better-local-version-is-proposed-to-tropis#3
  it('is raised with every offer, only when it would help any project, and queued only on a yes', () => {
    inProject(INSTALLED, ({ run }) => {
      const { out } = run();
      const how = out.replace(/\s+/g, ' ');
      expect(how).toContain('answer hybrid or declined because their own is better, and you have not yet raised proposing it, raise it now');
      expect(how).toContain('recommend queueing it for Tropis');
      expect(how).toContain("from this project's domain, platform or code: when nothing useful is left, say so to the developer in one line, and do not recommend proposing it.");
      expect(how).toContain('Queue nothing without their yes');
      expect(how).toContain('nothing that names this project');
      // Nothing recorded, nothing to settle; the question is printed once.
      expect(out).not.toContain(ASKS);
      expect(out.split('to Tropis yourself; developers')).toHaveLength(2);
    });
  });

  // covers integration: a-better-local-version-is-proposed-to-tropis#5
  it('is asked about each choice recorded earlier that may keep one, with its reason and files', () => {
    inProject({ ...INSTALLED, ...record(OLD), 'docs/architecture.md': '# Ours\n' }, ({ run }) => {
      const { out } = run();
      expect(unasked(out).sort()).toEqual(['architecture-page', 'test-strategy-page']);
      expect(out).toContain(`${ASKS}: 2.`);
      expect(out).toContain(': declined on 2026-12-23, because: ours checks itself against the code\n'
        + "  May be the project's own version: docs/architecture.md\n");
      expect(out).toContain(': hybrid on 2026-12-23, because: kept our own levels\n  No file matches');
      expect(offered(out)).not.toContain('architecture-page');
      expect(out.split('to Tropis yourself; developers')).toHaveLength(2);
    });
  });

  // covers integration: a-better-local-version-is-proposed-to-tropis#5
  it('is asked about when every feature is decided too', () => {
    const all = Object.fromEntries(ALL.map((id) => [id, { choice: 'adopted' }]));
    inProject({ ...INSTALLED, ...record({ ...all, pipeline: { choice: 'declined', why: 'ours' } }) }, ({ run }) => {
      const { out } = run();
      expect(out).toMatch(/^Every optional feature this project can take is decided\.\n/);
      expect(unasked(out)).toEqual(['pipeline']);
      expect(out).toContain('to Tropis yourself; developers');
      run('upstream', 'pipeline', 'no', '--why', 'only for our host');
      expect(run().out).not.toContain('to Tropis yourself; developers');
    });
  });

  // covers integration: a-better-local-version-is-proposed-to-tropis#3
  // covers integration: a-better-local-version-is-proposed-to-tropis#5
  it('is asked about once, and leaves the choice as it was', () => {
    inProject({ ...INSTALLED, ...record(OLD) }, ({ run, settings: now }) => {
      expect(run('upstream', 'test-strategy-page', 'queued')).toEqual({
        status: 0, err: '', out: "Recorded in .tropis/project.json: test-strategy-page, the project's version was queued for Tropis.\n",
      });
      expect(run('upstream', 'architecture-page', 'no', '--why', 'needs our language').status).toBe(0);
      const on = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);
      expect(now().optionalFeatures).toEqual({
        ...OLD,
        'test-strategy-page': { ...OLD['test-strategy-page'], upstream: { answer: 'queued', on } },
        'architecture-page': { ...OLD['architecture-page'], upstream: { answer: 'no', on, why: 'needs our language' } },
      });
      expect(unasked(run().out)).toEqual([]);
      const shown = run('show', 'architecture-page').out;
      expect(shown).toContain('Chosen: declined (not taken), on 2026-12-23, because: ours checks itself against the code\n');
      expect(shown).toMatch(/^Proposing: the project's version is not proposed to Tropis, on \S+, because: needs our language$/m);
    });
  });

  // covers integration: a-better-local-version-is-proposed-to-tropis#5
  it('is asked about again only when a no was given for another choice', () => {
    inProject({ ...INSTALLED, ...record(OLD) }, ({ run, settings: now }) => {
      run('upstream', 'test-strategy-page', 'queued');
      run('upstream', 'architecture-page', 'no', '--why', 'too small');
      run('record', 'architecture-page', 'declined', '--why', 'said better');
      run('record', 'test-strategy-page', 'declined', '--why', 'all ours now');
      expect(unasked(run().out)).toEqual([]);
      run('record', 'architecture-page', 'hybrid', '--why', 'the diagrams are ours');
      expect(unasked(run().out)).toEqual(['architecture-page']);
      // One queued stays queued through any choice, and so does one chosen as proposed.
      run('record', 'test-strategy-page', 'adopted');
      run('record', 'test-strategy-page', 'declined', '--why', 'ours again');
      run('record', 'readme-upkeep', 'hybrid', '--why', 'took a part after all');
      expect(unasked(run().out)).toEqual(['architecture-page']);
      expect(now().optionalFeatures['readme-upkeep'].upstream).toEqual({ answer: 'queued', on: '2026-12-23' });
      // Forgotten, there is nothing left of either.
      run('forget', 'readme-upkeep');
      expect(now().optionalFeatures).not.toHaveProperty('readme-upkeep');
    });
  });

  it('refuses an answer it cannot keep, writing nothing', () => {
    inProject({ ...INSTALLED, ...record(OLD) }, ({ run, write, settings: now }) => {
      for (const [args, says] of [
        [['upstream', 'pipeline', 'queued'], 'pipeline is not recorded as hybrid or declined'],
        [['upstream', 'dependency-licences', 'queued'], 'dependency-licences is not recorded as hybrid or declined'],
        [['upstream', 'architecture-page', 'no'], 'no needs a reason'],
        [['upstream', 'architecture-page', 'maybe'], 'usage:'],
        [['upstream', 'architecture-page'], 'usage:'],
      ]) {
        const r = run(...args);
        expect([args, r.status, r.out]).toEqual([args, 1, '']);
        expect(r.err).toContain(`optional-features: ${says}`);
      }
      expect(now().optionalFeatures).toEqual(OLD);
      write('.tropis/project.json', '{ "optionalFeatures": { "pipeline": { "choice": "declined", "upstream": "yes" } } }');
      expect(run().err).toContain('"optionalFeatures.pipeline.upstream" in .tropis/project.json must hold an "answer"');
    });
  });
});

describe('the shipped list', () => {
  // What a real setup installs, so no way of copying a template escapes the comparison.
  const names = inProject({}, ({ root }) => {
    const dir = join(root, 'fresh');
    mkdirSync(dir);
    git(dir, 'init', '-q');
    const r = spawnSync('bash', [join(repo, 'scripts/set-up-project.sh'), dir], { encoding: 'utf8', env: GIT_ENV });
    if (r.status !== 0) throw new Error(r.stderr);
    return readdirSync(join(dir, '.tropis/templates'), { recursive: true });
  });
  // Templates that are not optional: setup or a shipped command always uses them.
  const NOT_OPTIONAL = {
    'project-brief.md': '/scope drafts the brief from it',
    'backlog-board.html': 'the board is built from it',
    'backlog-bands.yaml': 'setup writes the bands file from it',
    'testing-page.html': 'the testing page is built from it',
    'optional-features.yaml': 'this list',
    'operator-guide.md': 'an update compares the operator guide with it, section by section',
  };

  // covers unit: update-offers-how-to-adopt-each-new-feature#7
  it('names every template setup installs, or this guard says why not', () => {
    expect(names.length).toBeGreaterThan(10);
    const named = FEATURES.flatMap((f) => f.templates);
    // An optional template no feature names is one no update offers: add its feature to the list.
    expect(names.filter((n) => !named.includes(n) && !(n in NOT_OPTIONAL))).toEqual([]);
    expect([...named, ...Object.keys(NOT_OPTIONAL)].filter((n) => !names.includes(n))).toEqual([]);
  });

  it('is well formed', () => {
    const keys = ['id', 'title', 'gives', 'broughtBy', 'templates', 'inUse', 'seenBy', 'settledBy', 'needs', 'onlyWhen', 'candidates', 'lookFor', 'adopt', 'move', 'decline'];
    expect(new Set(ALL).size).toBe(ALL.length);
    const scripts = read('scripts/installed-scripts.txt').split('\n');
    for (const f of FEATURES) {
      expect([f.id, Object.keys(f).filter((k) => !keys.includes(k))]).toEqual([f.id, []]);
      for (const k of ['title', 'gives', 'lookFor', 'adopt', 'move']) expect([f.id, k, typeof f[k]]).toEqual([f.id, k, 'string']);
      expect([f.id, Array.isArray(f.templates), Array.isArray(f.candidates)]).toEqual([f.id, true, true]);
      for (const s of f.settledBy ?? []) expect(Object.keys(s).filter((k) => !['setting', 'equals', 'lists', 'undoing'].includes(k))).toEqual([]);
      if (f.needs) expect(ALL.slice(0, ALL.indexOf(f.id))).toContain(f.needs);
      // Without one of the two, a project that uses the feature is asked about it anyway.
      expect([f.id, Boolean(f.inUse || f.seenBy)]).toEqual([f.id, true]);
      if (f.broughtBy?.startsWith('.tropis/scripts/')) expect(scripts).toContain(f.broughtBy.split('/').pop());
      if (f.broughtBy?.startsWith('.tropis/templates/')) expect(names).toContain(f.broughtBy.split('/').pop());
      if (f.broughtBy?.startsWith('.tropis/rules/')) expect(readdirSync(join(repo, 'rules'))).toContain(f.broughtBy.split('/').pop());
      if (f.broughtBy?.startsWith('.github/')) expect(readdirSync(join(repo, 'templates/github'))).toContain(f.broughtBy.split('/').pop());
    }
  });

  it("tells an unfilled page by a text its template really holds", () => {
    const template = { 'test-strategy-page': 'test-strategy.md', 'user-docs': 'user-docs/index.md', 'architecture-page': 'architecture.md' };
    const lacking = FEATURES.filter((f) => f.inUse?.some((c) => c.lacks));
    expect(lacking.map((f) => f.id).sort()).toEqual(Object.keys(template).sort());
    for (const f of lacking) expect(read(`templates/${template[f.id]}`)).toContain(f.inUse[0].lacks);
  });

  it('counts a feature without an installed file as new only against the list the project had', () => {
    const view = { files: ['.tropis/installed.json'], read: () => '' };
    const isNew = (before) => standing(FEATURES, { settings: { userDocs: {} }, committed: view, working: view, before })
      .find((s) => s.feature.id === 'user-docs-link-preview').isNew;
    expect(isNew(null)).toBe(false);
    expect(isNew(['pipeline'])).toBe(true);
    expect(isNew(ALL)).toBe(false);
  });
});

describe('who runs it', () => {
  // covers unit: update-offers-how-to-adopt-each-new-feature#6
  it('the update offers features through it alone, and setup and the operator guide name it', () => {
    const update = read('commands/update.md');
    const stage = update.slice(update.indexOf('## Stage 6'), update.indexOf('## Stage 7'));
    expect(stage).toContain(COMMAND);
    expect(stage).not.toMatch(/Added list\s+includes/);
    for (const path of ['commands/bootstrap.md', 'bootstrap.md', 'templates/README.md']) {
      expect([path, read(path).includes(COMMAND)]).toEqual([path, true]);
    }
    expect(read('scripts/installed-scripts.txt').split('\n')).toContain('optional-features.mjs');
  });

  // covers unit: a-better-local-version-is-proposed-to-tropis#1
  it('an update and setup both send the agent to the question', () => {
    for (const path of ['commands/update.md', 'commands/bootstrap.md', 'bootstrap.md']) {
      expect([path, read(path).replace(/\s+/g, ' ').includes("better version of the project's own is worth proposing to Tropis")]).toEqual([path, true]);
    }
    expect(read('scripts/installed-scripts.txt').split('\n')).toContain('propose-upstream.mjs');
  });
});
