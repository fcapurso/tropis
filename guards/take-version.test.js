// Level: unit
/**
 * `scripts/take-version.mjs` brings a set-up project to the release tag of a Tropis checkout.
 *
 * Each case builds a scratch Tropis repository from this blueprint's own source folders,
 * tags its first commit `v0.2.0`, sets a scratch project up from that tag and commits it,
 * then commits a later release in the scratch Tropis, checks the tag out and runs the
 * command on the project. The blueprint's own repository is never touched: during the
 * self-check this folder is an exported stage with no `.git`.
 *
 * Not installed into projects: only a Tropis checkout has tags to take.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync,
  statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprint, recordOf, recordProblems, shippedFiles } from '../scripts/installed-files.js';
import { reviewRecordFindings } from '../scripts/review-records.js';
import { todayIn } from '../scripts/today.js';
import { appendMissingLines, compareHookList, translateHookList } from '../scripts/take-version.mjs';
import { SKELETON } from '../scripts/user-docs.mjs';
import { projectFindings as projectUploads } from '../scripts/workflow-uploads.mjs';
import YAML from 'yaml';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_FOLDERS = ['rules', 'framework', 'commands', 'scripts', 'guards', 'templates'];
const SLOW = 120000;
/** What the update writes under `evidence`, and what setup does. */
const FIRST_NAMES = { notPasswords: ['*_EMAIL', '*_USER', '*_HOST'] };
const SET_UP = { onlyListedPictures: true, ...FIRST_NAMES };
// A spawned command that has not returned by then is killed, so a hang fails the test that
// started it by name instead of blocking the worker until the whole run is stopped.
const CHILD = SLOW - 20000;

function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
  return r.stdout;
}

const read = (root, rel) => readFileSync(join(root, rel), 'utf8');
const write = (root, rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const edit = (root, rel, fn) => write(root, rel, fn(read(root, rel)));

/** Every file under `dir` outside `.git`, by relative path. */
function snapshot(dir) {
  const files = {};
  for (const rel of readdirSync(dir, { recursive: true })) {
    if (rel === '.git' || rel.startsWith('.git/') || rel.startsWith('.git\\')) continue;
    if (statSync(join(dir, rel)).isFile()) files[rel] = readFileSync(join(dir, rel));
  }
  return files;
}

const BEGIN_TO_END = /(<!-- project-owned: begin[^\n]*\n)[\s\S]*?(<!-- project-owned: end -->)/;
const fillBlock = (text, inner) => text.replace(BEGIN_TO_END, (_, begin, end) => `${begin}${inner}\n${end}`);
/** `text` with the named fill-in `name`'s inner lines replaced by `inner`. */
const fillNamed = (text, name, inner) => {
  const re = new RegExp(`(<!-- project-owned: begin ${name}[ ][^\\n]*\\n)[\\s\\S]*?(<!-- project-owned: end -->)`);
  expect(re.test(text)).toBe(true);
  return text.replace(re, (_, begin, end) => `${begin}${inner}\n${end}`);
};
const RELEASE = '.claude/commands/release.md';
const addStage = (t) => t.replace('## Stage 1 — Pre-flight', '## Stage 0 — Before\n\nA new stage.\n\n## Stage 1 — Pre-flight');

/**
 * Today's source /release with its fill-ins set back to the single unnamed block of the
 * releases before them: the shape a project that took one of those releases holds.
 */
const OLD_RELEASE_BLOCK = [
  "<!-- project-owned: begin — this project's release. -->",
  '<!-- Fill in each line:',
  '     - Run from: the root of this repository, where the backlog also lives.',
  '     - Notes file: RELEASES.md at the root (from templates/RELEASES.md), with an',
  '       `## [Unreleased]` section /release promotes.',
  '     - Promote trigger: the command that starts the project\'s promote pipeline, with',
  '       <commit> and, where the project deploys to staging, <staged>.',
  '     - Staging trigger: where the project deploys to staging, the command that starts',
  '       it, with <commit>.',
  '     A block filled before this release may still say Trigger and Candidate trigger:',
  '     read them as Promote trigger and Staging trigger. -->',
  '<!-- project-owned: end -->',
  '',
].join('\n');
const oldRelease = () => {
  const now = readFileSync(join(blueprint, 'commands/release.md'), 'utf8');
  const start = now.indexOf('Each fill-in below holds one value');
  const last = '<!-- project-owned: begin runs-url';
  const end = now.indexOf('<!-- project-owned: end -->\n', now.indexOf(last)) + '<!-- project-owned: end -->\n'.length;
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const single = `${now.slice(0, start)}${OLD_RELEASE_BLOCK}${now.slice(end)}`;
  const old = single.replace(/<!-- project-owned: begin [a-z][^\n]*\n<!-- project-owned: end -->\n\n?/g, '');
  expect((old.match(/project-owned: begin/g) ?? [])).toHaveLength(1);
  return old;
};

/**
 * A scratch Tropis repository tagged `v0.2.0` and a project set up from it and committed.
 * `v020` adds files to the Tropis before that tag; `name` is the display name setup is given.
 */
function world({ v020 = {}, name } = {}) {
  const parent = mkdtempSync(join(tmpdir(), 'tv-test-'));
  const tropis = join(parent, 'tropis');
  mkdirSync(tropis);
  // The command's own temporary folder, so another run's scratch folders are not this run's leftovers.
  const tmp = join(parent, 'tmp');
  mkdirSync(tmp);
  for (const folder of SOURCE_FOLDERS) {
    cpSync(join(blueprint, folder), join(tropis, folder), {
      recursive: true,
      filter: (src) => !/[\\/](node_modules|\.self-check)([\\/]|$)/.test(src),
    });
  }
  for (const [rel, text] of Object.entries(v020)) write(tropis, rel, text);
  git(tropis, 'init', '-q', '-b', 'main');
  git(tropis, 'add', '-A');
  git(tropis, 'commit', '-qm', 'v0.2.0');
  git(tropis, 'tag', 'v0.2.0');

  const project = join(parent, 'example-project');
  mkdirSync(project);
  git(project, 'init', '-q', '-b', 'main');
  const named = name === undefined ? [] : [name];
  const setup = spawnSync('bash', [join(tropis, 'scripts/set-up-project.sh'), project, ...named], { encoding: 'utf8' });
  if (setup.status !== 0) throw new Error(setup.stderr);
  git(project, 'add', '-A');
  git(project, 'commit', '-qm', 'set up');

  return {
    parent,
    tropis,
    project,
    tmp,
    /** Commit a change to the scratch Tropis and tag it. */
    release(tag, change) {
      git(tropis, 'checkout', '-q', 'main');
      change(tropis);
      git(tropis, 'add', '-A');
      git(tropis, 'commit', '-qm', tag);
      git(tropis, 'tag', tag);
    },
    /** Commit the project's current state. */
    commit(message = 'project change') {
      git(project, 'add', '-A');
      git(project, 'commit', '-qm', message);
    },
    /** Check `ref` out in the scratch Tropis and run the command on the project. */
    take(ref, ...flags) {
      return this.takeWith({}, ref, ...flags);
    },
    /** `take` with extra environment and, optionally, a shorter limit for the child. */
    takeWith({ env = {}, timeout = CHILD }, ref, ...flags) {
      git(tropis, 'checkout', '-q', ref);
      return spawnSync('node', [join(tropis, 'scripts/take-version.mjs'), project, ...flags], {
        encoding: 'utf8',
        env: { ...process.env, TMPDIR: tmp, ...env },
        timeout,
        killSignal: 'SIGKILL',
      });
    },
    /** A file of the scratch Tropis at a tag. */
    at(tag, rel) {
      return git(tropis, 'show', `${tag}:${rel}`);
    },
    clean() {
      rmSync(parent, { recursive: true, force: true });
    },
  };
}

/** Run `fn(world)` and always remove the scratch folders. */
function inWorld(options, fn) {
  const w = world(options);
  try {
    return fn(w);
  } finally {
    w.clean();
  }
}

/** A generated rule file as a release before Claude Code only wrote it: the text, then its hash line. */
const stamped = (text) => `${text}<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:${createHash('sha256').update(text).digest('hex')} -->\n`;
const OUR_CURSOR_RULE = '---\nalwaysApply: true\n---\n\nOur own Cursor rule.\n';
const bumpNext = (root) => edit(root, 'commands/next.md', (t) => `${t}\nA line from the next version.\n`);
const recordOfProject = (project) => JSON.parse(read(project, '.tropis/installed.json'));
const takeVersionDirs = (dir) => readdirSync(dir).filter((f) => f.startsWith('take-version-'));

/** Add a `scripts.extra` to the release's package template, asserting the edit changed it. */
const addExtraScript = (root) => edit(root, 'templates/package.json', (t) => {
  const pkg = JSON.parse(t);
  pkg.scripts.extra = 'echo extra';
  const changed = `${JSON.stringify(pkg, null, 2)}\n`;
  expect(changed).not.toBe(t);
  return changed;
});

/** Make a git worktree of the project in `example-project-update` and run the command on it at `ref`. */
function takeInWorktree(w, ref, ...flags) {
  const worktree = join(w.parent, 'example-project-update');
  git(w.project, 'worktree', 'add', '-q', worktree, '-b', 'update');
  git(w.tropis, 'checkout', '-q', ref);
  const r = spawnSync('node', [join(w.tropis, 'scripts/take-version.mjs'), worktree, ...flags], {
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: w.tmp },
    timeout: CHILD,
    killSignal: 'SIGKILL',
  });
  return { r, worktree };
}

const packageOf = (root) => JSON.parse(read(root, '.tropis/package.json'));

/**
 * Makes the committed project predate user documentation: no docs/user/, no
 * .tropis/scripts/user-docs.mjs, and no record of having been given it.
 */
function predateUserDocs(w) {
  rmSync(join(w.project, 'docs/user'), { recursive: true, force: true });
  rmSync(join(w.project, '.tropis/scripts/user-docs.mjs'));
  const record = recordOfProject(w.project);
  delete record.files['.tropis/scripts/user-docs.mjs'];
  write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
}

/** Makes the project predate the guidance on search: no user-docs-search.mjs, no record of it. */
function predateSearch(w) {
  rmSync(join(w.project, '.tropis/scripts/user-docs-search.mjs'));
  const record = recordOfProject(w.project);
  delete record.files['.tropis/scripts/user-docs-search.mjs'];
  write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
}

/** Makes the committed project predate the test replay: no replay-tests.mjs, no record of it. */
function predateReplay(w) {
  rmSync(join(w.project, '.tropis/scripts/replay-tests.mjs'));
  const record = recordOfProject(w.project);
  delete record.files['.tropis/scripts/replay-tests.mjs'];
  write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
  w.commit('before the replay');
}

const setUserDocsOff = (w, off) => {
  const path = join(w.project, '.tropis/project.json');
  const settings = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  write(w.project, '.tropis/project.json', `${JSON.stringify({ ...settings, userDocs: { off } }, null, 2)}\n`);
};

/** The report's `User documentation:` section, or null when it has none. */
const userDocsSection = (stdout) => /^User documentation:\n((?: {2}.*\n)*)/m.exec(stdout)?.[1] ?? null;

const PROJECT_FILES = [
  'CLAUDE.md', 'AGENTS.md', 'feature-catalog.yaml', 'docs/verification/README.md', '.tropis/README.md',
];

