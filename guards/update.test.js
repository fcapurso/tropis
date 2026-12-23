// Level: unit
/**
 * `.tropis/scripts/update.mjs` fetches a framework release and removes the clone.
 *
 * Every source is a local bare repository. Nothing in this file reaches the network.
 * The breaking rule is the one in `take-version.mjs`; this file asserts the copy in
 * `update.mjs` still agrees with it.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { breaking, parseVersion } from '../scripts/take-version.mjs';
import { releaseSteps, versionBreaks } from '../scripts/update.mjs';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(blueprint, 'scripts/update.mjs');

const NO_SOURCE = 'update: no source recorded. Run again with --source <where Tropis comes from>.\n';

function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || args.join(' '));
  return r.stdout;
}

const RELEASES = `# Releases

## [0.4.0] — 2026-10-01

The held release.

### After updating: what to do by hand

**1. Do not include this.** It belongs to the version already held.

## [0.5.0] — 2026-10-02

A minor release.

### After updating: what to do by hand

**1. Create a file.** Create docs/updated.md containing the word done.
The second line stays part of the step.

**2. Optional: say hello.** Run echo hello.

## [0.5.1] — 2026-10-03

A patch with nothing to do by hand.
`;

/** A bare repository tagged v0.4.0, v0.5.0 and v0.5.1, plus tags that are not releases. */
function bareSource() {
  const parent = mkdtempSync(join(tmpdir(), 'update-src-'));
  const work = join(parent, 'work');
  const bare = join(parent, 'tropis.git');
  mkdirSync(work);
  git(work, 'init', '-q', '-b', 'main');
  writeFileSync(join(work, 'RELEASES.md'), RELEASES);
  git(work, 'add', '-A');
  git(work, 'commit', '-qm', 'v0.4.0');
  git(work, 'tag', 'v0.4.0');
  // Not release tags, and not on a release commit: describe must name the target.
  git(work, 'tag', 'v0.5.2-rc.1');
  git(work, 'tag', 'nightly');
  git(work, 'commit', '-qm', 'v0.5.0', '--allow-empty');
  git(work, 'tag', 'v0.5.0');
  git(work, 'commit', '-qm', 'v0.5.1', '--allow-empty');
  git(work, 'tag', 'v0.5.1');
  git(work, 'clone', '--bare', '-q', work, bare);
  return { parent, bare };
}

/** A project whose installed record holds `version` and, unless omitted, `source`. */
function project({ version, source }) {
  const parent = mkdtempSync(join(tmpdir(), 'update-proj-'));
  const dir = join(parent, 'example-project');
  mkdirSync(join(dir, '.tropis/scripts'), { recursive: true });
  writeFileSync(join(dir, '.tropis/scripts/update.mjs'), readFileSync(script));
  const record = { version, files: {} };
  if (source !== undefined) record.source = source;
  writeFileSync(join(dir, '.tropis/installed.json'), `${JSON.stringify(record, null, 2)}\n`);
  return { parent, dir };
}

// The command's own temporary folder, so another run's clones are not this run's.
const ownTmp = mkdtempSync(join(tmpdir(), 'update-tmp-'));
afterAll(() => rmSync(ownTmp, { recursive: true, force: true }));

const run = (dir, ...args) => spawnSync(
  'node',
  [join(dir, '.tropis/scripts/update.mjs'), ...args],
  { encoding: 'utf8', env: { ...process.env, TMPDIR: ownTmp } },
);

const clones = () => readdirSync(ownTmp).filter((name) => name.startsWith('tropis-update-'));

describe('the breaking rule', () => {
  it('agrees with take-version.mjs', () => {
    const pairs = [
      ['v0.4.0', 'v0.5.0'],
      ['v0.5.0', 'v0.5.1'],
      ['v0.9.1', 'v1.0.0'],
      ['v1.0.0', 'v1.0.1'],
      ['v1.2.3', 'v1.3.0'],
      ['v1.4.0', 'v2.0.0'],
    ];
    for (const [held, target] of pairs) {
      expect(versionBreaks(target, held)).toBe(breaking(parseVersion(target), parseVersion(held)));
    }
  });
});

