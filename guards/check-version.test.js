// Level: unit
/**
 * `scripts/check-version.mjs` tells a set-up project whether a Tropis release is safe
 * to take. It writes nothing in the project. Not installed into projects.
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync,
  rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_FOLDERS = ['rules', 'framework', 'commands', 'scripts', 'guards', 'templates'];
const SLOW = 120000;
// A spawned command that has not returned by then is killed, so a hang fails its test by name.
const CHILD = SLOW - 20000;

function git(cwd, ...args) {
  // No upkeep after a commit: it goes on in the background, beside the check that clones the repository.
  const r = spawnSync('git', ['-c', 'maintenance.auto=false', '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
  return r.stdout;
}

const read = (root, rel) => readFileSync(join(root, rel), 'utf8');
const write = (root, rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const edit = (root, rel, fn) => write(root, rel, fn(read(root, rel)));

/** Every file under `dir` outside `.git` and `.tropis/node_modules`. */
function snapshot(dir) {
  const files = {};
  const skip = (rel) => rel === '.git' || rel.startsWith('.git/')
    || rel === '.tropis/node_modules' || rel.startsWith('.tropis/node_modules/');
  for (const rel of readdirSync(dir, { recursive: true })) {
    const name = String(rel);
    if (skip(name)) continue;
    if (statSync(join(dir, name)).isFile()) files[name] = readFileSync(join(dir, name));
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

/**
 * A scratch Tropis repository tagged `v0.2.0` and a project set up from it and committed.
 * The project's checks can run: its `.tropis/node_modules` links the self-check's tools.
 */
function world({ v020 = {} } = {}) {
  const parent = mkdtempSync(join(tmpdir(), 'cv-test-'));
  const tropis = join(parent, 'tropis');
  mkdirSync(tropis);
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
  const setup = spawnSync('bash', [join(tropis, 'scripts/set-up-project.sh'), project], { encoding: 'utf8' });
  if (setup.status !== 0) throw new Error(setup.stderr || setup.stdout);
  git(project, 'add', '-A');
  git(project, 'commit', '-qm', 'set up');
  symlinkSync(realpathSync(join(blueprint, 'node_modules')), join(project, '.tropis/node_modules'));
  // The setup ignore is `.tropis/node_modules/`, which matches a directory and not a
  // symlink, so the link the checks need would otherwise be an uncommitted change.
  const exclude = join(project, '.git/info/exclude');
  writeFileSync(exclude, `${existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''}.tropis/node_modules\n`);

  return {
    parent,
    tropis,
    project,
    /** What the last run of the check said, for a case that fails. */
    report: 'no run of the check',
    release(tag, change) {
      git(tropis, 'checkout', '-q', 'main');
      change(tropis);
      git(tropis, 'add', '-A');
      git(tropis, 'commit', '-qm', tag);
      git(tropis, 'tag', tag);
    },
    commit(message = 'project change') {
      git(project, 'add', '-A');
      git(project, 'commit', '-qm', message);
    },
    /**
     * Check `ref` out in the scratch Tropis and run the check on the project.
     * The run gets its own temporary folder, so a sibling test's scratch dirs are
     * not this run's leftovers.
     */
    check(ref, ...flags) {
      git(tropis, 'checkout', '-q', ref);
      const scratch = mkdtempSync(join(tmpdir(), 'cv-assert-'));
      try {
        const result = spawnSync('node', [join(tropis, 'scripts/check-version.mjs'), project, ...flags], {
          encoding: 'utf8',
          env: { ...process.env, TMPDIR: scratch },
          timeout: CHILD,
          killSignal: 'SIGKILL',
        });
        this.report = `exit ${result.status ?? result.signal}\n${result.stdout}${result.stderr}`;
        expect(readdirSync(scratch).filter(
          (name) => name.startsWith('check-version-') || name.startsWith('take-version-'),
        )).toEqual([]);
        return result;
      } finally {
        rmSync(scratch, { recursive: true, force: true });
      }
    },
    clean() {
      rmSync(parent, { recursive: true, force: true });
    },
  };
}

/** Adds the report of the last check to an error, in its stack too, which is what Jest prints. */
function withReport(error, report) {
  const message = `${error.message}\n\nThe last version check said: ${report}`;
  const stack = String(error.stack).replace(error.message, () => message);
  error.message = message;
  error.stack = stack;
  return error;
}

function inWorld(options, fn) {
  const w = world(options);
  try {
    return fn(w);
  } catch (error) {
    throw withReport(error, w.report);
  } finally {
    w.clean();
  }
}

function kept(w, run) {
  const before = snapshot(w.project);
  const head = git(w.project, 'rev-parse', 'HEAD');
  const status = git(w.project, 'status', '--porcelain');
  const result = run();
  expect(snapshot(w.project)).toEqual(before);
  expect(git(w.project, 'status', '--porcelain')).toBe(status);
  expect(git(w.project, 'rev-parse', 'HEAD')).toBe(head);
  return result;
}

const bumpNext = (root) => edit(root, 'commands/next.md', (t) => `${t}\nA line from the next version.\n`);

const addOutputIgnore = (root) => edit(root, 'scripts/set-up-project.sh', (t) => {
  const line = "append_once .gitignore '.claude/settings.local.json'";
  const next = t.replace(line, `${line}\nappend_once .gitignore '.tropis/extra-output/'`);
  expect(next).not.toBe(t);
  return next;
});

const passedLine = (stdout) => {
  const match = stdout.match(/(\d+) passed, (\d+) failed/);
  expect(match).not.toBeNull();
  return { passed: Number(match[1]), failed: Number(match[2]) };
};

describe('check-version.mjs', () => {
  it('says a release that only changes an untouched file is safe', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(r.stdout.split('\n')[0]).toMatch(/is safe\.$/);
    expect(r.stdout).toContain('Files the release changes');
    expect(r.stdout).toContain('.claude/commands/next.md');
    const tests = passedLine(r.stdout);
    expect(tests.passed).toBeGreaterThan(0);
    expect(tests.failed).toBe(0);
  }), SLOW);

  const CLEAN_TREE = '#!/usr/bin/env bash\ntest -z "$(git status --porcelain)"\n';

  // covers unit: update-check-runs-the-projects-own-checks#1, update-check-runs-the-projects-own-checks#2, update-check-runs-the-projects-own-checks#3
  it("runs the project's stages before and after the take, and counts only the ones the release broke", () => inWorld({}, (w) => {
    const ran = join(w.parent, 'end-to-end-ran');
    write(w.project, 'pipeline/unit.sh', CLEAN_TREE);
    write(w.project, 'pipeline/sanity.sh', "#!/usr/bin/env bash\n! grep -q 'A line from the next version' .claude/commands/next.md\n");
    write(w.project, 'pipeline/integration.sh', '#!/usr/bin/env bash\necho already broken; exit 1\n');
    write(w.project, 'pipeline/end-to-end.sh', `#!/usr/bin/env bash\ntouch '${ran}'\n`);
    w.commit('stages of our own');
    w.release('v0.2.1', bumpNext);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain("the project's pipeline stage sanity failed against the release");
    expect(r.stdout).toContain('unit: passed on v0.2.0 and on v0.2.1');
    expect(r.stdout).toContain('sanity: passed on v0.2.0, failed on v0.2.1');
    expect(r.stdout).toContain('integration: failed on v0.2.0 too, not counted against the release');
    expect(r.stdout).toContain('end-to-end: not run');
    expect(r.stdout).not.toContain("the project's pipeline stage integration failed");
    expect(existsSync(ran)).toBe(false);
  }), SLOW);

  it('says safe when every stage the project has passes with the release', () => inWorld({}, (w) => {
    write(w.project, 'pipeline/unit.sh', CLEAN_TREE);
    w.commit('a stage of our own');
    w.release('v0.2.1', bumpNext);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is safe( with these steps)?\.$/);
    expect(r.stdout).toContain('unit: passed on v0.2.0 and on v0.2.1');
  }), SLOW);

  it('treats a file the project also changed as a step, and the checks still pass', () => inWorld({}, (w) => {
    edit(w.project, '.claude/commands/next.md', (t) => `${t}\nThe project's own line.\n`);
    w.commit();
    w.release('v0.2.1', bumpNext);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is safe with these steps.');
    expect(r.stdout).toContain('Files you changed');
    expect(r.stdout).toContain('.claude/commands/next.md.new');
    expect(r.stdout).toContain("the tests ran with the project's version of .claude/commands/next.md");
    expect(passedLine(r.stdout).failed).toBe(0);
  }), SLOW);

  it('says not now when the release breaks the project checks', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => {
      unlinkSync(join(root, 'commands/next.md'));
      edit(root, 'templates/project-layout.test.js', (t) => {
        const rooted = t.replace(
          "const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');",
          'const root = process.env.FRAMEWORK_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), \'../..\');',
        );
        if (rooted === t) throw new Error('project-layout root line was not found');
        return rooted.replace(
          "describe('set-up project layout', () => {",
          "describe('set-up project layout', () => {\n  it('fails on purpose for the version check', () => {\n    expect(existsSync(resolve(root, '.claude/commands/next.md'))).toBe(true);\n  });\n",
        );
      });
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is not now.');
    expect(r.stdout).toContain('set-up project layout fails on purpose for the version check');
  }), SLOW);

  // covers integration: own-workflows-upload-only-what-is-approved#2
  it("is not held up by the uploads a project already has when the check of them arrives", () => inWorld({}, (w) => {
    const arrives = ['.tropis/scripts/workflow-uploads.mjs', '.tropis/guards/own-workflow-uploads.test.js'];
    const record = JSON.parse(read(w.project, '.tropis/installed.json'));
    for (const rel of arrives) {
      unlinkSync(join(w.project, rel));
      delete record.files[rel];
    }
    write(w.project, '.tropis/installed.json', `${JSON.stringify(record, null, 2)}\n`);
    write(w.project, '.github/workflows/nightly.yml', 'on: workflow_dispatch\njobs:\n  report:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/upload-artifact@v7\n        with:\n          path: report/\n');
    w.commit('from before the check of uploads, with one');
    w.release('v0.2.1', bumpNext);
    const r = kept(w, () => w.check('v0.2.1'));
    expect([r.status, r.stderr]).toEqual([0, '']);
    expect(r.stdout.split('\n')[0]).toMatch(/is safe( with these steps)?\.$/);
    expect(passedLine(r.stdout).failed).toBe(0);
  }), SLOW);

  const addFailingCheck = (w) => {
    write(w.project, '.tropis/guards/our-own.test.js', `describe('our own check', () => {
  it('fails before and after', () => {
    expect(1).toBe(2);
  });
});
`);
    w.commit('a check of our own that fails');
  };

  it('does not count a check already failing against the release', () => inWorld({}, (w) => {
    addFailingCheck(w);
    w.release('v0.2.1', bumpNext);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is safe.');
    expect(r.stdout).not.toContain('is not now.');
    expect(r.stdout).toContain('already failing before the release');
    expect(r.stdout).toContain('our own check fails before and after');
    expect(passedLine(r.stdout).failed).toBeGreaterThanOrEqual(1);
  }), SLOW);

  it('names the failures the release causes apart from those already failing', () => inWorld({}, (w) => {
    addFailingCheck(w);
    w.release('v0.2.1', (root) => {
      unlinkSync(join(root, 'commands/next.md'));
      edit(root, 'templates/project-layout.test.js', (t) => {
        const rooted = t.replace(
          "const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');",
          'const root = process.env.FRAMEWORK_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), \'../..\');',
        );
        if (rooted === t) throw new Error('project-layout root line was not found');
        return rooted.replace(
          "describe('set-up project layout', () => {",
          "describe('set-up project layout', () => {\n  it('fails on purpose for the version check', () => {\n    expect(existsSync(resolve(root, '.claude/commands/next.md'))).toBe(true);\n  });\n",
        );
      });
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is not now.');
    const caused = r.stdout.indexOf('failing because of the release:');
    const already = r.stdout.indexOf('already failing before the release');
    const releaseFailure = r.stdout.indexOf('set-up project layout fails on purpose for the version check');
    const ownFailure = r.stdout.indexOf('our own check fails before and after');
    expect(caused).toBeGreaterThanOrEqual(0);
    expect(releaseFailure).toBeGreaterThan(caused);
    expect(already).toBeGreaterThanOrEqual(0);
    expect(ownFailure).toBeGreaterThan(already);
    // the release's failure is listed under its own heading only
    expect(r.stdout.indexOf('set-up project layout fails on purpose for the version check', already)).toBe(-1);
  }), SLOW);

  /**
   * A project whose AGENTS.md names, in backticks, a framework document that v0.2.0 ships
   * and v0.2.1 does not, as an adopter's entry file did.
   */
  const NOTES = '.claude/framework/extra-notes.md';
  const NAMING = `Read \`${NOTES}\` before a release.`;
  const INTEGRITY = 'framework integrity references no file that does not exist';
  const CORRECTED = 'failing only on lines the update corrects, not counted against the release:';
  const inWorldNamingNotes = (fn) => inWorld({ v020: { 'framework/extra-notes.md': '# Extra notes\n' } }, (w) => {
    edit(w.project, 'AGENTS.md', (t) => `${t}\n${NAMING}\n`);
    w.commit('name the notes');
    const line = read(w.project, 'AGENTS.md').split('\n').indexOf(NAMING) + 1;
    return fn(w, `correct AGENTS.md:${line} — names ${NOTES}, now gone: ${NAMING}`);
  });
  const dropNotes = (root) => unlinkSync(join(root, 'framework/extra-notes.md'));
  /** A stage that reads committed content and fails on a named framework document that is gone. */
  const NAMED_NOTES = `#!/usr/bin/env bash
! git show HEAD:AGENTS.md | grep -q extra-notes.md || git cat-file -e HEAD:${NOTES}
`;

  // covers integration: check-allows-for-lines-the-update-corrects#1, check-allows-for-lines-the-update-corrects#2
  // covers integration: check-allows-for-lines-the-update-corrects#3
  it('gives a line naming what the release removed as a step, and does not count what fails on it', () => inWorldNamingNotes((w, step) => {
    write(w.project, 'pipeline/framework.sh', NAMED_NOTES);
    w.commit('a stage of our own');
    w.release('v0.2.1', dropNotes);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is safe with these steps\.$/);
    expect(r.stdout).toContain(`  ${step}\n`);
    expect(r.stdout).toContain(`  ${CORRECTED}\n    ${INTEGRITY}\n`);
    expect(r.stdout).not.toContain('failing because of the release:');
    expect(r.stdout).toContain('framework: passed on v0.2.0, failed on v0.2.1 only on lines the update corrects');
    expect(r.stdout).not.toContain('Why not now');
  }), SLOW);

  // covers integration: check-allows-for-lines-the-update-corrects#4
  it('still says not now when the same check or a stage also fails on a fault of the release', () => inWorldNamingNotes((w, step) => {
    write(w.project, 'pipeline/framework.sh', NAMED_NOTES);
    write(w.project, 'pipeline/sanity.sh', "#!/usr/bin/env bash\n! grep -q 'extra-notes.md' .claude/commands/next.md AGENTS.md || test -e .claude/framework/extra-notes.md\n");
    w.commit('stages of our own');
    w.release('v0.2.1', (root) => {
      dropNotes(root);
      edit(root, 'commands/next.md', (t) => `${t}\n${NAMING}\n`);
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain(`  failing because of the release:\n    ${INTEGRITY}\n`);
    expect(r.stdout).not.toContain(CORRECTED);
    expect(r.stdout).toContain("the project's pipeline stage sanity failed against the release");
    expect(r.stdout).not.toContain("the project's pipeline stage framework failed");
    // The line is still a step: the framework stage fails on it alone.
    expect(r.stdout).toContain(`  ${step}\n`);
  }), SLOW);

  // covers integration: check-allows-for-lines-the-update-corrects#4
  it('counts a check that cannot run once the line is out of the way', () => inWorldNamingNotes((w, step) => {
    write(w.project, '.tropis/guards/our-own.test.js', `import { existsSync, readFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
if (!readFileSync(new URL('AGENTS.md', root), 'utf8').includes('extra-notes.md')) throw new Error('no line');
describe('our own check', () => {
  it('reads the notes', () => {
    expect(existsSync(new URL('${NOTES}', root))).toBe(true);
  });
});
`);
    w.commit('a check of our own that needs the line');
    w.release('v0.2.1', dropNotes);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain(`  failing because of the release:\n    our own check reads the notes\n  ${CORRECTED}\n    ${INTEGRITY}\n`);
    expect(r.stdout).toContain(`  ${step}\n`);
  }), SLOW);

  // covers integration: check-allows-for-lines-the-update-corrects#4
  it('counts a stage that would pass a second time by itself', () => inWorldNamingNotes((w) => {
    write(w.project, 'generated.txt', read(w.project, '.claude/commands/next.md'));
    write(w.project, 'pipeline/sanity.sh', '#!/usr/bin/env bash\ncp .claude/commands/next.md generated.txt\ngit diff --exit-code generated.txt\n');
    w.commit('a stage that rebuilds a file and fails when it was stale');
    w.release('v0.2.1', (root) => {
      dropNotes(root);
      bumpNext(root);
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain("the project's pipeline stage sanity failed against the release");
  }), SLOW);

  // covers integration: check-allows-for-lines-the-update-corrects#4
  it('counts a stage that reads what the last commit changed', () => inWorldNamingNotes((w) => {
    write(w.project, 'pipeline/sanity.sh', '#!/usr/bin/env bash\n! git diff --name-only HEAD~1 HEAD | grep commands/next.md\n');
    w.commit('a stage that refuses a changed command');
    w.release('v0.2.1', (root) => {
      dropNotes(root);
      bumpNext(root);
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain("the project's pipeline stage sanity failed against the release");
  }), SLOW);

  // covers integration: check-allows-for-lines-the-update-corrects#4
  it('counts a stage that skips its work when its output looks new', () => inWorldNamingNotes((w) => {
    edit(w.project, '.gitignore', (t) => `${t.replace(/\n?$/, '\n')}build/\n`);
    // An output with a time of now was not left by this stage: only a copy gave it one.
    write(w.project, 'pipeline/sanity.sh', `#!/usr/bin/env bash
if [ -e build/ok ] && node -e "process.exit(fs.statSync('build/ok').mtime.getFullYear() > 2002 ? 0 : 1)"; then exit 0; fi
grep -q 'A line from the next version' .claude/commands/next.md && exit 1
mkdir -p build && touch -t 200106010000 build/ok
`);
    w.commit('a stage that keeps its output');
    w.release('v0.2.1', (root) => {
      dropNotes(root);
      bumpNext(root);
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain("the project's pipeline stage sanity failed against the release");
  }), SLOW);

  // covers integration: version-check-guard-fails-with-nothing-changed#1
  it('starts no upkeep of git in its scratch copy, where it would change files while they are copied', () => inWorldNamingNotes((w) => {
    write(w.project, 'pipeline/sanity.sh', '#!/usr/bin/env bash\ngit -c user.name=t -c user.email=t@t commit -q --allow-empty -m "a commit of a stage"\n');
    w.commit('a stage that commits');
    w.release('v0.2.1', dropNotes);
    const trace = join(w.parent, 'git-trace');
    process.env.GIT_TRACE = trace;
    try {
      kept(w, () => w.check('v0.2.1'));
    } finally {
      delete process.env.GIT_TRACE;
    }
    const ran = readFileSync(trace, 'utf8').split('\n');
    for (const commit of ['take v0.2.1', '--amend', 'a commit of a stage']) {
      expect(ran.filter((line) => line.includes('built-in: git commit') && line.includes(commit))).not.toEqual([]);
    }
    expect(ran.filter((line) => /git (maintenance|gc)\b/.test(line))).toEqual([]);
  }), SLOW);

  /** Ways the run without the line cannot start, each brought about by a stage, and what the report calls it. */
  const NO_SECOND_RUN = [
    // The stage's folder is the scratch copy, and the second copy goes beside it.
    ['the copy fails', 'touch ../corrected', 'the scratch copy could not be copied: '],
    ['its commit is refused', `printf '#!/bin/sh\\n[ "$2" != commit ] || { echo no amending here >&2; exit 1; }\\n' > .git/hooks/prepare-commit-msg
chmod +x .git/hooks/prepare-commit-msg`, 'the corrected lines could not be committed: no amending here'],
    // A folder where the run writes its results. What failed is in the middle of the output.
    ['its checks give no result', 'mkdir -p ../corrected.json', /the checks gave no result:\n(?: {4}.*\n)* {4}.*EISDIR.*\n/],
  ];

  // covers integration: version-check-guard-fails-with-nothing-changed#2
  it.each(NO_SECOND_RUN)('says so when the checks could not run a second time without the line: %s', (_, stage, why) => inWorldNamingNotes((w) => {
    write(w.project, 'pipeline/sanity.sh', `#!/usr/bin/env bash\nmkdir -p .git/hooks\n${stage}\n`);
    w.commit('a stage that is in the way');
    w.release('v0.2.1', dropNotes);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is not now\.$/);
    expect(r.stdout).toContain(`  failing because of the release:\n    ${INTEGRITY}\n`);
    const said = 'the checks could not run again without the lines that name what the release removed, so a failure on those lines alone counts against it too: ';
    expect(r.stdout).toContain(`  ${said}`);
    expect(r.stdout.slice(r.stdout.indexOf(said) + said.length)).toMatch(typeof why === 'string' ? new RegExp(`^${why}`) : why);
    // The second scratch copy is gone by then, so the report names the project in its place.
    expect(r.stdout).not.toContain('corrected/');
  }), SLOW);

  it('says nothing of a second run when none was needed', () => inWorldNamingNotes((w) => {
    edit(w.project, 'AGENTS.md', (t) => t.replace(NAMING, NAMING.replaceAll('`', '')));
    write(w.project, 'pipeline/sanity.sh', `#!/usr/bin/env bash\n${NO_SECOND_RUN[0][1]}\n`);
    w.commit('a copy that fails, and a line no check fails on');
    w.release('v0.2.1', dropNotes);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.stdout.split('\n')[0]).toMatch(/is safe\.$/);
    expect(r.stdout).not.toContain('could not run again');
  }), SLOW);

  // covers unit: version-check-guard-fails-with-nothing-changed#3
  it('prints the whole report when a case of this guard fails', () => {
    let failure;
    try {
      inWorld({}, (w) => {
        const r = w.check('v0.2.0');
        expect(r.stdout).toBe('another report');
      });
    } catch (error) {
      failure = error;
    }
    for (const text of [failure.message, failure.stack]) {
      expect(text).toContain('another report');
      expect(text).toMatch(/The last version check said: exit 0\ncheck-version: .*Nothing to take\./);
    }
    expect(failure.stack).toMatch(/\n +at /);
  }, SLOW);

  it('writes nothing through a document that is a link out of the project', () => inWorldNamingNotes((w, step) => {
    const outside = join(w.parent, 'shared.md');
    writeFileSync(outside, `${NAMING}\n`);
    symlinkSync(outside, join(w.project, 'docs/shared.md'));
    w.commit('a document kept elsewhere');
    w.release('v0.2.1', dropNotes);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.stdout).toContain(`  ${step}\n`);
    expect(readFileSync(outside, 'utf8')).toBe(`${NAMING}\n`);
  }), SLOW);

  it('does not make a step of such a line when no check fails on it', () => inWorldNamingNotes((w) => {
    edit(w.project, 'AGENTS.md', (t) => t.replace(NAMING, NAMING.replaceAll('`', '')));
    w.commit('the same line, with no backticks');
    w.release('v0.2.1', dropNotes);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is safe\.$/);
    expect(r.stdout).not.toContain('correct AGENTS.md');
  }), SLOW);

  it("says a rule the release drops is kept as the project's own", () => inWorld({
    v020: {
      'rules/extra.md': '# Extra\n\nA rule this release ships.\n',
      'templates/rule-areas.json': `${JSON.stringify({
        ...JSON.parse(readFileSync(join(blueprint, 'templates/rule-areas.json'), 'utf8')),
        extra: ['extra/**'],
      }, null, 2)}\n`,
    },
  }, (w) => {
    write(w.project, '.claude/rule-additions/extra.md', 'Remember the extra thing.\n');
    const generated = spawnSync('node', ['.tropis/scripts/generate-rules.mjs'], { cwd: w.project, encoding: 'utf8' });
    if (generated.status !== 0) throw new Error(generated.stderr || generated.stdout);
    w.commit('additions to extra');
    w.release('v0.2.1', (root) => {
      unlinkSync(join(root, 'rules/extra.md'));
      const areas = JSON.parse(read(root, 'templates/rule-areas.json'));
      delete areas.extra;
      write(root, 'templates/rule-areas.json', `${JSON.stringify(areas, null, 2)}\n`);
    });
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is safe with these steps.');
    expect(r.stdout).toContain('Settings that no longer fit');
    expect(r.stdout).toContain('the take keeps your text as your own rule in .claude/rules/extra.md');
    expect(r.stdout).toContain('the take removes its areas from .claude/rule-areas.json');
    expect(r.stdout).toContain('rule extra');
    expect(passedLine(r.stdout).failed).toBe(0);
  }), SLOW);

  it('names a project hook whose script the release no longer ships', () => inWorld({}, (w) => {
    w.release('v0.2.1', (root) => edit(root, 'scripts/installed-scripts.txt', (t) => {
      const next = t.replace('probe-hook-channels.sh\n', '');
      expect(next).not.toBe(t);
      return next;
    }));
    const settings = JSON.parse(read(w.project, '.claude/settings.json'));
    settings.hooks.PreToolUse.push({
      matcher: 'Bash',
      hooks: [{ type: 'command', command: 'bash .tropis/scripts/probe-hook-channels.sh' }],
    });
    write(w.project, '.claude/settings.json', `${JSON.stringify(settings, null, 2)}\n`);
    w.commit('a hook of our own');
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Settings that no longer fit');
    expect(r.stdout).toContain('hook bash .tropis/scripts/probe-hook-channels.sh names .tropis/scripts/probe-hook-channels.sh, which the release does not ship');
  }), SLOW);

  it('names a command whose project-owned blocks differ in number', () => inWorld({}, (w) => {
    edit(w.project, '.claude/commands/release.md', (t) => fillBlock(t, 'our own release line'));
    w.commit();
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', (t) => `${t}\n<!-- project-owned: begin — second -->\n\n<!-- project-owned: end -->\n`));
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Settings that no longer fit');
    expect(r.stdout).toContain('project-owned blocks differ in number; carry your fill-ins into .claude/commands/release.md.new by hand');
  }), SLOW);

  it('lists a fill-in the release renames, as the take will', () => inWorld({}, (w) => {
    edit(w.project, '.claude/commands/release.md', (t) => fillNamed(t, 'readers', '- Readers: the people who run the product.'));
    w.commit();
    w.release('v0.2.1', (root) => edit(root, 'commands/release.md', (t) => {
      const next = t.replace('begin readers — ', 'begin audience (was readers) — ');
      expect(next).not.toBe(t);
      return next;
    }));
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('.claude/commands/release.md: audience was readers; your text was carried');
  }), SLOW);

  it('shows the diff of a shipped rule whose text changes, with its areas', () => inWorld({}, (w) => {
    const areas = JSON.parse(read(w.project, '.claude/rule-areas.json'));
    w.release('v0.2.1', (root) => edit(root, 'rules/tests.md', (t) => `${t}\nA line agents will be told.\n`));
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Rules that change what agents are told');
    expect(r.stdout).toContain(`tests (areas: ${areas.tests.join(', ')})`);
    expect(r.stdout).toMatch(/\+A line agents will be told\./);
  }), SLOW);

  it('names --accept-breaking for a breaking release and leaves the project on v0.2.0', () => inWorld({}, (w) => {
    w.release('v0.3.0', bumpNext);
    const r = kept(w, () => w.check('v0.3.0'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is safe with these steps.');
    expect(r.stdout).toContain('--accept-breaking');
    expect(r.stdout).toContain('breaking release for a project on v0.2.0');
    expect(JSON.parse(read(w.project, '.tropis/installed.json')).version).toBe('v0.2.0');
  }), SLOW);

  it('says there is nothing to take for the version the project holds', () => inWorld({}, (w) => {
    const r = kept(w, () => w.check('v0.2.0'));
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain('Nothing to take');
    expect(r.stdout).toContain(w.project);
  }), SLOW);

  it('refuses a dirty tree, an untagged checkout, and a missing record without naming the clone', () => inWorld({}, (w) => {
    write(w.project, 'notes.txt', 'not committed\n');
    const dirty = kept(w, () => w.check('v0.2.0'));
    expect(dirty.status).toBe(1);
    expect(dirty.stdout).toBe('');
    expect(dirty.stderr).toBe(
      `check-version: ${w.project} has uncommitted changes. Commit or stash them first; the check reads what is committed.\n`,
    );
    unlinkSync(join(w.project, 'notes.txt'));

    git(w.tropis, 'checkout', '-q', 'main');
    edit(w.tropis, 'commands/next.md', (t) => `${t}\nUntagged.\n`);
    git(w.tropis, 'add', '-A');
    git(w.tropis, 'commit', '-qm', 'not a release');
    const untagged = kept(w, () => w.check('HEAD'));
    expect(untagged.status).toBe(1);
    expect(untagged.stdout).toBe('');
    expect(untagged.stderr).toMatch(/^check-version: /);

    w.release('v0.2.1', bumpNext);
    unlinkSync(join(w.project, '.tropis/installed.json'));
    w.commit('record gone');
    const missing = kept(w, () => w.check('v0.2.1'));
    expect(missing.status).toBe(1);
    expect(missing.stdout).toBe('');
    expect(missing.stderr).toContain(w.project);
    expect(missing.stderr).not.toContain('check-version-');
  }), SLOW);

  it('passes --from through and then answers safe', () => inWorld({}, (w) => {
    w.release('v0.2.1', bumpNext);
    unlinkSync(join(w.project, '.tropis/installed.json'));
    w.commit('record gone');
    const r = kept(w, () => w.check('v0.2.1', '--from', 'v0.2.0'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is safe\.$/);
  }), SLOW);

  it('lists each ignore and export line the release adds, as a step', () => inWorld({}, (w) => {
    w.release('v0.2.1', addOutputIgnore);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toMatch(/is safe with these steps\.$/);
    expect(r.stdout).toContain('Lines the release adds to .gitignore and .gitattributes');
    expect(r.stdout).toContain('.gitignore: .tropis/extra-output/');
    expect(r.stdout).toContain('the take adds .tropis/extra-output/ to .gitignore');
    expect(passedLine(r.stdout).failed).toBe(0);
  }), SLOW);

  it('lists no line the project already has', () => inWorld({}, (w) => {
    edit(w.project, '.gitignore', (t) => `${t.replace(/\n?$/, '\n')}.tropis/extra-output/\n`);
    w.commit();
    w.release('v0.2.1', addOutputIgnore);
    const r = kept(w, () => w.check('v0.2.1'));
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('Lines the release adds');
    expect(r.stdout).not.toContain('.tropis/extra-output/');
  }), SLOW);
});