describe('take-version.mjs', () => {
  it('takes a version', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => {
      bumpNext(root);
      write(root, 'framework/new-doc.md', '# A new document\n');
    });
    const before = snapshot(w.project);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);

    expect(read(w.project, '.claude/commands/next.md')).toBe(w.at('v0.2.1', 'commands/next.md'));
    expect(read(w.project, '.claude/framework/new-doc.md')).toBe(w.at('v0.2.1', 'framework/new-doc.md'));
    const record = recordOfProject(w.project);
    const source = realpathSync(w.tropis);
    expect(record.version).toBe('v0.2.1');
    expect(record.source).toBe(source);
    expect(record).toEqual(recordOf(w.project, 'v0.2.1', source));
    expect(record.files['.claude/framework/new-doc.md']).toBe(fingerprint('# A new document\n'));
    expect(recordProblems(w.project)).toEqual([]);
    for (const rel of PROJECT_FILES) expect(read(w.project, rel)).toBe(before[rel].toString());
    expect(git(w.project, 'log', '--oneline').trim().split('\n')).toHaveLength(1);
    expect(r.stdout).toContain('npm --prefix .tropis test');
    // No Markdown board to build before the checks: the test command follows Next: at once.
    const next = r.stdout.slice(r.stdout.indexOf('Next:'));
    expect(next).not.toContain('npm --prefix .tropis ci');
    expect(next).not.toContain('npm --prefix .tropis run board');
    expect(next.startsWith('Next:\n  npm --prefix .tropis test\n')).toBe(true);
  }), SLOW);

  // covers integration: update-offers-how-to-adopt-each-new-feature#5
  it('names the script that lists the undecided optional features, on a take that adds none', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => bumpNext(root));
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    const next = r.stdout.slice(r.stdout.indexOf('Next:'));
    expect(next).toContain('\n  node .tropis/scripts/optional-features.mjs\n');
    expect(next).toContain('It takes the\n    place of every other offer of a feature in the text of the update command');
    expect(next.indexOf('optional-features.mjs')).toBeLessThan(next.indexOf('  Commit.'));
  }), SLOW);

  it('records the Tropis checkout origin when the checkout has one', () => inWorld({}, (w) => {
    git(w.tropis, 'remote', 'add', 'origin', 'https://example.test/tropis.git');
    w.release('v0.2.1', (root) => bumpNext(root));
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(recordOfProject(w.project).source).toBe('https://example.test/tropis.git');
  }), SLOW);

  // covers integration: agents-choose-their-model-without-tiers#1
  it("deletes the project's model picks, once, and takes a changed framework document", () => inWorld({}, (w) => {
    const line = 'docs/model-picks.md — model picks are no longer kept; agents start on a Claude Code model alias';
    const picks = '# Model picks\n\n**Last verified: 2026-01-01.**\n\n| Tier | Models |\n|---|---|\n| **Small** | Example Model |\n';
    write(w.project, 'docs/model-picks.md', picks);
    expect(recordProblems(w.project)).toEqual([]);
    expect(shippedFiles(w.project)).not.toContain('docs/model-picks.md');
    w.commit('a project from before the list of included models');
    w.release('v0.2.1', (root) => {
      bumpNext(root);
      edit(root, 'framework/dispatch.md', (t) => `${t}\nA line from the next version.\n`);
    });

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, 'docs/model-picks.md'))).toBe(false);
    const deleted = r.stdout.slice(r.stdout.indexOf('Deleted, no longer shipped:\n'));
    expect(deleted.split('\n\n')[0]).toContain(`  ${line}`);
    expect(read(w.project, '.claude/framework/dispatch.md')).toBe(w.at('v0.2.1', 'framework/dispatch.md'));
    expect(recordProblems(w.project)).toEqual([]);

    w.commit('taken');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(again.stdout).not.toContain('model-picks');
  }), SLOW);

  it('refuses a dirty tree, changing nothing', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    write(w.project, 'stray.txt', 'not committed\n');
    const before = snapshot(w.project);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(
      `take-version: ${w.project} has uncommitted changes. Commit or stash them first; git is this command's backup.\n`,
    );
    expect(r.stdout).toBe('');
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('writes a .new beside a file the project changed and the new version changed too', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    edit(w.project, '.claude/commands/next.md', (t) => `${t}\nOur own line.\n`);
    w.commit();
    const mine = read(w.project, '.claude/commands/next.md');

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, '.claude/commands/next.md')).toBe(mine);
    expect(read(w.project, '.claude/commands/next.md.new')).toBe(w.at('v0.2.1', 'commands/next.md'));
    expect(r.stdout).toContain('.claude/commands/next.md.new');
    expect(recordProblems(w.project)).toHaveLength(1);
    expect(recordProblems(w.project)[0]).toMatch(/^\.claude\/commands\/next\.md was changed after it was installed/);
  }), SLOW);

  it('leaves a changed file alone when the new version did not change it', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    edit(w.project, '.claude/framework/dispatch.md', (t) => `${t}\nOur own line.\n`);
    w.commit();
    const mine = read(w.project, '.claude/framework/dispatch.md');

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, '.claude/framework/dispatch.md')).toBe(mine);
    expect(existsSync(join(w.project, '.claude/framework/dispatch.md.new'))).toBe(false);
    expect(r.stdout).not.toContain('dispatch.md');
  }), SLOW);

  it("writes no .new when the project already made the release's change", () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    edit(w.project, '.claude/commands/next.md', (t) => `${t}\nA line from the next version.\n`);
    w.commit('made the release change by hand');

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.claude/commands/next.md.new'))).toBe(false);
    expect(read(w.project, '.claude/commands/next.md')).toBe(w.at('v0.2.1', 'commands/next.md'));
    expect(r.stdout).toContain("Already the new version's text");
    expect(r.stdout).toContain('.claude/commands/next.md');
    expect(r.stdout).not.toContain('next.md.new');
    expect(fingerprint(read(w.project, '.claude/commands/next.md')))
      .toBe(recordOfProject(w.project).files['.claude/commands/next.md']);
  }), SLOW);

  it('writes no .new for a newly shipped file the project already has with the same text', () => inWorld({}, (w) => {
    const text = '# A brand new command\n';
    w.release('v0.2.1', (root) => write(root, 'commands/brand-new.md', text));
    write(w.project, '.claude/commands/brand-new.md', text);
    w.commit('wrote the new command by hand');

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.claude/commands/brand-new.md.new'))).toBe(false);
    expect(read(w.project, '.claude/commands/brand-new.md')).toBe(text);
    expect(r.stdout).toContain("Already the new version's text");
  }), SLOW);

  it("never touches a project's own README skeleton or settings", () => inWorld({}, (w) => {
    const skeleton = '## Ours\n- **Job:** ours.\n';
    const settings = 'level: suggests\nrefreshedAt: ""\n';
    write(w.project, 'docs/readme/skeleton.md', skeleton);
    write(w.project, 'docs/readme/readme.yaml', settings);
    w.commit();
    w.release('v0.2.1', (root) => edit(root, 'templates/readme-skeleton.md', (t) => `${t}\nA line from the next version.\n`));

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, 'docs/readme/skeleton.md')).toBe(skeleton);
    expect(read(w.project, 'docs/readme/readme.yaml')).toBe(settings);
    expect(existsSync(join(w.project, 'docs/readme/skeleton.md.new'))).toBe(false);
    expect(existsSync(join(w.project, 'docs/readme/readme.yaml.new'))).toBe(false);
    // The take did replace the default skeleton, so the project's copy was left alone by
    // choice, not because nothing changed.
    expect(read(w.project, '.tropis/templates/readme-skeleton.md')).toContain('A line from the next version.');
  }), SLOW);

  // covers unit: user-docs-take-a-project-stylesheet#2
  it("leaves a project's user documentation stylesheet alone when the shipped theme changes", () => inWorld({}, (w) => {
    const css = '.vp-doc img { border: 1px solid red; }\n';
    write(w.project, 'docs/user/theme.css', css);
    w.commit();
    w.release('v0.2.1', (root) => edit(root, 'templates/docs-site/theme/index.mjs', (t) => `${t}\n// A line from the next version.\n`));

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, 'docs/user/theme.css')).toBe(css);
    expect(existsSync(join(w.project, 'docs/user/theme.css.new'))).toBe(false);
    // The take did replace the shipped theme, so the stylesheet survived by choice.
    expect(read(w.project, '.tropis/docs-site/theme/index.mjs')).toContain('A line from the next version.');
  }), SLOW);

  // covers unit: dependency-licences-are-checked#2
  it("never touches a project's allowed licences or its notices", () => inWorld({}, (w) => {
    const allowed = 'licences: [MIT]\nexceptions: []\n';
    const notices = '# Third-party notices\n\nThe project\'s own copy.\n';
    write(w.project, 'allowed-licences.yaml', allowed);
    write(w.project, 'THIRD-PARTY-NOTICES.md', notices);
    w.commit();
    w.release('v0.2.1', (root) => edit(root, 'templates/allowed-licences.yaml', (t) => `${t}# A line from the next version.\n`));

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, 'allowed-licences.yaml')).toBe(allowed);
    expect(read(w.project, 'THIRD-PARTY-NOTICES.md')).toBe(notices);
    expect(existsSync(join(w.project, 'allowed-licences.yaml.new'))).toBe(false);
    expect(existsSync(join(w.project, 'THIRD-PARTY-NOTICES.md.new'))).toBe(false);
    expect(read(w.project, '.tropis/templates/allowed-licences.yaml')).toContain('# A line from the next version.');
  }), SLOW);

  it('moves .claude/project.json into .tropis/project.json, keeping the name', () => inWorld({ name: 'Example Project' }, (w) => {
    // The hooks read the settings from .tropis/ now; an update that left the old file
    // behind would silence the public-exposure hook with no sign it had.
    write(w.project, '.claude/project.json', '{ "public": true, "ungated": "no gate on this host" }\n');
    w.commit('declare the project public');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const settings = JSON.parse(read(w.project, '.tropis/project.json'));
    expect(settings).toEqual({ name: 'Example Project', evidence: SET_UP, public: true, ungated: 'no gate on this host' });
    expect(Object.keys(settings)[0]).toBe('name');
    expect(existsSync(join(w.project, '.claude/project.json'))).toBe(false);
    expect(existsSync(join(w.project, '.tropis/project.json.new'))).toBe(false);
    expect(r.stdout).toContain('Moved:');
    expect(r.stdout).toContain('.claude/project.json → .tropis/project.json');
    expect(Object.keys(recordOfProject(w.project).files)).not.toContain('.tropis/project.json');
  }), SLOW);

  it('moves .claude/project.json when setup wrote no name', () => inWorld({}, (w) => {
    write(w.project, '.claude/project.json', '{ "public": true }\n');
    w.commit('declare the project public');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(JSON.parse(read(w.project, '.tropis/project.json'))).toEqual({ evidence: SET_UP, public: true });
    expect(existsSync(join(w.project, '.claude/project.json'))).toBe(false);
  }), SLOW);

  it('refuses when the two settings files disagree, and changes nothing', () => inWorld({ name: 'Example Project' }, (w) => {
    write(w.project, '.claude/project.json', '{ "name": "Other" }\n');
    w.commit('an old name');
    w.release('v0.2.1', bumpNext);
    const before = snapshot(w.project);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('.claude/project.json and');
    expect(r.stderr).toContain('.tropis/project.json both set "name", differently.');
    expect(git(w.project, 'status', '--porcelain')).toBe('');
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('refuses a settings file that is not a JSON object', () => inWorld({}, (w) => {
    write(w.project, '.claude/project.json', '[1]\n');
    w.commit('a list');
    w.release('v0.2.1', bumpNext);
    const before = snapshot(w.project);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('.claude/project.json is not a JSON object.');
    expect(git(w.project, 'status', '--porcelain')).toBe('');
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('moves .claude/worktree-setup.txt to .tropis/', () => inWorld({}, (w) => {
    const setup = 'npm ci\nnpm --prefix .tropis ci\n';
    write(w.project, '.claude/worktree-setup.txt', setup);
    w.commit('a worktree setup');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, '.tropis/worktree-setup.txt')).toBe(setup);
    expect(existsSync(join(w.project, '.claude/worktree-setup.txt'))).toBe(false);
    expect(r.stdout).toContain('.claude/worktree-setup.txt → .tropis/worktree-setup.txt');
    expect(Object.keys(recordOfProject(w.project).files)).not.toContain('.tropis/worktree-setup.txt');

    w.commit('taken');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(read(w.project, '.tropis/worktree-setup.txt')).toBe(setup);
  }), SLOW);

  // covers integration: framework-supports-claude-code-only#3
  it('deletes the generated .cursor/rules files and keeps a hand-written one, once', () => inWorld({}, (w) => {
    write(w.project, '.cursor/rules/tests.mdc', stamped('---\nglobs: **/*.test.*\nalwaysApply: false\n---\n\nTests.\n'));
    write(w.project, '.cursor/rules/imported-workflow.mdc', stamped('---\nalwaysApply: true\n---\n\nWorkflow.\n'));
    write(w.project, '.cursor/rules/ours.mdc', OUR_CURSOR_RULE);
    w.commit('a project from before Claude Code only');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.cursor/rules/tests.mdc'))).toBe(false);
    expect(existsSync(join(w.project, '.cursor/rules/imported-workflow.mdc'))).toBe(false);
    expect(read(w.project, '.cursor/rules/ours.mdc')).toBe(OUR_CURSOR_RULE);
    const deleted = r.stdout.slice(r.stdout.indexOf('Deleted, no longer shipped:\n'));
    expect(r.stdout).toContain('Deleted, no longer shipped:\n');
    expect(deleted.split('\n\n')[0]).toContain('  .cursor/rules/ — 2 generated rule files; Tropis writes its rules for Claude Code only');
    expect(r.stdout).not.toContain('ours.mdc');

    w.commit('taken');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(again.stdout).not.toContain('.cursor/');
    expect(read(w.project, '.cursor/rules/ours.mdc')).toBe(OUR_CURSOR_RULE);
  }), SLOW);

  // covers integration: framework-supports-claude-code-only#3
  it('removes .cursor/ when one generated rule file was all it held, and says file', () => inWorld({}, (w) => {
    write(w.project, '.cursor/rules/tests.mdc', stamped('---\nglobs: **/*.test.*\nalwaysApply: false\n---\n\nTests.\n'));
    w.commit('a project from before Claude Code only');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.cursor'))).toBe(false);
    expect(r.stdout).toContain('  .cursor/rules/ — 1 generated rule file; Tropis writes its rules for Claude Code only');
  }), SLOW);

  // covers unit: board-has-no-markdown-file#1
  it('deletes a committed docs/backlog-board/BOARD.md, once', () => inWorld({}, (w) => {
    const line = 'docs/backlog-board/BOARD.md — the Markdown board is no longer built; docs/backlog-board/index.html is the board';
    write(w.project, 'docs/backlog-board/BOARD.md', '# Backlog\n');
    w.commit('a project from before the page alone');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, 'docs/backlog-board/BOARD.md'))).toBe(false);
    const deleted = r.stdout.slice(r.stdout.indexOf('Deleted, no longer shipped:\n'));
    expect(r.stdout).toContain('Deleted, no longer shipped:\n');
    expect(deleted.split('\n\n')[0]).toContain(`  ${line}`);

    w.commit('taken');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(again.stdout).not.toContain('BOARD.md');
  }), SLOW);

  // covers unit: verification-log-entries-do-not-collide#4
  it('moves docs/verification-log.md into docs/verification/, once', () => inWorld({}, (w) => {
    const fence = '`'.repeat(3);
    const head = [
      '# Manual verification log', '', 'Our intro.', '', '## Entry template', '',
      `${fence}markdown`, '### YYYY-MM-DD — <what was checked> (<kind>)', fence, '', '## Entries', '', '',
    ].join('\n');
    const first = [
      '### 2026-12-02 — The board shows bands (visual)', '', '- **Result:** fail — step 1: nothing', '',
      '#### Round 2 — 2026-12-03 — fixed', '', '- **Result:** pass', '',
    ].join('\n');
    const second = ['### 2026-12-01 — Setup prints the steps', '', '- **Result:** pending', ''].join('\n');
    rmSync(join(w.project, 'docs/verification'), { recursive: true, force: true });
    write(w.project, 'docs/verification-log.md', `${head}${first}\n${second}`);
    w.commit('a project from before the folder');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, 'docs/verification-log.md'))).toBe(false);
    expect(readdirSync(join(w.project, 'docs/verification')).sort()).toEqual([
      '2026-12-01-setup-prints-the-steps.md', '2026-12-02-the-board-shows-bands.md', 'README.md',
    ]);
    expect(read(w.project, 'docs/verification/2026-12-02-the-board-shows-bands.md')).toBe(first);
    expect(read(w.project, 'docs/verification/2026-12-01-setup-prints-the-steps.md')).toBe(second);
    expect(read(w.project, 'docs/verification/README.md')).toBe(w.at('v0.2.1', 'templates/verification/README.md'));
    expect(r.stdout).toContain('Moved:\n');
    expect(r.stdout).toContain(
      'docs/verification-log.md → docs/verification/ (2 entries; its head is now docs/verification/README.md)',
    );

    w.commit('taken');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const before = snapshot(join(w.project, 'docs/verification'));
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(again.stdout).not.toContain('docs/verification-log.md →');
    expect(snapshot(join(w.project, 'docs/verification'))).toEqual(before);
  }), SLOW);

  // covers unit: verification-log-entries-do-not-collide#4
  it('points the old log path at the folder in the text the project owns, once', () => inWorld({}, (w) => {
    const old = '`docs/verification-log.md`';
    const folder = '`docs/verification/`';
    const shippedLine = `Shipped text may still say ${old} where it means the log.`;
    rmSync(join(w.project, 'docs/verification'), { recursive: true, force: true });
    write(w.project, 'docs/verification-log.md', '# Log\n\n## Entries\n\n### 2026-12-01 — One (visual)\n\n- **Result:** pass\n');
    edit(w.project, RELEASE, (t) => fillNamed(t, 'run-from', `- Run from: the entry in ${old}, unquoted docs/verification-log.md stays.`));
    write(w.project, '.claude/rule-additions/planning.md', `Record checks in ${old}.\nAgain ${old}.\n`);
    write(w.project, 'AGENTS.md', `# Ours\n\nSee ${old}.\n`);
    w.commit('a project from before the folder');
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', (t) => `${t}\n${shippedLine}\n`));

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, RELEASE)).toContain(`- Run from: the entry in ${folder}, unquoted docs/verification-log.md stays.`);
    expect(read(w.project, RELEASE)).toContain(shippedLine);
    expect(read(w.project, '.claude/rule-additions/planning.md')).toBe(`Record checks in ${folder}.\nAgain ${folder}.\n`);
    expect(read(w.project, 'AGENTS.md')).toBe(`# Ours\n\nSee ${folder}.\n`);
    for (const f of [RELEASE, '.claude/rule-additions/planning.md', 'AGENTS.md']) {
      expect(r.stdout).toContain(`docs/verification-log.md → docs/verification/ in ${f}\n`);
    }

    w.commit('taken');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const before = snapshot(w.project);
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(again.stdout).not.toContain('docs/verification-log.md → docs/verification/ in');
    expect(read(w.project, 'AGENTS.md')).toBe(`# Ours\n\nSee ${folder}.\n`);
    expect(before).toBeDefined();
  }), SLOW);

  it('refuses when both worktree setup files exist and differ', () => inWorld({}, (w) => {
    write(w.project, '.claude/worktree-setup.txt', 'npm ci\n');
    write(w.project, '.tropis/worktree-setup.txt', 'npm run other\n');
    w.commit('two setups');
    w.release('v0.2.1', bumpNext);
    const before = snapshot(w.project);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('.claude/worktree-setup.txt and');
    expect(r.stderr).toContain('.tropis/worktree-setup.txt both exist, with different commands.');
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('carries a filled fill-in into the new text', () => inWorld({}, (w) => {
    const filled = '- Run from: the root of this repository.';
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', (t) => {
      const next = t.replace('## Stage 1 — Pre-flight', '## Stage 1 — Preflight');
      expect(next).not.toBe(t);
      return next;
    }));
    edit(w.project, '.claude/commands/release.md', (t) => fillBlock(t, filled));
    w.commit();

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.claude/commands/release.md.new'))).toBe(false);
    const result = read(w.project, '.claude/commands/release.md');
    expect(result).toBe(fillBlock(w.at('v0.2.1', 'commands/release.md'), filled));
    expect(result).toContain('## Stage 1 — Preflight');
    expect(result).toContain(filled);
  }), SLOW);

  it('removes a file no longer shipped when unchanged, keeps it when changed', () => inWorld({
    v020: { 'framework/gone-a.md': '# Gone A\n', 'framework/gone-b.md': '# Gone B\n' },
  }, (w) => {
    w.release('v0.2.1', (root) => {
      rmSync(join(root, 'framework/gone-a.md'));
      rmSync(join(root, 'framework/gone-b.md'));
    });
    edit(w.project, '.claude/framework/gone-b.md', (t) => `${t}Our own line.\n`);
    w.commit();
    expect(existsSync(join(w.project, '.claude/framework/gone-a.md'))).toBe(true);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.claude/framework/gone-a.md'))).toBe(false);
    expect(read(w.project, '.claude/framework/gone-b.md')).toBe('# Gone B\nOur own line.\n');
    expect(r.stdout).toContain('.claude/framework/gone-b.md — no longer shipped, kept because you changed it');
    expect(r.stdout).not.toMatch(/gone-a\.md — no longer shipped/);
    expect(shippedFiles(w.project)).not.toContain('.claude/framework/gone-a.md');
    expect(recordOfProject(w.project).files).not.toHaveProperty(['.claude/framework/gone-b.md']);
  }), SLOW);

  const droppedRuleWorld = () => ({
    v020: {
      'rules/extra.md': '# Extra\n\nA rule this release ships.\n',
      'templates/rule-areas.json': `${JSON.stringify({
        ...JSON.parse(readFileSync(join(blueprint, 'templates/rule-areas.json'), 'utf8')),
        extra: ['extra/**'],
      }, null, 2)}\n`,
    },
  });
  const regenerate = (w) => {
    const generated = spawnSync('node', ['.tropis/scripts/generate-rules.mjs'], { cwd: w.project, encoding: 'utf8' });
    if (generated.status !== 0) throw new Error(generated.stderr || generated.stdout);
  };
  const dropExtra = (w) => w.release('v0.2.1', (root) => {
    rmSync(join(root, 'rules/extra.md'));
    const areas = JSON.parse(read(root, 'templates/rule-areas.json'));
    delete areas.extra;
    write(root, 'templates/rule-areas.json', `${JSON.stringify(areas, null, 2)}\n`);
  });
  const REPORT_LINE = '.claude/rules/extra.md — rule extra is no longer shipped';

  it('keeps a dropped rule the project edited as its own rule', () => inWorld(droppedRuleWorld(), (w) => {
    edit(w.project, '.tropis/rules/extra.md', (t) => `${t}\nThe project's own line.\n`);
    regenerate(w);
    w.commit('edit extra');
    dropExtra(w);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.tropis/rules/extra.md'))).toBe(false);
    const own = read(w.project, '.claude/rules/extra.md');
    expect(own.startsWith('---\npaths: ["extra/**"]\n---\n')).toBe(true);
    expect(own).toContain("The project's own line.");
    expect(existsSync(join(w.project, '.cursor'))).toBe(false);
    expect(JSON.parse(read(w.project, '.claude/rule-areas.json'))).not.toHaveProperty('extra');
    expect(r.stdout).toContain(REPORT_LINE);
    expect(r.stdout).not.toContain('.tropis/rules/extra.md — no longer shipped');
    const again = spawnSync('node', ['.tropis/scripts/generate-rules.mjs', '--check'], { cwd: w.project, encoding: 'utf8' });
    expect(again.status).toBe(0);
  }), SLOW);

  it('keeps a dropped rule the project added to as its own rule', () => inWorld(droppedRuleWorld(), (w) => {
    write(w.project, '.claude/rule-additions/extra.md', 'Remember the extra thing.\n');
    regenerate(w);
    w.commit('additions to extra');
    dropExtra(w);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const own = read(w.project, '.claude/rules/extra.md');
    expect(own.startsWith('---\npaths: ["extra/**"]\n---\n')).toBe(true);
    expect(own).toContain('A rule this release ships.');
    expect(own).toContain('Remember the extra thing.');
    expect(existsSync(join(w.project, '.claude/rule-additions/extra.md'))).toBe(false);
    expect(existsSync(join(w.project, '.tropis/rules/extra.md'))).toBe(false);
    expect(r.stdout).toContain(REPORT_LINE);
  }), SLOW);

  it('deletes a dropped rule the project left alone, with its area', () => inWorld(droppedRuleWorld(), (w) => {
    dropExtra(w);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    for (const rel of ['.tropis/rules/extra.md', '.claude/rules/extra.md', '.cursor/rules/extra.mdc']) {
      expect(existsSync(join(w.project, rel))).toBe(false);
    }
    expect(r.stdout).not.toContain('rule extra is no longer shipped');
  }), SLOW);

  it('does not restore a file the project deleted', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => edit(root, 'commands/idea.md', (t) => `${t}\nA line from the next version.\n`));
    rmSync(join(w.project, '.claude/commands/idea.md'));
    w.commit();

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.claude/commands/idea.md'))).toBe(false);
    expect(existsSync(join(w.project, '.claude/commands/idea.md.new'))).toBe(false);
    expect(r.stdout).toContain('.claude/commands/idea.md — removed by the project, not restored');
  }), SLOW);

  it('names a file the project deleted even when the new version left it unchanged', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    rmSync(join(w.project, '.claude/commands/idea.md'));
    w.commit();

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, '.claude/commands/idea.md'))).toBe(false);
    expect(r.stdout).toContain('.claude/commands/idea.md — removed by the project, not restored');
  }), SLOW);

  it('adds the pipeline workflows to a project whose record never listed them', () => inWorld({}, (w) => {
    const paths = [
      '.github/workflows/tropis-framework-checks.yml',
      '.github/workflows/tropis-pipeline.yml',
    ];
    for (const rel of paths) rmSync(join(w.project, rel));
    const record = JSON.parse(read(w.project, '.tropis/installed.json'));
    for (const rel of paths) delete record.files[rel];
    write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
    w.commit('record from before the pipeline workflows shipped');
    w.release('v0.2.1', (root) => edit(root, 'templates/github/tropis-pipeline.yml', (t) => `${t}\n# release\n`));

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(
      /Added:\n {2}\.github\/workflows\/tropis-framework-checks\.yml\n {2}\.github\/workflows\/tropis-pipeline\.yml\n/,
    );
    for (const rel of paths) expect(existsSync(join(w.project, rel))).toBe(true);
  }), SLOW);

  describe('the record of what starts the saved secrets check', () => {
    const WORKFLOW = '.github/workflows/tropis-saved-secrets.yml';
    const RECORD = '.github/workflow-triggers.yaml';
    const OWN = 'triggers:\n  - workflow: own.yml\n    event: schedule\n    starts: Nightly.\n    bills: A minute.\n    why: A report.\n    exception: none\n';
    /** A project that took a release from before the workflow, with its own record or none. */
    const before = (w, record) => {
      rmSync(join(w.project, WORKFLOW));
      rmSync(join(w.project, RECORD));
      if (record !== null) write(w.project, RECORD, record);
      const installed = JSON.parse(read(w.project, '.tropis/installed.json'));
      delete installed.files[WORKFLOW];
      write(w.project, '.tropis/installed.json', `${JSON.stringify(installed, null, 2)}\n`);
      w.commit('from before the saved secrets check');
      w.release('v0.2.1', bumpNext);
      return w.take('v0.2.1');
    };

    // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#10
    it('gains the entry when the workflow arrives, and once', () => inWorld({}, (w) => {
      const r = before(w, OWN);
      expect([r.status, r.stderr]).toEqual([0, '']);
      expect(r.stdout).toContain('Workflow triggers:\n  added the entry of .github/workflows/tropis-saved-secrets.yml');
      const after = read(w.project, RECORD);
      expect(after.startsWith(OWN)).toBe(true);
      expect(after.match(/- workflow: /g)).toHaveLength(2);
      expect(after).toContain('\n  - workflow: tropis-saved-secrets.yml\n    event: pull_request_target\n');
      w.commit('taken');
      w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
      expect(w.take('v0.2.2').stdout).not.toContain('Workflow triggers:');
      expect(read(w.project, RECORD)).toBe(after);
    }), SLOW);

    // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#10
    it('is written where the project has none', () => inWorld({}, (w) => {
      expect(before(w, null).status).toBe(0);
      expect(read(w.project, RECORD)).toContain('\ntriggers:\n  - workflow: tropis-saved-secrets.yml\n');
    }), SLOW);

    it('is left alone in a shape it cannot add to, and the entry is printed', () => inWorld({}, (w) => {
      const r = before(w, 'triggers: none\n');
      expect(r.status).toBe(0);
      expect(read(w.project, RECORD)).toBe('triggers: none\n');
      const needs = r.stdout.slice(r.stdout.indexOf('Needs a decision:'));
      expect(needs).toContain('.github/workflow-triggers.yaml has a shape this cannot add to');
      expect(needs).toContain('- workflow: tropis-saved-secrets.yml\n    event: pull_request_target\n');
    }), SLOW);

    it('gains nothing in a project that deleted the workflow', () => inWorld({}, (w) => {
      rmSync(join(w.project, WORKFLOW));
      write(w.project, RECORD, OWN);
      w.commit('does without the check');
      w.release('v0.2.1', bumpNext);
      expect(w.take('v0.2.1').status).toBe(0);
      expect(existsSync(join(w.project, WORKFLOW))).toBe(false);
      expect(read(w.project, RECORD)).toBe(OWN);
    }), SLOW);

    describe('in a project that says it is public', () => {
      const makePublic = (w) => {
        edit(w.project, '.tropis/project.json', (t) => JSON.stringify({ ...JSON.parse(t), public: true }));
        w.commit('public');
      };

      // covers integration: a-public-repository-has-no-failed-saved-secrets-run#1
      it('goes with the workflow, and no later take mentions either', () => inWorld({}, (w) => {
        edit(w.project, RECORD, (t) => t.replace('triggers:\n', `${OWN}`));
        makePublic(w);
        w.release('v0.2.1', (root) => { bumpNext(root); edit(root, `templates/github/tropis-saved-secrets.yml`, (t) => `${t}# newer\n`); });
        const r = w.take('v0.2.1');
        expect([r.status, r.stderr]).toEqual([0, '']);
        expect(r.stdout).toContain(`Check for saved secrets:\n  removed ${WORKFLOW} and its entry in ${RECORD}: GitHub blocks the event that starts it in a public repository\n  If your main branch requires the status "saved secrets", take it out`);
        expect(r.stdout.split('tropis-saved-secrets')).toHaveLength(2);
        expect(existsSync(join(w.project, WORKFLOW))).toBe(false);
        expect(YAML.parse(read(w.project, RECORD)).triggers.map(({ workflow }) => workflow)).toEqual(['own.yml']);
        w.commit('taken');
        w.release('v0.2.2', bumpNext);
        const later = w.take('v0.2.2').stdout;
        expect(later).not.toMatch(/saved.secrets/);
        expect(existsSync(join(w.project, WORKFLOW))).toBe(false);
      }), SLOW);

      // covers integration: a-public-repository-has-no-failed-saved-secrets-run#1
      it('is never added when the release that brings the workflow arrives', () => inWorld({}, (w) => {
        makePublic(w);
        const r = before(w, OWN);
        expect([r.status, r.stderr]).toEqual([0, '']);
        expect(r.stdout).not.toContain('tropis-saved-secrets');
        expect(existsSync(join(w.project, WORKFLOW))).toBe(false);
        expect(read(w.project, RECORD)).toBe(OWN);
      }), SLOW);

      // covers integration: a-public-repository-has-no-failed-saved-secrets-run#1
      it('stays with a workflow the project edited, and the report says why it is of no use', () => inWorld({}, (w) => {
        edit(w.project, WORKFLOW, (t) => `${t}# ours\n`);
        makePublic(w);
        const record = read(w.project, RECORD);
        w.release('v0.2.1', bumpNext);
        const r = w.take('v0.2.1');
        expect(r.status).toBe(0);
        expect(read(w.project, WORKFLOW)).toMatch(/# ours\n$/);
        expect(read(w.project, RECORD)).toBe(record);
        expect(r.stdout.slice(r.stdout.indexOf('Needs a decision:'))).toContain(`${WORKFLOW} — kept because you changed it, but GitHub blocks the event that starts it in a public repository. To take it and its entry out: node .tropis/scripts/saved-secrets.mjs remove\n`);
      }), SLOW);

      it('is left to a person in a shape it cannot edit', () => inWorld({}, (w) => {
        write(w.project, RECORD, 'triggers: [{ workflow: tropis-saved-secrets.yml }]\n');
        makePublic(w);
        w.release('v0.2.1', bumpNext);
        const r = w.take('v0.2.1');
        expect(existsSync(join(w.project, WORKFLOW))).toBe(false);
        expect(r.stdout.slice(r.stdout.indexOf('Needs a decision:'))).toContain(`${RECORD} has a shape this cannot edit`);
      }), SLOW);
    });

    // covers integration: a-public-repository-has-no-failed-saved-secrets-run#1
    it.each([['says nothing', undefined], ['says false', false], ['says "true" as text', 'true']])('stays in a project that %s about being public', (_, value) => inWorld({}, (w) => {
      if (value !== undefined) edit(w.project, '.tropis/project.json', (t) => JSON.stringify({ ...JSON.parse(t), public: value }));
      const record = read(w.project, RECORD);
      if (value !== undefined) w.commit('private');
      w.release('v0.2.1', bumpNext);
      expect(w.take('v0.2.1').stdout).not.toContain('Check for saved secrets');
      expect(existsSync(join(w.project, WORKFLOW))).toBe(true);
      expect(read(w.project, RECORD)).toBe(record);
    }), SLOW);
  });

  describe('the first record of what the project\'s own workflows upload', () => {
    const SCRIPT = '.tropis/scripts/workflow-uploads.mjs';
    const NIGHTLY = '.github/workflows/nightly.yml';
    const STEP = { file: NIGHTLY, step: 'report / Keep the report', uploads: 'actions/upload-artifact with path: report/' };
    const TEXT = 'on: workflow_dispatch\njobs:\n  report:\n    steps:\n      - name: Keep the report\n        uses: actions/upload-artifact@v7\n        with:\n          path: report/\n';
    /** A project from before the check, with `workflow` as its own, and the yaml package or none. */
    const before = (w, { workflow = TEXT, packages = true, own } = {}) => {
      rmSync(join(w.project, SCRIPT));
      const installed = recordOfProject(w.project);
      delete installed.files[SCRIPT];
      write(w.project, '.tropis/installed.json', `${JSON.stringify(installed, null, 2)}\n`);
      if (workflow) write(w.project, NIGHTLY, workflow);
      if (own) edit(w.project, '.tropis/project.json', (t) => JSON.stringify({ ...JSON.parse(t), allowedUploads: own }));
      if (packages) {
        mkdirSync(join(w.project, '.tropis/node_modules'));
        symlinkSync(realpathSync(join(blueprint, 'node_modules/yaml')), join(w.project, '.tropis/node_modules/yaml'));
      }
      w.commit('from before the check of uploads');
      w.release('v0.2.1', bumpNext);
      const r = w.take('v0.2.1');
      expect([r.status, r.stderr]).toEqual([0, '']);
      return r.stdout;
    };
    const settingsAfter = (w) => JSON.parse(read(w.project, '.tropis/project.json'));

    // covers integration: own-workflows-upload-only-what-is-approved#2
    it('is written when the check arrives, and once, so the check passes', () => inWorld({}, (w) => {
      const settings = settingsAfter(w);
      const said = before(w);
      expect(settingsAfter(w)).toEqual({
        ...settings, allowedUploads: [{ ...STEP, reason: 'there before v0.2.1 brought this check; nobody has looked at it yet' }],
      });
      expect(said).toContain(`Uploads in your own workflows:\n  ${NIGHTLY}, step "${STEP.step}": ${STEP.uploads}\n  Each is recorded`);
      expect(projectUploads(w.project, YAML)).toEqual([]);
      edit(w.project, NIGHTLY, (t) => t.replace('path: report/', 'path: .'));
      w.commit('taken, and another path');
      w.release('v0.2.2', bumpNext);
      expect(w.take('v0.2.2').stdout).not.toContain('Uploads in your own workflows');
      expect(settingsAfter(w).allowedUploads).toHaveLength(1);
      expect(projectUploads(w.project, YAML)).toHaveLength(1);
      // Deleting the list does not have a later take approve everything again.
      edit(w.project, '.tropis/project.json', (t) => JSON.stringify({ ...JSON.parse(t), allowedUploads: undefined }));
      w.commit('taken, and no list');
      w.release('v0.2.3', bumpNext);
      w.take('v0.2.3');
      expect(settingsAfter(w).allowedUploads).toBeUndefined();
    }), SLOW);

    it('says which workflow it could not read', () => {
      const unread = `Uploads in your own workflows:\n  ${NIGHTLY}: not valid YAML, so what it uploads was not read\n`;
      inWorld({}, (w) => expect(before(w, { workflow: 'a: [\n' })).toContain(unread));
      inWorld({}, (w) => {
        write(w.project, '.github/workflows/send.yml', TEXT);
        expect(before(w, { workflow: 'a: [\n' })).toContain(`${unread}  .github/workflows/send.yml, step`);
      });
    }, SLOW);

    it('is empty without uploads, and leaves a list the project has', () => {
      inWorld({}, (w) => {
        expect(before(w, { workflow: null })).not.toContain('Uploads in your own workflows');
        expect(settingsAfter(w).allowedUploads).toEqual([]);
      });
      inWorld({}, (w) => {
        before(w, { own: [{ ...STEP, reason: 'ours' }] });
        expect(settingsAfter(w).allowedUploads).toEqual([{ ...STEP, reason: 'ours' }]);
      });
    }, SLOW);

    // covers integration: own-workflows-upload-only-what-is-approved#2
    it('is left to a command the report names where the packages are missing', () => inWorld({}, (w) => {
      const said = before(w, { packages: false });
      expect(settingsAfter(w).allowedUploads).toBeUndefined();
      expect(said.slice(said.indexOf('Next:'))).toContain('\n  node .tropis/scripts/workflow-uploads.mjs record\n');
    }), SLOW);
  });

  it('with --from, writes a shipped file the project never had, even when the new version left it unchanged', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    rmSync(join(w.project, '.claude/commands/idea.md'));
    rmSync(join(w.project, '.tropis/installed.json'));
    w.commit('never had idea.md, and no record');

    const r = w.take('v0.2.1', '--from', 'v0.2.0');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, '.claude/commands/idea.md')).toBe(w.at('v0.2.1', 'commands/idea.md'));
    expect(r.stdout).toMatch(/Added:\n(?: {2}.*\n)* {2}\.claude\/commands\/idea\.md\n/);
    expect(r.stdout).not.toContain('idea.md — removed by the project');
  }), SLOW);

  it('merges settings.json: the project keeps its keys and hooks, the shipped hooks follow', () => inWorld({}, (w) => {
    const own = { type: 'command', command: 'bash scripts/our-bash-guard.sh' };
    const readGroup = { matcher: 'Read', hooks: [{ type: 'command', command: 'bash scripts/our-read-guard.sh' }] };
    const settings = JSON.parse(read(w.project, '.claude/settings.json'));
    delete settings._comment;
    settings.permissions = { deny: ['Read(.env)'] };
    const bash = settings.hooks.PreToolUse.find((g) => g.matcher === 'Bash');
    bash.hooks.push(own);
    settings.hooks.PreToolUse.push(readGroup);
    write(w.project, '.claude/settings.json', `${JSON.stringify(settings, null, 2)}\n`);
    w.commit();

    w.release('v0.2.1', (root) => edit(root, 'templates/settings.json', (t) => {
      const next = t.replace('capture-at-merge.sh"', 'capture-at-merge.sh --v021"');
      expect(next).not.toBe(t);
      return next;
    }));

    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    const after = JSON.parse(read(w.project, '.claude/settings.json'));
    expect(after.permissions).toEqual({ deny: ['Read(.env)'] });
    expect(after).not.toHaveProperty('_comment');
    const groups = after.hooks.PreToolUse;
    expect(groups.filter((g) => g.matcher === 'Read')).toEqual([readGroup]);
    const afterBash = groups.filter((g) => g.matcher === 'Bash');
    expect(afterBash).toHaveLength(1);
    expect(afterBash[0].hooks.map((h) => h.command)).toEqual([
      'bash scripts/our-bash-guard.sh',
      'bash .tropis/hooks/capture-at-merge.sh --v021',
      'bash .tropis/hooks/framework-commit-check.sh',
      'bash .tropis/hooks/branch-in-worktree.sh',
      'bash .tropis/hooks/public-exposure-check.sh',
      'bash .tropis/hooks/secrets-at-commit.sh',
    ]);
    expect(afterBash[0].hooks[2].if).toBe('Bash(git commit *)');
    expect(groups.map((g) => g.matcher).sort()).toEqual([
      'Bash', 'Edit', 'Read', 'Write', 'mcp__.*__(interrupt_session|archive_session)',
    ]);
    expect(r.stdout).not.toContain('settings.json.new');
    expect(existsSync(join(w.project, '.claude/settings.json.new'))).toBe(false);
  }), SLOW);

  it('adds new rule areas and ignore lines, keeping the project values', () => inWorld({}, (w) => {
    const areasPath = '.claude/rule-areas.json';
    const areas = JSON.parse(read(w.project, areasPath));
    areas.catalogs = ['feature-catalog.yaml', 'our-catalog.yaml'];
    write(w.project, areasPath, `${JSON.stringify(areas, null, 2)}\n`);
    w.commit();

    w.release('v0.2.1', (root) => {
      write(root, 'rules/extra.md', '# An extra rule\n<!-- layer: framework -->\n\n- Be extra.\n');
      edit(root, 'templates/rule-areas.json', (t) => {
        const next = t.replace('"catalogs"', '"extra": ["extra/**"],\n  "catalogs"');
        expect(next).not.toBe(t);
        return next;
      });
      edit(root, 'scripts/set-up-project.sh', (t) => {
        const line = "append_once .gitignore '.claude/settings.local.json'";
        const next = t.replace(line, `${line}\nappend_once .gitignore '.tropis/extra-output/'`);
        expect(next).not.toBe(t);
        return next;
      });
    });

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(JSON.parse(read(w.project, areasPath))).toEqual({ ...areas, extra: ['extra/**'] });
    expect(read(w.project, areasPath)).toContain('"extra": ["extra/**"]');
    expect(existsSync(join(w.project, '.claude/rules/extra.md'))).toBe(true);
    expect(existsSync(join(w.project, '.cursor'))).toBe(false);
    const ignore = read(w.project, '.gitignore').split('\n');
    expect(ignore.filter((l) => l === '.tropis/extra-output/')).toHaveLength(1);
    expect(ignore).toContain('.tropis/node_modules/');
    expect(r.stdout).toContain('extra');
  }), SLOW);

  // covers integration: a-job-leaves-no-test-output-on-the-runner#4
  it('puts the ignore lines for .env files first, so the project\'s own lines still win, and the others last', () => inWorld({}, (w) => {
    const own = '# Ours.\n/test-results/\n.env.*\n!.env.test\n';
    write(w.project, '.gitignore', own);
    w.commit();
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const ignore = read(w.project, '.gitignore');
    expect(ignore.startsWith(`.env\n${own}`)).toBe(true);
    const lines = ignore.split('\n');
    for (const line of ['.env', '.env.*', '!.env.example', 'end-to-end-evidence/', 'integration-evidence/', '.auth/']) {
      expect([line, lines.filter((l) => l === line).length]).toEqual([line, 1]);
    }
    expect(lines).not.toContain('test-results/');
    const ignored = (path) => spawnSync('git', ['check-ignore', '-q', path], { cwd: w.project }).status === 0;
    expect(['.env', '.env.production', '.env.test', '.env.example', 'e2e/.auth/user.json', 'test-results/a'].map((path) => [path, ignored(path)]))
      .toEqual([['.env', true], ['.env.production', true], ['.env.test', false], ['.env.example', false], ['e2e/.auth/user.json', true], ['test-results/a', true]]);
  }), SLOW);

  it('writes the same ignore file as setup does for a project with none, and for one with its own lines', () => {
    for (const own of ['', '.env*\n', '/.env\n/test-results/\n', '!.env.test\nbuild']) {
      const parent = mkdtempSync(join(tmpdir(), 'tv-same-'));
      try {
        const [bare, project] = ['bare', 'project'].map((name) => join(parent, name));
        for (const dir of [bare, project]) {
          mkdirSync(dir);
          git(dir, 'init', '-q', '-b', 'main');
          if (dir === project) write(dir, '.gitignore', own);
          expect(spawnSync('bash', [join(blueprint, 'scripts/set-up-project.sh'), dir], { encoding: 'utf8' }).status).toBe(0);
        }
        expect(appendMissingLines(own, read(bare, '.gitignore'))).toBe(read(project, '.gitignore'));
      } finally {
        rmSync(parent, { recursive: true, force: true });
      }
    }
  }, SLOW);

  it('adds no ignore or export-ignore line the project has in the other form', () => inWorld({}, (w) => {
    edit(w.project, '.gitattributes', (t) => {
      const next = t.replace(/^\/(\S+ export-ignore)$/gm, '$1');
      expect(next).not.toBe(t);
      return next;
    });
    edit(w.project, '.gitignore', (t) => {
      const next = t.replace(/^\.tropis\/node_modules\/$/m, '/.tropis/node_modules/');
      expect(next).not.toBe(t);
      return next;
    });
    w.commit();
    const attributes = read(w.project, '.gitattributes');
    const ignore = read(w.project, '.gitignore');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, '.gitattributes')).toBe(attributes);
    expect(read(w.project, '.gitignore')).toBe(ignore);
  }), SLOW);

  it('adds no export-ignore line for a path the project keeps', () => inWorld({}, (w) => {
    edit(w.project, '.gitattributes', (t) => {
      const next = t.replace('/docs/readme/ export-ignore\n', '');
      expect(next).not.toBe(t);
      return `${next}docs/readme/ -export-ignore\n`;
    });
    w.commit();
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const lines = read(w.project, '.gitattributes').split('\n').filter(Boolean);
    expect(lines).not.toContain('/docs/readme/ export-ignore');
    expect(lines).not.toContain('docs/readme/ export-ignore');
    expect(lines.at(-1)).toBe('docs/readme/ -export-ignore');
  }), SLOW);

  it('adds a new export-ignore line anchored', () => inWorld({}, (w) => {
    const before = read(w.project, '.gitattributes');
    w.release('v0.2.1', (root) => {
      bumpNext(root);
      edit(root, 'scripts/set-up-project.sh', (t) => {
        const next = t.replace('docs/BLUEPRINT-UPSTREAM.md;', 'docs/BLUEPRINT-UPSTREAM.md docs/extra/;');
        expect(next).not.toBe(t);
        return next;
      });
    });

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, '.gitattributes')).toBe(`${before}/docs/extra/ export-ignore\n`);
  }), SLOW);

  it("this repository's own ignore files gain nothing from the lines setup writes", () => {
    const parent = mkdtempSync(join(tmpdir(), 'tv-own-'));
    try {
      const project = join(parent, 'example-project');
      mkdirSync(project);
      git(project, 'init', '-q', '-b', 'main');
      const setup = spawnSync('bash', [join(blueprint, 'scripts/set-up-project.sh'), project], { encoding: 'utf8' });
      expect(setup.status).toBe(0);
      for (const file of ['.gitignore', '.gitattributes']) {
        const own = read(blueprint, file);
        expect(appendMissingLines(own, read(project, file), { attributes: file === '.gitattributes' }))
          .toBe(own);
      }
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  }, SLOW);

  it('the operator guide says how to keep a framework path in exported copies', () => {
    expect(read(blueprint, 'templates/README.md').replace(/\s+/g, ' ')).toContain(
      'add a line such as `/docs/readme/ -export-ignore` to `.gitattributes`, and no update excludes it again',
    );
  });

  it('needs --accept-breaking for a breaking release', () => inWorld({}, (w) => {
    w.release('v0.3.0', bumpNext);
    const before = snapshot(w.project);

    const refused = w.take('v0.3.0');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toBe(
      'take-version: v0.3.0 is a breaking release for a project on v0.2.0. Read its section in RELEASES.md, then run again with --accept-breaking.\n',
    );
    expect(snapshot(w.project)).toEqual(before);

    const taken = w.take('v0.3.0', '--accept-breaking');
    expect(taken.stderr).toBe('');
    expect(taken.status).toBe(0);
    expect(recordOfProject(w.project).version).toBe('v0.3.0');
    expect(read(w.project, '.claude/commands/next.md')).toBe(w.at('v0.3.0', 'commands/next.md'));
  }), SLOW);

  it('refuses a version that is not newer than the one held', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    expect(w.take('v0.2.1').status).toBe(0);
    w.commit('took v0.2.1');
    const before = snapshot(w.project);

    const r = w.take('v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`take-version: ${w.project} already holds v0.2.1; v0.2.1 is not newer.\n`);
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('needs --from when there is no record', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    edit(w.project, '.claude/commands/next.md', (t) => `${t}\nOur own line.\n`);
    w.commit();
    const mine = read(w.project, '.claude/commands/next.md');
    rmSync(join(w.project, '.tropis/installed.json'));
    w.commit('delete the record');
    const before = snapshot(w.project);

    const refused = w.take('v0.2.1');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toBe(
      `take-version: ${w.project} has no .tropis/installed.json. Say which version it holds: --from vX.Y.Z.\n`,
    );
    expect(snapshot(w.project)).toEqual(before);

    const r = w.take('v0.2.1', '--from', 'v0.2.0');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, '.claude/commands/next.md')).toBe(mine);
    expect(read(w.project, '.claude/commands/next.md.new')).toBe(w.at('v0.2.1', 'commands/next.md'));
    expect(r.stdout).toContain('.claude/commands/next.md.new');
    expect(recordOfProject(w.project).version).toBe('v0.2.1');
  }), SLOW);

  it('reads a describe string as later than its numbers and earlier than the next release', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    const short = git(w.tropis, 'rev-parse', '--short', 'v0.2.0').trim();
    const held = `v0.2.0-3-g${short}`;
    const record = recordOfProject(w.project);
    write(w.project, '.tropis/installed.json', `${JSON.stringify({ ...record, version: held }, null, 2)}\n`);
    w.commit('record a describe string');
    const before = snapshot(w.project);

    const refused = w.take('v0.2.0');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toBe(`take-version: ${w.project} already holds ${held}; v0.2.0 is not newer.\n`);
    expect(snapshot(w.project)).toEqual(before);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(recordOfProject(w.project).version).toBe('v0.2.1');
  }), SLOW);

  it('refuses a checkout that is not at a tag', () => inWorld({}, (w) => {
    git(w.tropis, 'checkout', '-q', 'main');
    bumpNext(w.tropis);
    git(w.tropis, 'add', '-A');
    git(w.tropis, 'commit', '-qm', 'untagged');
    const described = git(w.tropis, 'describe', '--tags', '--always').trim();
    const before = snapshot(w.project);

    const r = w.take('main');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(
      `take-version: check out a release tag first (git checkout vX.Y.Z); this checkout is ${described}.\n`,
    );
    expect(described).toMatch(/^v0\.2\.0-1-g/);
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('refuses a project that holds .framework/ beside .tropis/, changing nothing', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    mkdirSync(join(w.project, '.framework'));
    write(w.project, '.framework/marker', 'old\n');
    w.commit('both folders');
    const before = snapshot(w.project);

    const r = w.take('v0.2.1', '--accept-breaking');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(
      `take-version: ${w.project} holds the framework in .framework/, a layout this release no longer takes. Remove .framework/, commit, and set the project up again with scripts/set-up-project.sh.\n`,
    );
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('refuses a project that has neither folder, changing nothing', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    rmSync(join(w.project, '.tropis'), { recursive: true });
    w.commit('neither folder');
    const before = snapshot(w.project);

    const r = w.take('v0.2.1', '--accept-breaking');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(
      `take-version: ${w.project} has no .tropis/. Set it up with scripts/set-up-project.sh first.\n`,
    );
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('refuses a project that holds only .framework/, changing nothing', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    renameSync(join(w.project, '.tropis'), join(w.project, '.framework'));
    w.commit('old layout');
    const before = snapshot(w.project);

    const r = w.take('v0.2.1', '--accept-breaking');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(
      `take-version: ${w.project} holds the framework in .framework/, a layout this release no longer takes. Remove .framework/, commit, and set the project up again with scripts/set-up-project.sh.\n`,
    );
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);

  it('writes .new with the fill-ins carried when the project adds a block of its own', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', addStage));
    const runFrom = '- Run from: the root of this repository.';
    // A block outside the fill-ins is an edit outside them: the command is forked.
    edit(w.project, RELEASE, (t) => `${fillNamed(t, 'run-from', runFrom)}\n<!-- project-owned: begin — our own -->\nours\n<!-- project-owned: end -->\n`);
    w.commit();
    const mine = read(w.project, RELEASE);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, RELEASE)).toBe(mine);
    expect(read(w.project, `${RELEASE}.new`)).toBe(fillNamed(w.at('v0.2.1', 'commands/release.md'), 'run-from', runFrom));
    expect(r.stdout).toContain(`${RELEASE}.new — the new version's text; merge it into ${RELEASE}`);
    expect(r.stdout).not.toContain('project-owned blocks differ in number');
    expect(r.stdout).toContain(`  ${RELEASE}.new: not placed in any fill-in; your text is not in the new version:\n      ours`);
  }), SLOW);

  it('carries fill-ins by name and lists nothing when only the text around them changed', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', addStage));
    const readers = '- Readers: the people who run the product.';
    const trigger = '- Promote trigger: gh workflow run promote.yml --ref main -f commit=<commit>';
    edit(w.project, RELEASE, (t) => fillNamed(fillNamed(t, 'readers', readers), 'promote-trigger', trigger));
    w.commit();

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, `${RELEASE}.new`))).toBe(false);
    const result = read(w.project, RELEASE);
    expect(result).toBe(fillNamed(fillNamed(w.at('v0.2.1', 'commands/release.md'), 'readers', readers), 'promote-trigger', trigger));
    expect(result).toContain('## Stage 0 — Before');
    expect(r.stdout).not.toContain('Fill-ins:');
    expect(r.stdout).not.toContain('Read Fill-ins');
  }), SLOW);

  it('lists a renamed, a re-purposed and a removed fill-in, with the removed one\'s text', () => inWorld({}, (w) => {
    const readers = '- Readers: the people who run the product.';
    const trigger = '- Promote trigger: gh workflow run promote.yml --ref main -f commit=<commit>';
    const breaking = '- Breaking: a new permission the product asks for.';
    const oldPurpose = "the command that starts the project's promote pipeline, with <commit> and <version>.";
    const newPurpose = "the command that starts the project's promote pipeline, with <commit> only.";
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', (t) => {
      const next = t
        .replace('begin readers — ', 'begin audience (was readers) — ')
        .replace(oldPurpose, newPurpose)
        .replace(/<!-- project-owned: begin breaking — [^\n]*\n[^\n]*\n<!-- project-owned: end -->\n/, '');
      expect(next).toContain('begin audience (was readers)');
      expect(next).toContain(newPurpose);
      expect(next).not.toContain('begin breaking —');
      return next;
    }));
    edit(w.project, RELEASE, (t) => fillNamed(fillNamed(fillNamed(t, 'readers', readers), 'promote-trigger', trigger), 'breaking', breaking));
    w.commit();

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, `${RELEASE}.new`))).toBe(false);
    const result = read(w.project, RELEASE);
    expect(result).toBe(fillNamed(fillNamed(w.at('v0.2.1', 'commands/release.md'), 'audience', readers), 'promote-trigger', trigger));
    expect(r.stdout).toContain('Fill-ins:');
    expect(r.stdout).toContain(`  ${RELEASE}: audience was readers; your text was carried`);
    expect(r.stdout).toContain(`  ${RELEASE}: promote-trigger now asks for: ${newPurpose} (was: ${oldPurpose}). Check that your text still answers it.`);
    expect(r.stdout).toContain(`  ${RELEASE}: breaking is no longer a fill-in; your text is not in the new version:\n      ${breaking}`);
    const next = r.stdout.slice(r.stdout.indexOf('Next:'));
    expect(next).toContain('  Read Fill-ins: put back any text it printed where it belongs, and check each fill-in whose purpose changed.');
    expect(next.indexOf('Read Fill-ins')).toBeLessThan(next.indexOf('  Commit.'));
  }), SLOW);

  it('moves the single block of an earlier release into the named fill-ins', () => inWorld({ v020: { 'commands/release.md': oldRelease() } }, (w) => {
    w.release('v0.2.1', (root) => write(root, 'commands/release.md', readFileSync(join(blueprint, 'commands/release.md'), 'utf8')));
    const runFrom = '- Run from: the root of this repository.';
    const trigger = '- Trigger: gh workflow run promote.yml --ref main -f commit=<commit>';
    const candidate = '- Candidate trigger: gh workflow run staging.yml --ref main -f commit=<commit>';
    const trial = '- Rule trial: run /rule-trial before each release.';
    edit(w.project, RELEASE, (t) => t.replace(
      '     read them as Promote trigger and Staging trigger. -->\n',
      `     read them as Promote trigger and Staging trigger. -->\n${runFrom}\n${trigger}\n${candidate}\n${trial}\n`,
    ));
    w.commit();
    expect(read(w.project, RELEASE)).toContain(trial);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, `${RELEASE}.new`))).toBe(false);
    const result = read(w.project, RELEASE);
    expect(result).toBe(fillNamed(fillNamed(fillNamed(
      w.at('v0.2.1', 'commands/release.md'), 'run-from', runFrom), 'promote-trigger', trigger), 'staging-trigger', candidate));
    expect(result).not.toContain('Fill in each line');
    expect(r.stdout).toContain(`  ${RELEASE}: "Run from" moved into run-from`);
    expect(r.stdout).toContain(`  ${RELEASE}: "Trigger" moved into promote-trigger`);
    expect(r.stdout).toContain(`  ${RELEASE}: "Candidate trigger" moved into staging-trigger`);
    expect(r.stdout).toContain(`  ${RELEASE}: readers is new and holds the shipped text — who the notes are for, in their words.`);
    expect(r.stdout).toContain(`  ${RELEASE}: not placed in any fill-in; your text is not in the new version:\n      ${trial}`);
    expect(r.stdout).toContain('  Read Fill-ins:');
  }), SLOW);

  it('stops with a way back when the project generator fails', () => inWorld({}, (w) => {
    const generator = '.tropis/scripts/generate-rules.mjs';
    write(w.project, generator, "console.log('OUR-GENERATOR-FAILED');\nprocess.exit(1);\n");
    w.commit('replace the generator');
    w.release('v0.2.1', (root) => edit(root, 'scripts/generate-rules.mjs', (t) => `${t}\n// changed in v0.2.1\n`));

    const r = w.take('v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('OUR-GENERATOR-FAILED');
    expect(r.stderr).toContain('git restore . && git clean -fd');
    // The project's copy was left in place, so it is the one that ran.
    expect(read(w.project, generator)).toContain('OUR-GENERATOR-FAILED');
    expect(read(w.project, `${generator}.new`)).toBe(w.at('v0.2.1', 'scripts/generate-rules.mjs'));
    // The record is written last, so a failed run leaves the old version recorded.
    expect(recordOfProject(w.project).version).toBe('v0.2.0');
  }), SLOW);

  it('removes its scratch folder on every exit path', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    const known = new Set(takeVersionDirs(w.tmp));
    const leftover = () => takeVersionDirs(w.tmp).filter((d) => !known.has(d));

    expect(w.take('v0.2.1').status).toBe(0);
    expect(leftover()).toEqual([]);
    w.commit('took v0.2.1');

    // Refused after the scratch exists: the held version named by --from is not a tag
    // of this checkout, so its baseline cannot be built.
    rmSync(join(w.project, '.tropis/installed.json'));
    w.commit('delete the record');
    const unbuildable = w.take('v0.2.1', '--from', 'v0.2.0-9-gdeadbee');
    expect(unbuildable.status).toBe(1);
    expect(unbuildable.stderr).toMatch(/^take-version: cannot read v0\.2\.0-9-gdeadbee/);
    expect(leftover()).toEqual([]);
  }), SLOW);

  it('stops a step that does not finish, says which, and removes its scratch folder', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    // A tar that never reads its input or returns. `exec` makes the process that is
    // stopped the sleep itself, so nothing is left holding the pipe open.
    const fake = join(w.parent, 'fake-bin');
    mkdirSync(fake);
    writeFileSync(join(fake, 'tar'), '#!/bin/sh\nexec sleep 600\n');
    chmodSync(join(fake, 'tar'), 0o755);
    const r = w.takeWith({
      env: { PATH: `${fake}:${process.env.PATH}`, TROPIS_STEP_TIMEOUT_MS: '3000' },
      timeout: 30000,
    }, 'v0.2.1');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^take-version: unpacking v0\.2\.1 did not finish within 3 s and was stopped\./m);
    expect(takeVersionDirs(w.tmp)).toEqual([]);
  }), SLOW);

  it('leaves an already-pointed entry pair untouched', () => inWorld({}, (w) => {
    const agents = '# Kept aside.\n';
    write(w.project, 'AGENTS.md', agents);
    write(w.project, 'CLAUDE.md', '@AGENTS.md\n');
    w.commit('already pointed');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(agents));
    expect(readFileSync(join(w.project, 'CLAUDE.md'))).toEqual(Buffer.from('@AGENTS.md\n'));
    expect(r.stdout).not.toContain('Pointed CLAUDE.md at AGENTS.md');
    expect(r.stdout).not.toContain('Moved the entry instructions from CLAUDE.md');
    expect(r.stdout).not.toContain('Wrote CLAUDE.md as the single line');
    expect(r.stdout).not.toContain('CLAUDE.md and AGENTS.md differ');
  }), SLOW);

  it('points CLAUDE.md at an identical AGENTS.md and leaves AGENTS.md unchanged', () => inWorld({}, (w) => {
    const text = '# The entry\nOne copy.\n';
    write(w.project, 'AGENTS.md', text);
    write(w.project, 'CLAUDE.md', text);
    w.commit('identical pair');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(text));
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(r.stdout).toContain('Pointed CLAUDE.md at AGENTS.md, which keeps the entry instructions.');
  }), SLOW);

  it('moves entry instructions from CLAUDE.md when AGENTS.md is absent', () => inWorld({}, (w) => {
    const text = '# Only in Claude\n';
    rmSync(join(w.project, 'AGENTS.md'));
    write(w.project, 'CLAUDE.md', text);
    w.commit('claude only');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(text));
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(r.stdout).toContain(
      'Moved the entry instructions from CLAUDE.md to AGENTS.md, and pointed CLAUDE.md at it.',
    );
  }), SLOW);

  it('writes the CLAUDE.md pointer when only AGENTS.md is present', () => inWorld({}, (w) => {
    const text = '# Only in agents\n';
    rmSync(join(w.project, 'CLAUDE.md'));
    write(w.project, 'AGENTS.md', text);
    w.commit('agents only');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(text));
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(r.stdout).toContain('Wrote CLAUDE.md as the single line @AGENTS.md.');
  }), SLOW);

  it('replaces a CLAUDE.md symlinked to AGENTS.md with a regular file, then points it', () => inWorld({}, (w) => {
    const text = '# The entry\nBehind a link.\n';
    write(w.project, 'AGENTS.md', text);
    rmSync(join(w.project, 'CLAUDE.md'));
    symlinkSync('AGENTS.md', join(w.project, 'CLAUDE.md'));
    w.commit('claude symlink');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(lstatSync(join(w.project, 'CLAUDE.md')).isSymbolicLink()).toBe(false);
    expect(lstatSync(join(w.project, 'AGENTS.md')).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(text));
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    const a = r.stdout.indexOf('Replaced the symlink CLAUDE.md with a regular file holding the text it pointed at.');
    const b = r.stdout.indexOf('Pointed CLAUDE.md at AGENTS.md, which keeps the entry instructions.');
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeGreaterThan(a);
  }), SLOW);

  it('replaces an AGENTS.md symlinked to CLAUDE.md with a regular file, then points CLAUDE.md', () => inWorld({}, (w) => {
    const text = '# The entry\nBehind a link.\n';
    write(w.project, 'CLAUDE.md', text);
    rmSync(join(w.project, 'AGENTS.md'));
    symlinkSync('CLAUDE.md', join(w.project, 'AGENTS.md'));
    w.commit('agents symlink');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(lstatSync(join(w.project, 'CLAUDE.md')).isSymbolicLink()).toBe(false);
    expect(lstatSync(join(w.project, 'AGENTS.md')).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(text));
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    const a = r.stdout.indexOf('Replaced the symlink AGENTS.md with a regular file holding the text it pointed at.');
    const b = r.stdout.indexOf('Pointed CLAUDE.md at AGENTS.md, which keeps the entry instructions.');
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeGreaterThan(a);
  }), SLOW);

  it('removes a dangling CLAUDE.md symlink and writes the AGENTS.md pointer', () => inWorld({}, (w) => {
    const text = '# Only in agents\n';
    write(w.project, 'AGENTS.md', text);
    rmSync(join(w.project, 'CLAUDE.md'));
    symlinkSync('missing.md', join(w.project, 'CLAUDE.md'));
    w.commit('dangling symlink');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(lstatSync(join(w.project, 'CLAUDE.md')).isSymbolicLink()).toBe(false);
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(text));
    expect(existsSync(join(w.project, 'missing.md'))).toBe(false);
    expect(r.stdout).toContain('Removed the dangling symlink CLAUDE.md.');
    expect(r.stdout).toContain('Wrote CLAUDE.md as the single line @AGENTS.md.');
  }), SLOW);

  it('reports a replaced CLAUDE.md symlink to another file even on an early return', () => inWorld({}, (w) => {
    const agents = '# Kept aside.\n';
    write(w.project, 'AGENTS.md', agents);
    write(w.project, 'pointer.md', '@AGENTS.md\n');
    rmSync(join(w.project, 'CLAUDE.md'));
    symlinkSync('pointer.md', join(w.project, 'CLAUDE.md'));
    w.commit('symlink to a pointer file');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(lstatSync(join(w.project, 'CLAUDE.md')).isSymbolicLink()).toBe(false);
    expect(read(w.project, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(agents));
    expect(read(w.project, 'pointer.md')).toBe('@AGENTS.md\n');
    expect(r.stdout).toContain('Replaced the symlink CLAUDE.md with a regular file holding the text it pointed at.');
    expect(r.stdout).not.toContain('Pointed CLAUDE.md at AGENTS.md');
    expect(r.stdout).not.toContain('Moved the entry instructions');
    expect(r.stdout).not.toContain('Wrote CLAUDE.md as the single line');
    expect(r.stdout).not.toContain('CLAUDE.md and AGENTS.md differ');
  }), SLOW);

  it('changes neither file when CLAUDE.md and AGENTS.md differ', () => inWorld({}, (w) => {
    const agents = 'agents only\n';
    const claude = 'claude only\n';
    write(w.project, 'AGENTS.md', agents);
    write(w.project, 'CLAUDE.md', claude);
    w.commit('differing pair');
    w.release('v0.2.1', bumpNext);

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readFileSync(join(w.project, 'AGENTS.md'))).toEqual(Buffer.from(agents));
    expect(readFileSync(join(w.project, 'CLAUDE.md'))).toEqual(Buffer.from(claude));
    expect(r.stdout).toContain('CLAUDE.md and AGENTS.md differ, so neither was changed');
    expect(r.stdout).toContain('+claude only');
    expect(r.stdout).toContain('-agents only');
    expect(r.stdout).toContain('Merge CLAUDE.md into AGENTS.md');
    const next = r.stdout.split('Next:')[1];
    expect(next).toContain('Merge CLAUDE.md into AGENTS.md');
  }), SLOW);

  it('keeps the package name when the update runs in a folder of another name', () => inWorld({}, (w) => {
    w.release('v0.2.1', addExtraScript);
    const { r, worktree } = takeInWorktree(w, 'v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(packageOf(worktree).name).toBe('example-project-framework');
    expect(packageOf(worktree).scripts.extra).toBe('echo extra');
    expect(existsSync(join(worktree, '.tropis/package.json.new'))).toBe(false);
    expect(recordProblems(worktree)).toEqual([]);
  }), SLOW);

  it('keeps the package name with --from when there is no record', () => inWorld({}, (w) => {
    w.release('v0.2.1', addExtraScript);
    rmSync(join(w.project, '.tropis/installed.json'));
    w.commit('delete the record');
    const { r, worktree } = takeInWorktree(w, 'v0.2.1', '--from', 'v0.2.0');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(packageOf(worktree).name).toBe('example-project-framework');
    expect(packageOf(worktree).scripts.extra).toBe('echo extra');
    expect(existsSync(join(worktree, '.tropis/package.json.new'))).toBe(false);
    expect(recordProblems(worktree)).toEqual([]);
  }), SLOW);

  // Set up with a name, so the file exists when setup records what it installed: a file
  // the record listed would be deleted by the update as no longer shipped.
  it('leaves .tropis/project.json as setup wrote it', () => inWorld({ name: 'Example Project' }, (w) => {
    const text = read(w.project, '.tropis/project.json');
    expect(text).toBe(`${JSON.stringify({ name: 'Example Project', evidence: SET_UP }, null, 2)}\n`);
    w.release('v0.2.1', addExtraScript);
    const { r, worktree } = takeInWorktree(w, 'v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(worktree, '.tropis/project.json')).toBe(text);
    expect(existsSync(join(worktree, '.tropis/project.json.new'))).toBe(false);
    expect(Object.keys(JSON.parse(read(worktree, '.tropis/installed.json')).files)).not.toContain('.tropis/project.json');
    expect(recordProblems(worktree)).toEqual([]);
  }), SLOW);

  it('names the package after the folder when the package names nothing', () => inWorld({}, (w) => {
    w.release('v0.2.1', addExtraScript);
    const { name, ...nameless } = packageOf(w.project);
    expect(name).toBe('example-project-framework');
    write(w.project, '.tropis/package.json', `${JSON.stringify(nameless, null, 2)}\n`);
    w.commit('drop the package name');
    const committed = read(w.project, '.tropis/package.json');
    const { r, worktree } = takeInWorktree(w, 'v0.2.1');
    expect(r.status).toBe(0);
    expect(read(worktree, '.tropis/package.json')).toBe(committed);
    expect(JSON.parse(read(worktree, '.tropis/package.json.new')).name).toBe('example-project-update-framework');
  }), SLOW);

  /** Change the release's lockfile by one key, asserting the edit changed it. */
  const changeLockfile = (root) => edit(root, 'templates/package-lock.json', (t) => {
    const changed = `${JSON.stringify({ ...JSON.parse(t), probe: 1 }, null, 2)}\n`;
    expect(changed).not.toBe(t);
    return changed;
  });
  const lockOf = (root) => read(root, '.tropis/package-lock.json');

  it("replaces the project's lockfile when it kept the shipped package file", () => inWorld({}, (w) => {
    w.release('v0.2.1', changeLockfile);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const expected = w.at('v0.2.1', 'templates/package-lock.json').replace(/PROJECT_SLUG/g, 'example-project');
    expect(lockOf(w.project)).toBe(expected);
    expect(r.stdout).toMatch(/Replaced:\n(?: {2}.*\n)* {2}\.tropis\/package-lock\.json\n/);
    const next = r.stdout.split('Next:')[1];
    expect(next).toContain('npm --prefix .tropis ci');
    expect(next).not.toContain('npm --prefix .tropis install');
  }), SLOW);

  it("leaves the lockfile alone when the project changed its package file", () => inWorld({}, (w) => {
    edit(w.project, '.tropis/package.json', (t) => {
      const pkg = JSON.parse(t);
      pkg.scripts.mine = 'echo mine';
      return `${JSON.stringify(pkg, null, 2)}\n`;
    });
    w.commit('our own script');
    const before = lockOf(w.project);
    w.release('v0.2.1', changeLockfile);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(lockOf(w.project)).toBe(before);
    expect(r.stdout.split('Next:')[1] ?? '').not.toContain('npm --prefix .tropis ci');
  }), SLOW);

  it('adds the lockfile to a project that has none', () => inWorld({}, (w) => {
    rmSync(join(w.project, '.tropis/package-lock.json'));
    w.commit('no lockfile');
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(lockOf(w.project)).toBe(w.at('v0.2.1', 'templates/package-lock.json').replace(/PROJECT_SLUG/g, 'example-project'));
    expect(r.stdout).toMatch(/Added:\n(?: {2}.*\n)* {2}\.tropis\/package-lock\.json\n/);
  }), SLOW);
});