describe('update.mjs fetch', () => {
  it('picks the highest release, a named one, and rejects a tag that does not exist', () => {
    const source = bareSource();
    const highest = project({ version: 'v0.4.0', source: source.bare });
    const named = project({ version: 'v0.4.0', source: source.bare });
    const missing = project({ version: 'v0.4.0', source: source.bare });
    const clonesBefore = clones();
    try {
      const top = run(highest.dir, 'fetch');
      expect(top.status).toBe(0);
      expect(top.stderr).toBe('');
      const topJson = JSON.parse(top.stdout);
      expect(topJson.target).toBe('v0.5.1');
      expect(topJson.held).toBe('v0.4.0');
      expect(topJson.source).toBe(source.bare);
      expect(topJson.breaking).toBe(true);
      expect(git(topJson.clone, 'describe', '--tags', '--exact-match', 'HEAD').trim()).toBe('v0.5.1');

      const exact = run(named.dir, 'fetch', 'v0.5.0');
      expect(exact.status).toBe(0);
      const exactJson = JSON.parse(exact.stdout);
      expect(exactJson.target).toBe('v0.5.0');
      expect(exactJson.breaking).toBe(true);
      expect(git(exactJson.clone, 'describe', '--tags', '--exact-match', 'HEAD').trim()).toBe('v0.5.0');

      const absent = run(missing.dir, 'fetch', 'v9.9.9');
      expect(absent.status).toBe(1);
      expect(absent.stdout).toBe('');
      expect(absent.stderr).toContain('v9.9.9');
      expect(clones().filter((name) => !clonesBefore.includes(name)).length).toBe(2);
    } finally {
      for (const made of [highest, named, missing]) {
        const listed = clones().filter((name) => !clonesBefore.includes(name));
        for (const name of listed) rmSync(join(ownTmp, name), { recursive: true, force: true });
      }
      rmSync(source.parent, { recursive: true, force: true });
      rmSync(highest.parent, { recursive: true, force: true });
      rmSync(named.parent, { recursive: true, force: true });
      rmSync(missing.parent, { recursive: true, force: true });
    }
  });

  it('reports an up-to-date project and clones nothing', () => {
    const source = bareSource();
    const held = project({ version: 'v0.5.1', source: source.bare });
    const before = clones();
    try {
      const r = run(held.dir, 'fetch');
      expect(r.status).toBe(0);
      expect(r.stderr).toBe('');
      expect(JSON.parse(r.stdout).target).toBeNull();
      expect(clones()).toEqual(before);
    } finally {
      rmSync(source.parent, { recursive: true, force: true });
      rmSync(held.parent, { recursive: true, force: true });
    }
  });

  it('exits 2 when no source is recorded and none is given', () => {
    const held = project({ version: 'v0.4.0' });
    try {
      const r = run(held.dir, 'fetch');
      expect(r.status).toBe(2);
      expect(r.stdout).toBe('');
      expect(r.stderr).toBe(NO_SOURCE);
    } finally {
      rmSync(held.parent, { recursive: true, force: true });
    }
  });

  // covers integration: setup-records-a-real-version-and-source#3
  it('exits 3 when the recorded version is unknown, and goes on with --held', () => {
    const source = bareSource();
    const held = project({ version: 'unknown', source: source.bare });
    const before = clones();
    try {
      const asked = run(held.dir, 'fetch');
      expect(asked.status).toBe(3);
      expect(asked.stdout).toBe('');
      expect(asked.stderr).toBe(
        'update: no version recorded (.tropis/installed.json says "unknown"). '
        + 'Run again with --held <the version this project holds, like vX.Y.Z>.\n',
      );

      const told = run(held.dir, 'fetch', '--held', 'v0.4.0');
      expect(told.status).toBe(0);
      const json = JSON.parse(told.stdout);
      expect(json.held).toBe('v0.4.0');
      expect(json.target).toBe('v0.5.1');
      rmSync(json.clone, { recursive: true, force: true });

      const bad = run(held.dir, 'fetch', '--held', '0.4');
      expect(bad.status).toBe(1);
      expect(bad.stderr).toBe('update: --held 0.4 is not a version like vX.Y.Z.\n');
      const bare = run(held.dir, 'fetch', '--held');
      expect(bare.status).toBe(1);
      expect(bare.stderr).toBe('update: --held needs a version.\n');
      expect(clones()).toEqual(before);
    } finally {
      rmSync(source.parent, { recursive: true, force: true });
      rmSync(held.parent, { recursive: true, force: true });
    }
  });

  // covers integration: setup-records-a-real-version-and-source#3
  it('exits 2 when the recorded source is a folder that no longer exists', () => {
    const gone = join(mkdtempSync(join(tmpdir(), 'update-gone-')), 'missing-tropis');
    const held = project({ version: 'v0.4.0', source: gone });
    try {
      const r = run(held.dir, 'fetch');
      expect(r.status).toBe(2);
      expect(r.stdout).toBe('');
      expect(r.stderr).toBe(
        `update: the recorded source ${gone} no longer exists. Run again with --source <where Tropis comes from>.\n`,
      );
    } finally {
      rmSync(dirname(gone), { recursive: true, force: true });
      rmSync(held.parent, { recursive: true, force: true });
    }
  });

  it('does not take an scp-like source for a missing folder', () => {
    const held = project({ version: 'v0.4.0', source: 'git@example.test:t.git' });
    try {
      const r = run(held.dir, 'fetch');
      expect(r.status).not.toBe(2);
      expect(r.stderr).not.toContain('no longer exists');
    } finally {
      rmSync(held.parent, { recursive: true, force: true });
    }
  });

  it('uses --source when the record has none', () => {
    const source = bareSource();
    const held = project({ version: 'v0.5.0' });
    try {
      const r = run(held.dir, 'fetch', '--source', source.bare);
      expect(r.status).toBe(0);
      const json = JSON.parse(r.stdout);
      expect(json.source).toBe(source.bare);
      expect(json.target).toBe('v0.5.1');
      expect(json.breaking).toBe(false);
      rmSync(json.clone, { recursive: true, force: true });
    } finally {
      rmSync(source.parent, { recursive: true, force: true });
      rmSync(held.parent, { recursive: true, force: true });
    }
  });

  it('returns only the steps between the held version and the target', () => {
    const source = bareSource();
    const held = project({ version: 'v0.4.0', source: source.bare });
    try {
      const r = run(held.dir, 'fetch', 'v0.5.1');
      expect(r.status).toBe(0);
      const json = JSON.parse(r.stdout);
      expect(json.steps).toEqual([
        {
          version: 'v0.5.0',
          optional: false,
          text: '**1. Create a file.** Create docs/updated.md containing the word done.\nThe second line stays part of the step.',
        },
        {
          version: 'v0.5.0',
          optional: true,
          text: '**2. Optional: say hello.** Run echo hello.',
        },
      ]);
      expect(json.unread).toEqual([]);
      rmSync(json.clone, { recursive: true, force: true });
    } finally {
      rmSync(source.parent, { recursive: true, force: true });
      rmSync(held.parent, { recursive: true, force: true });
    }
  });
});