/**
 * The commit hook as a release before this one shipped it: today's hook with the
 * project-owned block those releases held, naming the paths that may go straight to main.
 * Held as a fixture, since the self-check's export has no git history to read it from.
 */
const SHIPPED_HOOK_LIST = "^(feature-catalog\\.yaml$|RELEASES\\.md$|README\\.md$|docs/)";
const HOOK = '.tropis/hooks/framework-commit-check.sh';
const PROSE = 'pipeline/prose.txt';
const oldHook = (value = SHIPPED_HOOK_LIST) => {
  const now = readFileSync(join(blueprint, 'scripts/framework-commit-check.sh'), 'utf8');
  const block = [
    '# project-owned: begin — the paths that may go straight to main (workflow.md, Branching).',
    `may_go_to_main='${value}'`,
    '# project-owned: end',
    '',
  ].join('\n');
  expect(now).toContain('set -u\n\n');
  return now
    .replace('# Shared machinery: no part of this file is project-owned.\n',
      '# One part of this file is project-owned: the block naming the paths that may go straight to main.\n# Shared machinery: everything outside that block.\n')
    .replace('set -u\n\n', `set -u\n\n${block}\n`);
};
/** The report's `Paths that may go straight to main:` section, or null when it has none. */
const toMainSection = (stdout) => /^Paths that may go straight to main:\n((?: {2}.*\n)*)/m.exec(stdout)?.[1] ?? null;
const OPENING = 'The commit hook\'s own list is gone: the hook now reads pipeline/prose.txt and the pipeline\'s framework paths, and counts only on a main branch that is not gated.';
/** A world whose v0.2.0 shipped the old hook, and whose v0.2.1 ships today's. */
const hookWorld = (value) => ({ v020: { 'scripts/framework-commit-check.sh': oldHook(value) } });
const releaseTodaysHook = (w) => w.release('v0.2.1', (root) => write(root, 'scripts/framework-commit-check.sh',
  readFileSync(join(blueprint, 'scripts/framework-commit-check.sh'), 'utf8')));

describe('the commit hook\'s own list', () => {
  // covers unit: project-settings-are-listed-and-held-once#3
  it('translates each alternative that names a file or a directory, and keeps the rest as written', () => {
    expect(translateHookList(SHIPPED_HOOK_LIST)).toEqual({
      patterns: ['feature-catalog.yaml', 'RELEASES.md', 'README.md', 'docs/'],
      kept: [],
    });
    expect(translateHookList('^(notes/|CHANGELOG\\.md$|src/.*\\.gen\\.js$|guides|a\\.b$)')).toEqual({
      patterns: ['notes/', 'CHANGELOG.md', 'a.b'],
      kept: ['src/.*\\.gen\\.js$', 'guides'],
    });
    expect(translateHookList('docs/|README\\.md$')).toEqual({ patterns: [], kept: ['docs/|README\\.md$'] });
  });

  // covers unit: project-settings-are-listed-and-held-once#3
  it('carries what the list does not let through and names prose the hook did not', () => {
    const patterns = ['feature-catalog.yaml', 'RELEASES.md', 'README.md', 'docs/'];
    expect(compareHookList(patterns, null)).toEqual({
      carry: ['RELEASES.md', 'README.md', 'docs/'],
      newlyLetThrough: [],
    });
    expect(compareHookList(patterns, '# c\nREADME.md\ndocs/\ndocs/sub/\n!docs/x.md\nguides/\nto-main: CHANGELOG.md\n')).toEqual({
      carry: ['RELEASES.md'],
      newlyLetThrough: ['guides/'],
    });
  });

  // covers integration: project-settings-are-listed-and-held-once#3
  it('carries the shipped list into a new pipeline/prose.txt and replaces the hook with no .new', () => inWorld(hookWorld(), (w) => {
    releaseTodaysHook(w);
    expect(read(w.project, HOOK)).toContain('may_go_to_main=');
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(read(w.project, HOOK)).toBe(w.at('v0.2.1', 'scripts/framework-commit-check.sh'));
    expect(existsSync(join(w.project, `${HOOK}.new`))).toBe(false);
    const prose = read(w.project, PROSE);
    expect(prose.split('\n').filter((l) => l.startsWith('to-main:'))).toEqual([
      'to-main: RELEASES.md', 'to-main: README.md', 'to-main: docs/',
    ]);
    expect(prose).not.toContain('feature-catalog.yaml');
    expect(prose).toContain('# Carried from the commit hook\'s own list by the update to v0.2.1.');
    expect(prose.startsWith('# The files this project counts as prose, one pattern per line.\n# The operator guide, .tropis/README.md, says how each kind of line is read.\n')).toBe(true);
    expect(toMainSection(r.stdout)).toBe([
      OPENING,
      'carried into pipeline/prose.txt as to-main: RELEASES.md',
      'carried into pipeline/prose.txt as to-main: README.md',
      'carried into pipeline/prose.txt as to-main: docs/',
      '',
    ].map((l) => (l === '' ? '' : `  ${l}`)).join('\n'));
    expect(r.stdout.indexOf('Paths that may go straight to main:')).toBeGreaterThan(-1);
    expect(r.stdout).not.toContain('project-owned blocks differ in number');
  }), SLOW);

  // covers integration: project-settings-are-listed-and-held-once#3
  it('appends only what the project list lacks, leaving its lines as they were', () => inWorld(hookWorld(), (w) => {
    write(w.project, PROSE, 'README.md\ndocs/\n');
    w.commit('a prose list');
    releaseTodaysHook(w);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    const prose = read(w.project, PROSE);
    expect(prose.startsWith('README.md\ndocs/\n')).toBe(true);
    expect(prose.split('\n').filter((l) => l.startsWith('to-main:'))).toEqual(['to-main: RELEASES.md']);
    expect(toMainSection(r.stdout)).toBe(`  ${OPENING}\n  carried into pipeline/prose.txt as to-main: RELEASES.md\n`);
  }), SLOW);

  // covers integration: project-settings-are-listed-and-held-once#3
  it('carries what the project added to its block', () => inWorld(
    hookWorld("^(feature-catalog\\.yaml$|RELEASES\\.md$|README\\.md$|docs/|notes/|CHANGELOG\\.md$)"),
    (w) => {
      releaseTodaysHook(w);
      const r = w.take('v0.2.1');
      expect(r.status).toBe(0);
      const carried = read(w.project, PROSE).split('\n').filter((l) => l.startsWith('to-main:'));
      expect(carried).toContain('to-main: notes/');
      expect(carried).toContain('to-main: CHANGELOG.md');
      expect(r.stdout).toContain('  carried into pipeline/prose.txt as to-main: notes/\n');
      expect(r.stdout).toContain('  carried into pipeline/prose.txt as to-main: CHANGELOG.md\n');
    },
  ), SLOW);

  // covers integration: project-settings-are-listed-and-held-once#3
  it('names an alternative it cannot read, under the section and Needs a decision, and carries nothing for it', () => inWorld(
    hookWorld("^(feature-catalog\\.yaml$|RELEASES\\.md$|README\\.md$|docs/|src/.*\\.gen\\.js$)"),
    (w) => {
      releaseTodaysHook(w);
      const r = w.take('v0.2.1');
      expect(r.status).toBe(0);
      expect(read(w.project, PROSE)).not.toContain('gen');
      const section = toMainSection(r.stdout);
      expect(section).toContain('  could not be read as a pattern, and is not carried: src/.*\\.gen\\.js$\n  write it in pipeline/prose.txt as a pattern\n');
      const decision = r.stdout.slice(r.stdout.indexOf('Needs a decision:\n'));
      expect(decision.split('\n\n')[0]).toContain('  pipeline/prose.txt');
    },
  ), SLOW);

  // covers integration: project-settings-are-listed-and-held-once#3
  it('names prose the list holds that the hook did not let through', () => inWorld(hookWorld(), (w) => {
    write(w.project, PROSE, 'README.md\ndocs/\nguides/\nto-main: RELEASES.md\n');
    w.commit('a prose list');
    releaseTodaysHook(w);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, PROSE)).toBe('README.md\ndocs/\nguides/\nto-main: RELEASES.md\n');
    expect(toMainSection(r.stdout)).toBe(`  ${OPENING}\n  pipeline/prose.txt counts as prose, and the hook's list did not let through: guides/\n`);
  }), SLOW);

  // covers integration: project-settings-are-listed-and-held-once#3
  it('says the hook let through nothing more when the list already holds it all', () => inWorld(hookWorld(), (w) => {
    write(w.project, PROSE, 'docs/\nto-main: RELEASES.md\nto-main: README.md\n');
    w.commit('a prose list');
    releaseTodaysHook(w);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(toMainSection(r.stdout)).toBe(`  ${OPENING}\n  It let through nothing that pipeline/prose.txt and the framework paths do not.\n`);
  }), SLOW);

  // covers integration: project-settings-are-listed-and-held-once#3
  it('changes nothing and says nothing on a second take', () => inWorld(hookWorld(), (w) => {
    releaseTodaysHook(w);
    expect(w.take('v0.2.1').status).toBe(0);
    w.commit('taken');
    const prose = read(w.project, PROSE);
    w.release('v0.2.2', bumpNext);
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(toMainSection(again.stdout)).toBe(null);
    expect(read(w.project, PROSE)).toBe(prose);
  }), SLOW);
});