describe('update.mjs discard', () => {
  it('removes a clone and refuses anything else', () => {
    const source = bareSource();
    const held = project({ version: 'v0.4.0', source: source.bare });
    const outsider = mkdtempSync(join(tmpdir(), 'not-update-'));
    try {
      const r = run(held.dir, 'fetch', 'v0.5.1');
      const json = JSON.parse(r.stdout);
      expect(existsSync(json.clone)).toBe(true);
      const removed = run(held.dir, 'discard', json.clone);
      expect(removed.status).toBe(0);
      expect(removed.stderr).toBe('');
      expect(existsSync(json.clone)).toBe(false);

      const tmpItself = run(held.dir, 'discard', '/tmp');
      expect(tmpItself.status).toBe(1);
      expect(existsSync('/tmp')).toBe(true);

      const outside = run(held.dir, 'discard', blueprint);
      expect(outside.status).toBe(1);
      expect(existsSync(blueprint)).toBe(true);

      const misnamed = run(held.dir, 'discard', outsider);
      expect(misnamed.status).toBe(1);
      expect(existsSync(outsider)).toBe(true);
    } finally {
      rmSync(outsider, { recursive: true, force: true });
      rmSync(source.parent, { recursive: true, force: true });
      rmSync(held.parent, { recursive: true, force: true });
    }
  });
});