describe('taking the release that brings user documentation', () => {
  // covers integration: product-docs-are-published-per-release#1, product-docs-are-published-per-release#7
  it('adds the skeleton and files the migration items, once', () => inWorld({}, (w) => {
    predateUserDocs(w);
    write(w.project, 'docs/user-guide.md', '# Using the example tool\n');
    write(w.project, 'mkdocs.yml', 'site_name: Example\n');
    w.commit('predates user documentation');
    w.release('v0.3.0', bumpNext);

    const r = w.take('v0.3.0', '--accept-breaking');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    for (const { path } of SKELETON) {
      expect({ path, present: existsSync(join(w.project, 'docs/user', path)) }).toEqual({ path, present: true });
    }
    expect(existsSync(join(w.project, 'docs/user/guides/index.md'))).toBe(true);
    const catalog = YAML.parse(read(w.project, 'feature-catalog.yaml'));
    const move = catalog.find((i) => i.id === 'user-docs-move-into-docs-user');
    const retire = catalog.find((i) => i.id === 'user-docs-retire-mkdocs-yml');
    expect(move.status).toBe('idea');
    expect(move.value).toContain('docs/user-guide.md');
    expect(retire.status).toBe('idea');
    expect(retire.value).toContain('mkdocs.yml');
    const section = userDocsSection(r.stdout);
    expect(section).toContain('user-docs-move-into-docs-user');
    expect(section).toContain('user-docs-retire-mkdocs-yml');

    w.commit('taken');
    const before = read(w.project, 'feature-catalog.yaml');
    w.release('v0.4.0', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.4.0', '--accept-breaking');
    expect(again.stderr).toBe('');
    expect(again.status).toBe(0);
    expect(read(w.project, 'feature-catalog.yaml')).toBe(before);
    expect(userDocsSection(again.stdout)).toBeNull();
  }), SLOW * 2);

  // covers integration: product-docs-are-published-per-release#8
  it('leaves out the sections and the migration turned off, and names them', () => inWorld({}, (w) => {
    predateUserDocs(w);
    write(w.project, 'docs/user-guide.md', '# Using the example tool\n');
    setUserDocsOff(w, ['migration', 'troubleshooting']);
    w.commit('predates user documentation');
    const catalogBefore = read(w.project, 'feature-catalog.yaml');
    w.release('v0.3.0', bumpNext);

    const r = w.take('v0.3.0', '--accept-breaking');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, 'docs/user/index.md'))).toBe(true);
    expect(existsSync(join(w.project, 'docs/user/troubleshooting.md'))).toBe(false);
    expect(read(w.project, 'feature-catalog.yaml')).toBe(catalogBefore);
    const section = userDocsSection(r.stdout);
    expect(section).toMatch(/off .*migration, troubleshooting/);
    expect(section).toMatch(/filed no backlog items: "migration"/);
  }), SLOW);

  // covers integration: product-docs-are-published-per-release#8
  it('with all off, writes no docs/user/ and files nothing, and says so', () => inWorld({}, (w) => {
    predateUserDocs(w);
    write(w.project, 'docs/user-guide.md', '# Using the example tool\n');
    setUserDocsOff(w, ['all']);
    w.commit('predates user documentation');
    const catalogBefore = read(w.project, 'feature-catalog.yaml');
    w.release('v0.3.0', bumpNext);

    const r = w.take('v0.3.0', '--accept-breaking');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, 'docs/user'))).toBe(false);
    expect(read(w.project, 'feature-catalog.yaml')).toBe(catalogBefore);
    expect(userDocsSection(r.stdout)).toMatch(/the user documentation is off \("all" in userDocs\.off/);
  }), SLOW);

  // covers integration: product-docs-are-published-per-release#1
  it("keeps a project's own docs/user/ and adds no skeleton page to it", () => inWorld({}, (w) => {
    predateUserDocs(w);
    write(w.project, 'docs/user/index.md', '# Our own overview\n');
    w.commit('predates user documentation, with its own docs/user/');
    w.release('v0.3.0', bumpNext);

    const r = w.take('v0.3.0', '--accept-breaking');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readdirSync(join(w.project, 'docs/user'))).toEqual(['index.md']);
    expect(read(w.project, 'docs/user/index.md')).toBe('# Our own overview\n');
    expect(userDocsSection(r.stdout)).toContain('docs/user/ already exists');
  }), SLOW);

  // covers integration: user-docs-are-found-by-search#6
  it('files one item to review pages the project already has for search, once, and none where migration is off', () => inWorld({}, (w) => {
    predateSearch(w);
    write(w.project, 'docs/user/index.md', '# Our own overview\n');
    w.commit('predates the guidance on search');
    w.release('v0.3.0', bumpNext);

    const r = w.take('v0.3.0', '--accept-breaking');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const items = () => YAML.parse(read(w.project, 'feature-catalog.yaml')).filter((i) => i.id === 'user-docs-are-reviewed-for-search');
    expect(items()).toHaveLength(1);
    expect(items()[0]).toMatchObject({ status: 'idea', type: 'chore' });
    expect(items()[0].value).toContain('user-docs.mjs check');
    expect(userDocsSection(r.stdout)).toBe('  filed in feature-catalog.yaml: user-docs-are-reviewed-for-search\n');

    // Taken again by a project that lost the script: the item is already there.
    w.commit('taken');
    predateSearch(w);
    w.commit('lost the script');
    w.release('v0.4.0', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.4.0', '--accept-breaking');
    expect(again.status).toBe(0);
    expect(items()).toHaveLength(1);
    expect(userDocsSection(again.stdout)).toContain('already holds user-docs-are-reviewed-for-search');
  }), SLOW * 2);

  // covers integration: user-docs-are-found-by-search#6
  it('files no item to review for search where migration or all is off, or where there were no pages', () => {
    for (const [off, pages, said] of [[['migration'], true, /"migration" is in/], [['all'], true, null], [[], false, null]]) {
      inWorld({}, (w) => {
        predateSearch(w);
        if (off.length) setUserDocsOff(w, off);
        if (!pages) rmSync(join(w.project, 'docs/user'), { recursive: true, force: true });
        w.commit('predates the guidance on search');
        const before = read(w.project, 'feature-catalog.yaml');
        w.release('v0.3.0', bumpNext);
        const r = w.take('v0.3.0', '--accept-breaking');
        expect(r.status).toBe(0);
        expect(read(w.project, 'feature-catalog.yaml')).toBe(before);
        const section = userDocsSection(r.stdout);
        if (said === null) expect(section).toBeNull();
        else expect(section).toMatch(said);
      });
    }
  }, SLOW * 3);

  // covers integration: product-docs-are-published-per-release#8
  it('refuses a malformed userDocs before any write', () => inWorld({}, (w) => {
    predateUserDocs(w);
    setUserDocsOff(w, ['nonsense']);
    w.commit('a malformed setting');
    w.release('v0.3.0', bumpNext);
    const before = snapshot(w.project);

    const r = w.take('v0.3.0', '--accept-breaking');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('"userDocs.off" in .tropis/project.json names "nonsense", which is none of:');
    expect(r.stdout).toBe('');
    expect(git(w.project, 'status', '--porcelain')).toBe('');
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);
});

describe('the day a project took the test replay', () => {
  // covers unit: replay-owed-from-the-projects-own-take#1
  it('records the day when the take brings the replay', () => inWorld({}, (w) => {
    predateReplay(w);
    w.release('v0.2.1', bumpNext);
    const before = todayIn('UTC');
    const r = w.take('v0.2.1');
    const after = todayIn('UTC');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const record = recordOfProject(w.project);
    expect([before, after]).toContain(record.replayFrom);
    expect(Object.keys(record)).toEqual(['version', 'source', 'replayFrom', 'files']);
    expect(r.stdout).toContain(
      `Replay lines are owed for plans dated from ${record.replayFrom}, the day this project took the test replay.\n\nNext:`,
    );
  }), SLOW);

  // covers unit: replay-owed-from-the-projects-own-take#1
  it('keeps the day on a later take', () => inWorld({}, (w) => {
    predateReplay(w);
    w.release('v0.2.1', bumpNext);
    expect(w.take('v0.2.1').status).toBe(0);
    w.commit('taken');
    const record = recordOfProject(w.project);
    record.replayFrom = '2020-01-02';
    write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
    w.commit('an earlier day, set by hand');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const r = w.take('v0.2.2');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(recordOfProject(w.project).replayFrom).toBe('2020-01-02');
    expect(r.stdout).not.toContain('Replay lines are owed');
  }), SLOW);

  // covers unit: replay-owed-from-the-projects-own-take#1
  it('records nothing for a project that already had the replay', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(recordOfProject(w.project)).not.toHaveProperty('replayFrom');
    expect(r.stdout).not.toContain('Replay lines are owed');
  }), SLOW);

  // covers unit: replay-owed-from-the-projects-own-take#3
  it('owes no replay after the take for a plan merged before it', () => inWorld({}, (w) => {
    predateReplay(w);
    write(w.project, 'docs/superpowers/plans/2026-12-15-earlier.md', [
      '# An earlier plan', '',
      '## File Structure', '',
      '| File | Change |', '|---|---|',
      '| `src/thing.test.js` | **changes** — stops holding: x; allowed by: criterion 1 |', '',
      '## Handover report', '', 'Every task done.', '',
      '## Review record', '',
      '### Learnings routed', '', 'Nothing generalises.', '',
      '### Tests changed', '', '- `src/thing.test.js` **changes**: x; criterion 1.', '',
    ].join('\n'));
    w.commit('an earlier plan, reviewed without the replay');
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const found = reviewRecordFindings(w.project, { pullRequest: true });
    expect({ missing: found.missing, unrouted: found.unrouted, tests: found.tests })
      .toEqual({ missing: [], unrouted: [], tests: [] });
  }), SLOW);
});

/** The report's `Test evidence:` section, or null when it has none. */
const evidenceSection = (stdout) => /^Test evidence:\n((?: {2}.*\n)*)/m.exec(stdout)?.[1] ?? null;

describe('taking the release that brings the search of test evidence', () => {
  const predate = (w, settings) => {
    const script = '.tropis/scripts/evidence-check.mjs';
    rmSync(join(w.project, script));
    const record = recordOfProject(w.project);
    delete record.files[script];
    write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
    if (settings === null) rmSync(join(w.project, '.tropis/project.json'));
    else write(w.project, '.tropis/project.json', `${JSON.stringify(settings)}\n`);
    w.commit('before the search');
  };
  const settingsNow = (w) => JSON.parse(read(w.project, '.tropis/project.json'));

  // covers integration: evidence-is-searched-before-it-is-uploaded#7, pictures-of-a-test-are-checked-as-they-are-taken#11
  it('writes the first names that are no password, keeping every other setting, and says so once', () => inWorld({}, (w) => {
    predate(w, { name: 'Example Project', evidence: { recordings: true } });
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(settingsNow(w)).toEqual({ name: 'Example Project', evidence: { recordings: true, ...FIRST_NAMES } });
    expect(evidenceSection(r.stdout)).toContain('*_EMAIL, *_USER, *_HOST');
    write(w.project, '.tropis/project.json', '{}\n');
    w.commit('take the update, and remove the list');
    w.release('v0.2.2', bumpNext);
    const later = w.take('v0.2.2');
    expect(later.status).toBe(0);
    expect(settingsNow(w)).toEqual({});
    expect(evidenceSection(later.stdout)).toBe(null);
  }), SLOW);

  // covers integration: evidence-is-searched-before-it-is-uploaded#7
  it('writes the file where there is none, and leaves a list the project already has', () => {
    inWorld({}, (w) => {
      predate(w, null);
      w.release('v0.2.1', bumpNext);
      expect(w.take('v0.2.1').status).toBe(0);
      expect(settingsNow(w)).toEqual({ evidence: FIRST_NAMES });
    });
    inWorld({}, (w) => {
      predate(w, { evidence: { notPasswords: [] } });
      w.release('v0.2.1', bumpNext);
      const r = w.take('v0.2.1');
      expect(settingsNow(w)).toEqual({ evidence: { notPasswords: [] } });
      expect(evidenceSection(r.stdout)).toBe(null);
    });
  }, SLOW);
});