const NOTES = `# Releases

## [Unreleased]

**1. Not a release yet.** Never read.

## [0.6.0] — 2026-10-04

### Steps to do by hand after updating

**1. Read a reworded heading.** Still a by-hand section.

## [0.5.2] — 2026-10-03

### What to do by hand

Delete the old folder; this section has no numbered step.

### Smaller corrections

- Nothing to do.

## [0.5.1] — 2026-10-02

### Manual work

**1. A step under another heading.** Not read as a step.

## [0.5.0] — 2026-10-01

### What to do by hand

**1. Required.** Do it.

**2. Optional: maybe.** Or not.

### What you can now do

- A change.

## [0.4.0] — 2026-09-30

### What to do by hand

Held already, so never reported.
`;

describe('releaseSteps', () => {
  it('reads every by-hand section and names each version it could not read', () => {
    const { steps, unread } = releaseSteps(NOTES, 'v0.4.0', 'v0.6.0');
    expect(steps).toEqual([
      { version: 'v0.5.0', optional: false, text: '**1. Required.** Do it.' },
      { version: 'v0.5.0', optional: true, text: '**2. Optional: maybe.** Or not.' },
      {
        version: 'v0.6.0',
        optional: false,
        text: '**1. Read a reworded heading.** Still a by-hand section.',
      },
    ]);
    expect(unread).toEqual(['v0.5.1', 'v0.5.2']);
  });

  it('reports nothing outside the versions between held and target', () => {
    const { steps, unread } = releaseSteps(NOTES, 'v0.5.2', 'v0.6.0');
    expect(steps.map((s) => s.version)).toEqual(['v0.6.0']);
    expect(unread).toEqual([]);
  });
});

const WHOLE = `# Releases

## [0.9.0] — 2026-11-01

### What to do by hand

Read this before any step; it belongs to none.

**1. Watch the runs.** Look for these:

- one
- two

If a run does otherwise, say so.

**2. Replace the paragraph.** With:

\`\`\`
first code line

**3. Not a step, inside a fence.**
\`\`\`

### What you can now do

- Not part of step 2.

### Optional steps to do by hand

**1. Optional: last.** Ends at the end of its subsection.
`;

describe('releaseSteps keeps each step whole', () => {
  it('reads a step up to the next step or the end of its subsection', () => {
    const { steps, unread } = releaseSteps(WHOLE, 'v0.8.0', 'v0.9.0');
    expect(steps).toEqual([
      {
        version: 'v0.9.0',
        optional: false,
        text: '**1. Watch the runs.** Look for these:\n\n- one\n- two\n\nIf a run does otherwise, say so.',
      },
      {
        version: 'v0.9.0',
        optional: false,
        text: '**2. Replace the paragraph.** With:\n\n```\nfirst code line\n\n**3. Not a step, inside a fence.**\n```',
      },
      {
        version: 'v0.9.0',
        optional: true,
        text: '**1. Optional: last.** Ends at the end of its subsection.',
      },
    ]);
    expect(unread).toEqual([]);
  });
});