/** Makes the committed project predate the criteria check: no criteria-covered.mjs, no record of it. */
function predateCriteriaCheck(w, page) {
  rmSync(join(w.project, '.tropis/scripts/criteria-covered.mjs'));
  const record = recordOfProject(w.project);
  delete record.files['.tropis/scripts/criteria-covered.mjs'];
  write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
  if (page !== undefined) write(w.project, 'docs/playbooks/test-strategy.md', page);
  w.commit('before the criteria check');
}

/** The report's `Test strategy:` section, or null when it has none. */
const strategySection = (stdout) => /^Test strategy:\n((?: {2}.*\n)*)/m.exec(stdout)?.[1] ?? null;

const STRATEGY = [
  '# Test strategy', '',
  '## Principles', '',
  '- **Nothing is retried.** Our own words,',
  '  on two lines.', '', '',
  '## Test levels', '',
  'A table.', '',
].join('\n');

/** The principle as the release's template words it, every line. */
const shipBullet = () => {
  const lines = readFileSync(join(blueprint, 'templates/test-strategy.md'), 'utf8').split('\n');
  const at = lines.findIndex((l) => l.startsWith('- **An item ships only with every acceptance criterion covered or explained.**'));
  expect(at).toBeGreaterThan(0);
  let end = at + 1;
  while (lines[end].startsWith('  ')) end += 1;
  return lines.slice(at, end);
};