describe("Tropis's own release notes", () => {
  const notes = readFileSync(join(blueprint, 'RELEASES.md'), 'utf8');
  // Versions whose section has a paragraph that starts like a numbered step, found
  // without the helper's heading match, so a reworded heading cannot hide them.
  const numbered = notes
    .split(/^(?=## \[)/m)
    .map((section) => [/^## \[(\d+\.\d+\.\d+)\] — /.exec(section), section])
    .filter(([heading, section]) => heading && /^\*\*\d+\. /m.test(section))
    .map(([heading]) => `v${heading[1]}`);
  const { steps, unread } = releaseSteps(notes, 'v0.0.0', 'v999.0.0');

  it('has numbered steps under both headings it has used', () => {
    expect(numbered).toEqual(expect.arrayContaining(['v0.7.0', 'v0.8.0']));
  });

  it('gives the update helper steps from every version that numbers one', () => {
    const read = new Set(steps.map((s) => s.version));
    expect(numbered.filter((v) => !read.has(v))).toEqual([]);
    expect(unread).toEqual([]);
  });

  it('gives v0.11.0 step 2 its checks and v0.8.2 step 2 its block, whole', () => {
    const step = (version, lead) => steps.find(
      (s) => s.version === version && s.text.startsWith(lead),
    );
    const watch = step('v0.11.0', '**2. Watch the first runs');
    expect(watch).toBeDefined();
    expect(watch.text).toContain("- No run's summary warns");
    expect(watch.text).toContain('- Where your main branch is not gated');
    expect(watch.text.endsWith('write what you saw to the upstream queue and flush it.')).toBe(true);
    const fallback = step('v0.8.2', '**2. Optional: update the fallback paragraph');
    expect(fallback).toBeDefined();
    expect(fallback.text).toContain('```\n**If the development workflow is not already in your context');
    expect(fallback.text.endsWith('```')).toBe(true);
  });
});

describe('/update and the lines that name what a release removed', () => {
  // covers unit: update-lists-references-to-what-it-deleted#4
  it('proposes a correction for each listed line in Stage 6, before the commit of Stage 8', () => {
    const text = readFileSync(join(blueprint, 'commands/update.md'), 'utf8');
    const stage = (n) => text.slice(text.indexOf(`## Stage ${n} — `), text.indexOf(`## Stage ${n + 1} — `)).replace(/\s+/g, ' ');
    const item = stage(6).slice(stage(6).indexOf('**Each line that names something gone**'));
    expect(stage(6)).toContain('**Each line that names something gone**');
    // The words the take prints, so the item is found from the report.
    expect(item).toContain('names <what>, now gone');
    expect(readFileSync(join(blueprint, 'scripts/take-version.mjs'), 'utf8')).toContain(', now gone: ');
    expect(item).toContain('For each line propose the corrected text');
    expect(item).toContain('committed with the update');
    expect(stage(8)).toContain('each line that still names something gone and was left uncorrected');
  });
});

describe('/update and the operator guide', () => {
  // covers unit: operator-guide-follows-its-template#2
  it('runs the command the take names in Stage 6, before the lines that name what is gone', () => {
    const text = readFileSync(join(blueprint, 'commands/update.md'), 'utf8').replace(/\s+/g, ' ');
    const at = text.indexOf('**The operator guide.**');
    expect(at).toBeGreaterThan(text.indexOf('## Stage 6 — '));
    expect(at).toBeLessThan(text.indexOf('**Each line that names something gone**'));
    const item = text.slice(at, text.indexOf('**Each line that names something gone**'));
    expect(item).toContain('`.tropis/scripts/operator-guide.mjs`, run that command as it is written there');
    expect(item).toContain('is never dropped without their yes');
  });
});