describe('taking the release that brings the criteria check', () => {
  // covers integration: item-ships-only-with-every-criterion-covered#4
  it('adds the principle to the end of the project\'s Principles once, and says so', () => inWorld({}, (w) => {
    predateCriteriaCheck(w, STRATEGY);
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const page = read(w.project, 'docs/playbooks/test-strategy.md');
    expect(page).toBe(STRATEGY.replace('  on two lines.\n', `  on two lines.\n${shipBullet().join('\n')}\n`));
    expect(strategySection(r.stdout)).toBe(
      '  added "An item ships only with every acceptance criterion covered or explained." to docs/playbooks/test-strategy.md, under Principles\n',
    );

    w.commit('taken');
    write(w.project, 'docs/playbooks/test-strategy.md', STRATEGY);
    w.commit('the developer took the line out');
    w.release('v0.2.2', (root) => edit(root, 'commands/next.md', (t) => `${t}\nAnother line.\n`));
    const again = w.take('v0.2.2');
    expect(again.status).toBe(0);
    expect(read(w.project, 'docs/playbooks/test-strategy.md')).toBe(STRATEGY);
    expect(strategySection(again.stdout)).toBeNull();
  }), SLOW * 2);

  // covers integration: item-ships-only-with-every-criterion-covered#4
  it('leaves a page that says it already as it is', () => inWorld({}, (w) => {
    const said = STRATEGY.replace('## Test levels', '- An item ships only with every acceptance criterion covered, in our words.\n\n## Test levels');
    predateCriteriaCheck(w, said);
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, 'docs/playbooks/test-strategy.md')).toBe(said);
    expect(strategySection(r.stdout)).toBeNull();
  }), SLOW);

  // covers integration: item-ships-only-with-every-criterion-covered#4
  it('names a page with no Principles section under Needs a decision', () => inWorld({}, (w) => {
    const bare = '# Test strategy\n\n## Test levels\n\nA table.\n';
    predateCriteriaCheck(w, bare);
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(read(w.project, 'docs/playbooks/test-strategy.md')).toBe(bare);
    expect(strategySection(r.stdout)).toBeNull();
    expect(r.stdout).toContain('  docs/playbooks/test-strategy.md has no Principles section: add the line '
      + '"An item ships only with every acceptance criterion covered or explained." where your principles are, '
      + 'as .tropis/templates/test-strategy.md words it\n');
  }), SLOW);

  // covers integration: item-ships-only-with-every-criterion-covered#4
  it('writes no page for a project without one', () => inWorld({}, (w) => {
    predateCriteriaCheck(w);
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(existsSync(join(w.project, 'docs/playbooks/test-strategy.md'))).toBe(false);
    expect(strategySection(r.stdout)).toBeNull();
  }), SLOW);
});

describe('the lines that still name what a take removed', () => {
  /** The report's Needs a decision lines that name something gone. */
  const leftovers = (stdout) => stdout.split('\n').filter((l) => / — names .*, now gone: /.test(l));

  // covers integration: update-lists-references-to-what-it-deleted#1
  // covers integration: update-lists-references-to-what-it-deleted#2
  it('lists each line, with its file and number, and changes none', () => inWorld({
    v020: {
      'commands/old-command.md': '---\ndescription: Old.\n---\n\nAn old command.\n',
      'framework/old-guide.md': '# An old guide\n',
    },
  }, (w) => {
    const stamp = stamped('---\nalwaysApply: true\n---\n\nA rule.\n');
    write(w.project, '.cursor/rules/planning.mdc', stamp);
    write(w.project, 'docs/backlog-board/BOARD.md', '# Board\n');
    write(w.project, 'AGENTS.md', '# Entry\n\nCursor reads `.cursor/rules/`.\nRun `npm --prefix .tropis run next`.\n');
    write(w.project, '.tropis/README.md', '# Guide\n\nThe commands are `/next`, `/old-command`.\n');
    write(w.project, 'README.md', '# Project\n\nSee [the board](docs/backlog-board/BOARD.md).\n');
    write(w.project, 'docs/how.md', '# How\n\nRun `node .tropis/scripts/sprint.mjs report --wide`.\nRead .claude/framework/old-guide.md.\n');
    w.commit('documents that name what the next release removes');
    // The held release's script takes an option the next one does not.
    const held = read(w.project, '.tropis/scripts/sprint.mjs');
    write(w.project, '.tropis/scripts/sprint.mjs', `${held}\nexport const WIDE = '--wide';\n`);
    const record = recordOfProject(w.project);
    record.files['.tropis/scripts/sprint.mjs'] = fingerprint(read(w.project, '.tropis/scripts/sprint.mjs'));
    write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
    w.commit('as the held release shipped it');
    w.release('v0.2.1', (root) => {
      rmSync(join(root, 'commands/old-command.md'));
      rmSync(join(root, 'framework/old-guide.md'));
      edit(root, 'scripts/sprint.mjs', (t) => `${t}\n// Changed.\n`);
    });
    const documents = ['AGENTS.md', '.tropis/README.md', 'README.md', 'docs/how.md'];
    const before = documents.map((rel) => read(w.project, rel));

    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(leftovers(r.stdout)).toEqual([
      '  AGENTS.md:3 — names .cursor/rules/, now gone: Cursor reads `.cursor/rules/`.',
      '  README.md:3 — names docs/backlog-board/BOARD.md, now gone: See [the board](docs/backlog-board/BOARD.md).',
      '  .tropis/README.md:3 — names /old-command, now gone: The commands are `/next`, `/old-command`.',
      '  docs/how.md:3 — names sprint.mjs --wide, now gone: Run `node .tropis/scripts/sprint.mjs report --wide`.',
      '  docs/how.md:4 — names .claude/framework/old-guide.md, now gone: Read .claude/framework/old-guide.md.',
    ]);
    const decisions = r.stdout.slice(r.stdout.indexOf('Needs a decision:\n')).split('\n\n')[0];
    expect(leftovers(decisions)).toHaveLength(5);
    expect(r.stdout).toContain('  Correct each line that names what is gone: the checks catch few of them.\n  Commit.\n');
    expect(documents.map((rel) => read(w.project, rel))).toEqual(before);
  }), SLOW);

  // covers integration: update-lists-references-to-what-it-deleted#3
  it('says nothing when the take removes nothing', () => inWorld({}, (w) => {
    write(w.project, 'docs/how.md', 'Run /old-command, and read .claude/framework/old-guide.md.\n');
    w.commit();
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(leftovers(r.stdout)).toEqual([]);
    expect(r.stdout).not.toContain('names what is gone');
  }), SLOW);
});

describe('the operator guide a project has', () => {
  const COMMAND = '  node .tropis/scripts/operator-guide.mjs --releases ';

  // covers integration: operator-guide-follows-its-template#1
  // covers integration: operator-guide-follows-its-template#2
  it('is offered what it lacks by the take that first brings the command, and is not changed', () => inWorld({}, (w) => {
    // As a project on a release before the command: neither it nor the template is installed.
    const record = recordOfProject(w.project);
    for (const rel of ['.tropis/scripts/operator-guide.mjs', '.tropis/templates/operator-guide.md']) {
      rmSync(join(w.project, rel));
      delete record.files[rel];
    }
    write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
    const guide = '# Harbour — working with the framework\n\n## The pipeline\n\nOurs.\n';
    write(w.project, '.tropis/README.md', guide);
    w.commit('an old guide');
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const next = r.stdout.slice(r.stdout.indexOf('Next:'));
    expect(next).toContain(`${COMMAND}${JSON.stringify(realpathSync(w.tropis))}\n    .tropis/README.md differs from the current operator guide in: opening; Setting up a working copy; `);
    expect(next.indexOf(COMMAND)).toBeLessThan(next.indexOf('  Commit.'));
    expect(read(w.project, '.tropis/README.md')).toBe(guide);
  }), SLOW);

  // covers integration: operator-guide-follows-its-template#5
  it('is not mentioned when it holds everything', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('operator-guide.mjs --releases');
  }), SLOW);

  it('is not mentioned when the project removed it', () => inWorld({}, (w) => {
    for (const rel of ['.tropis/README.md', '.tropis/templates/operator-guide.md']) rmSync(join(w.project, rel));
    w.commit('no guide here');
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('operator-guide.mjs --releases');
  }), SLOW);

  it('is reported when its settings cannot be read, and the take still finishes', () => inWorld({}, (w) => {
    write(w.project, '.tropis/project.json', '{ "operatorGuide": { "The pipeline": "no" } }\n');
    w.commit('a setting that is not one');
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('.tropis/README.md could not be compared with the current operator guide: "operatorGuide" in .tropis/project.json');
  }), SLOW);
});

describe('the list of secrets', () => {
  const PIPELINE = '.github/workflows/tropis-pipeline.yml';
  const EVERY = 'TROPIS_SECRETS: ${{ toJSON(secrets) }}';
  const CALLER = 'jobs:\n  pipeline:\n    uses: ./.github/workflows/tropis-pipeline.yml\n    secrets: inherit\n';

  // covers integration: a-stage-gets-only-the-secrets-it-names#4
  it('is asked for under Next, before the commit, by a project that calls the workflows and has none', () => inWorld({}, (w) => {
    write(w.project, '.github/workflows/pipeline.yml', CALLER);
    w.commit('a caller');
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect([r.stderr, r.status]).toEqual(['', 0]);
    const next = r.stdout.slice(r.stdout.indexOf('Next:'));
    const at = next.indexOf('  node .tropis/scripts/stage-secrets.mjs propose --secrets <NAME,NAME>');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(next.indexOf('  Commit.'));
    expect(read(w.project, PIPELINE)).toContain(EVERY);
  }), SLOW);

  it('is not asked for where nothing calls the workflows', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    expect(w.take('v0.2.1').stdout).not.toContain('stage-secrets.mjs');
  }), SLOW);

  // covers integration: a-stage-gets-only-the-secrets-it-names#2
  it('fills the new version of a workflow, which is no change of the project\'s to merge', () => inWorld({}, (w) => {
    write(w.project, '.github/workflows/pipeline.yml', CALLER);
    write(w.project, 'pipeline/secrets.txt', 'unit: ONE_KEY\n');
    const filled = spawnSync('node', [join(w.project, '.tropis/scripts/stage-secrets.mjs'), 'write'], { cwd: w.project, encoding: 'utf8' });
    expect([filled.stderr, filled.status]).toEqual(['', 0]);
    w.commit('a list');
    w.release('v0.2.1', (root) => edit(root, 'templates/github/tropis-pipeline.yml', (t) => `${t}\n# release\n`));
    const r = w.take('v0.2.1');
    expect([r.stderr, r.status]).toEqual(['', 0]);
    const text = read(w.project, PIPELINE);
    expect(text).toMatch(/# release\n$/);
    expect(text).toContain('TROPIS_SECRETS: \'{"ONE_KEY": ${{ toJSON(secrets.ONE_KEY) }}}\'');
    expect(text).not.toContain(EVERY);
    expect(existsSync(join(w.project, `${PIPELINE}.new`))).toBe(false);
    expect(r.stdout).not.toContain('stage-secrets.mjs');
  }), SLOW);

  it('with an error refuses the take before anything is written', () => inWorld({}, (w) => {
    write(w.project, 'pipeline/secrets.txt', 'units: ONE_KEY\n');
    w.commit('a wrong list');
    const before = snapshot(w.project);
    w.release('v0.2.1', bumpNext);
    const r = w.take('v0.2.1');
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('pipeline/secrets.txt line 1: no job units');
    expect(snapshot(w.project)).toEqual(before);
  }), SLOW);
});
