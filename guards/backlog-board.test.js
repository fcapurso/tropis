// Level: seam
/**
 * The backlog board is a build product: catalog facts and hand-written bands spliced
 * into a page template. These check the splice — a placeholder left in the output, or
 * data the page cannot parse, would ship a visibly broken board, and the script's own
 * exit code says nothing about either.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, copyFileSync, writeFileSync, symlinkSync, rmSync, readFileSync, existsSync, readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { bandLetters, bandScores, movedBands } from '../scripts/board-bands.js';
import { arcs, bandOf, nextStep } from '../scripts/next-work.js';
import { coverageFacts, manualCovers, scanTags } from '../scripts/coverage.js';
import { verificationText } from '../scripts/verification.js';

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');

const CATALOG = `- id: done
  title: Done
  status: shipped
  type: feature
  layer: product
  value: Finished.
  acceptanceCriteria:
    - Done.
  modules: []
  refs:
    - docs/specs/arc-design.md
- id: open-a
  title: Open A
  status: shaped
  type: feature
  layer: product
  value: Do this.
  acceptanceCriteria:
    - It can be done.
  modules: []
  refs:
    - docs/specs/arc-design.md
- id: open-b
  title: Open B
  status: idea
  type: feature
  layer: framework
  value: Not banded.
  acceptanceCriteria: []
  modules: []
  refs: []
`;

const BANDS = `open-a:
  band: A
  verdict: Do it.
  seen:
    status: idea
    blockers: []
gone:
  band: C
  verdict: Its entry is gone.
done:
  band: B
  verdict: It shipped.
`;

function stage(catalog, bands) {
  const dir = mkdtempSync(join(tmpdir(), 'backlog-board-'));
  const fw = join(dir, '.tropis');
  mkdirSync(join(fw, 'scripts'), { recursive: true });
  mkdirSync(join(fw, 'templates'), { recursive: true });
  for (const file of [
    'build-backlog-board.mjs', 'load-yaml.mjs', 'next-work.js', 'board-bands.js', 'readme-freshness.js', 'coverage.js',
    'pipeline.mjs', 'verification.js', 'paperwork.mjs', 'auto-merge.mjs', 'main-status.mjs', 'criteria-history.mjs', 'stage-secrets.mjs',
    'stale-checks.mjs', 'test-coverage.mjs',
  ]) {
    copyFileSync(join(shipped, file), join(fw, 'scripts', file));
  }
  copyFileSync(join(shipped, '../templates/backlog-board.html'), join(fw, 'templates', 'backlog-board.html'));
  writeFileSync(join(fw, 'package.json'), '{"type":"module"}\n');
  writeFileSync(join(dir, 'feature-catalog.yaml'), catalog);
  if (bands !== undefined) {
    mkdirSync(join(dir, 'docs/backlog-board'), { recursive: true });
    writeFileSync(join(dir, 'docs/backlog-board/bands.yaml'), bands);
  }
  symlinkSync(resolve(here, '../node_modules'), join(fw, 'node_modules'));
  return dir;
}

function build(dir, args = []) {
  return spawnSync('node', [join(dir, '.tropis/scripts/build-backlog-board.mjs'), ...args], {
    cwd: dir,
    encoding: 'utf8',
  });
}

function page(dir) {
  return readFileSync(join(dir, 'docs/backlog-board/index.html'), 'utf8');
}

function grab(html, name) {
  return JSON.parse(html.match(new RegExp(`const ${name} = (.*?);\\n`, 's'))[1]);
}

describe('backlog board title', () => {
  const titleOf = (settings) => {
    const dir = stage(CATALOG, BANDS);
    try {
      if (settings !== undefined) writeFileSync(join(dir, '.tropis/project.json'), settings);
      expect(build(dir).status).toBe(0);
      return { html: page(dir), folder: basename(dir) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('takes the display name from .tropis/project.json, escaped', () => {
    const { html } = titleOf('{ "name": "Acme & <Co>" }\n');
    expect(html).toContain('<title>Acme &amp; &lt;Co&gt; backlog</title>');
    expect(html).toContain('<h1>Acme &amp; &lt;Co&gt; backlog</h1>');
  });

  it.each([['no file', undefined], ['unreadable JSON', 'not json'], ['a blank name', '{ "name": "  " }']])(
    "falls back to the folder's name with %s",
    (_label, settings) => {
      const { html, folder } = titleOf(settings);
      expect(html).toContain(`<title>${folder} backlog</title>`);
    },
  );
});

describe('backlog board build', () => {
  let dir;
  let run;

  beforeAll(() => {
    dir = stage(CATALOG, BANDS);
    run = build(dir);
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('runs and writes the page', () => {
    expect(run.status).toBe(0);
    expect(run.stderr).toBe('');
    expect(existsSync(join(dir, 'docs/backlog-board/index.html'))).toBe(true);
  });

  it('leaves no placeholder in the output', () => {
    expect(page(dir).match(/__[A-Z]+__/g)).toBeNull();
  });

  // Opened from disk, a page that does not declare its encoding is read in the browser's
  // default one, and every dash and middle dot on it comes out garbled.
  it('declares itself an HTML page in UTF-8', () => {
    expect(page(dir).startsWith('<!doctype html>\n<meta charset="utf-8">')).toBe(true);
  });

  it('speaks of epics and effort points, not arcs', () => {
    const html = page(dir);
    expect(html).toContain('Epics in progress');
    expect(html).toContain('<b>Effort points ');
    expect(html).not.toContain('Arcs in progress');
    expect(html).not.toContain('No arc');
  });

  it('embeds data the page can parse, covering every entry and flagging the closed ones', () => {
    const html = page(dir);
    const entries = grab(html, 'ENTRIES');
    const arcs = grab(html, 'ARCS');
    const all = YAML.parse(CATALOG);
    expect(entries.map((e) => e.id).sort()).toEqual(all.map((e) => e.id).sort());
    expect(entries.find((e) => e.id === 'done').cl).toEqual({ k: 'shipped' });
    expect(entries.find((e) => e.id === 'open-a').cl).toBeNull();
    expect(arcs.length).toBeGreaterThan(0);
    for (const a of arcs) {
      expect(a.order.length).toBe(a.total);
      expect(['under way', 'not started', 'parked', 'done']).toContain(a.state);
      expect(typeof a.counted).toBe('number');
    }
  });

  it('names unbanded entries and bands whose entry is gone', () => {
    expect(run.stdout).toContain('- open-b');
    expect(run.stdout).toContain('- gone');
    expect(run.stdout).toContain('- done');
  });

  it('names moved bands', () => {
    const catalog = YAML.parse(CATALOG);
    const bands = YAML.parse(BANDS);
    for (const m of movedBands(catalog, bands)) {
      expect(run.stdout).toContain(`- ${m.id} — ${m.reason}`);
    }
    expect(movedBands(catalog, bands).length).toBeGreaterThan(0);
  });

  it('--reevaluate lists every open band', () => {
    const again = build(dir, ['--reevaluate']);
    expect(again.status).toBe(0);
    expect(again.stdout).toContain('- open-a — band A, shaped');
    expect(again.stdout).toContain('--stamp');
    expect(again.stdout).not.toContain('- gone —');
    expect(again.stdout).not.toContain('- done —');
  });

  it('shows at the top the entry nextStep returns, and is empty when that is null', () => {
    const catalog = YAML.parse(CATALOG);
    const letters = bandLetters(YAML.parse(BANDS));
    const step = nextStep(catalog, letters, bandScores(YAML.parse(BANDS)));
    const shown = grab(page(dir), 'NEXT');
    expect(step).not.toBeNull();
    expect(shown).toEqual({ id: step.id, t: step.title, b: bandOf(step.id, letters) });

    const noneDir = stage(`- id: decide
  title: Decide
  status: shaped
  type: feature
  layer: product
  value: A ruling.
  acceptanceCriteria:
    - Someone decides.
  modules: []
  refs: []
`, 'decide:\n  band: D\n');
    try {
      const none = build(noneDir);
      expect(none.status).toBe(0);
      expect(nextStep(YAML.parse(readFileSync(join(noneDir, 'feature-catalog.yaml'), 'utf8')), { decide: 'C' })).toBeNull();
      expect(grab(page(noneDir), 'NEXT')).toBeNull();
    } finally {
      rmSync(noneDir, { recursive: true, force: true });
    }
  });
});

const CLOSED_CATALOG = `${CATALOG}- id: replaced
  title: Replaced
  status: shaped
  type: feature
  layer: product
  value: Moved.
  acceptanceCriteria:
    - Moved.
  modules: []
  supersededBy:
    - open-a
  refs: []
- id: parked
  title: Parked
  status: shaped
  type: feature
  layer: product
  value: On purpose.
  acceptanceCriteria:
    - On purpose.
  modules: []
  shelved: true
  refs: []
- id: dropped-one
  title: Dropped one
  status: dropped
  type: feature
  layer: product
  value: Dropped 2026-10-31 - not needed.
  acceptanceCriteria:
    - Not needed.
  modules: []
  refs: []
- id: waiting
  title: Waiting
  status: shaped
  type: feature
  layer: product
  value: Waits.
  acceptanceCriteria:
    - Waits.
  modules: []
  blockedBy:
    - done
    - open-b
  after:
    - open-a
    - done
  refs: []
`;

describe('backlog board with closed entries and scores', () => {
  const bands = `open-a:
  band: A
  value: 4
  valueWhy: "Blocks work."
  effort: 2
  effortWhy: "One file."
  verdict: Do it.
open-b:
  band: E
  verdict: Old letter.
waiting:
  band: B
  value: 9
  effort: 1
  verdict: Waits.
replaced:
  band: B
  verdict: Replaced.
parked:
  band: C
  verdict: Parked.
dropped-one:
  band: B
  verdict: Dropped.
`;
  let dir;
  let run;
  beforeAll(() => {
    dir = stage(CLOSED_CATALOG, bands);
    run = build(dir);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('reports a band on a replaced, dropped or shelved entry as stale, and not as moved', () => {
    expect(run.status).toBe(0);
    const stale = run.stdout.slice(run.stdout.indexOf('been shelved or gone'));
    expect(run.stdout).toContain('3 bands in bands.yaml for backlog items that have shipped, been dropped, been replaced, been shelved or gone — delete them:');
    expect(stale).toContain('- replaced');
    expect(stale).toContain('- parked');
    expect(stale).toContain('- dropped-one');
    expect(run.stdout).not.toContain('- replaced —');
    expect(run.stdout).not.toContain('- parked —');
    expect(run.stdout).not.toContain('- dropped-one —');
  });

  it('reports a band outside A to D, and a band with no valid scores', () => {
    expect(run.stdout).toContain('1 band not A to D — re-band them:\n  - open-b — E\n');
    expect(run.stdout).toContain(
      '2 bands with no value or effort points (1 to 5) — score them:\n  - open-b\n  - waiting\n',
    );
    expect(run.stdout.indexOf('not A to D')).toBeLessThan(run.stdout.indexOf('no value or effort points'));
  });

  it('flags closed entries for the page and lists only unshipped waits', () => {
    const entries = grab(page(dir), 'ENTRIES');
    const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
    expect(byId.done.cl).toEqual({ k: 'shipped' });
    expect(byId.replaced.cl).toEqual({ k: 'replaced', by: ['open-a'] });
    expect(byId['dropped-one'].cl).toEqual({ k: 'dropped' });
    expect(byId.parked.cl).toBeNull();
    expect(byId.parked.sh).toBe(true);
    expect(byId.waiting.cl).toBeNull();
    expect(byId.waiting.bb).toEqual(['open-b']);
    expect(byId.waiting.af).toEqual(['open-a']);
  });

  it('gives the page scores only where both are integers from 1 to 5', () => {
    const anno = grab(page(dir), 'ANNO');
    expect(anno['open-a'].sc).toEqual({ value: 4, effort: 2 });
    expect(anno['open-a'].vw).toBe('Blocks work.');
    expect(anno.waiting.sc).toBeNull();
    expect(anno['open-b'].sc).toBeNull();
  });

  it('does not ask for a band on a shelved entry', () => {
    const own = stage(CLOSED_CATALOG, 'open-a:\n  band: A\n');
    try {
      const out = build(own);
      expect(out.status).toBe(0);
      expect(out.stdout).toContain('2 active backlog items have no band');
      expect(out.stdout).toContain('  - open-b\n  - waiting\n');
      expect(out.stdout).not.toContain('  - parked');
    } finally {
      rmSync(own, { recursive: true, force: true });
    }
  });
});

describe('arc state', () => {
  const entry = (id, spec, status, flags = {}) => ({ id, status, refs: [`docs/specs/${spec}.md`], ...flags });
  const catalog = [
    entry('a1', 'a', 'shipped'),
    entry('a2', 'a', 'dropped'),
    entry('b1', 'b', 'shipped'),
    entry('b2', 'b', 'shaped', { supersededBy: ['z'] }),
    entry('c1', 'c', 'dropped'),
    entry('c2', 'c', 'shaped', { shelved: true }),
    entry('d1', 'd', 'shipped'),
    entry('d2', 'd', 'shaped'),
    entry('e1', 'e', 'shaped'),
    entry('e2', 'e', 'dropped'),
  ];
  const of = (spec) => arcs(catalog).find((a) => a.ref === `docs/specs/${spec}.md`);

  it('is done when only dropped steps are left', () => {
    expect(of('a')).toMatchObject({ state: 'done', shipped: 1, counted: 1, total: 2 });
  });

  it('is done when only replaced steps are left', () => {
    expect(of('b')).toMatchObject({ state: 'done', counted: 1 });
  });

  it('is parked when nothing is open but a shelved step', () => {
    expect(of('c')).toMatchObject({ state: 'parked', shipped: 0, counted: 1 });
  });

  it('is under way when something shipped and something is open', () => {
    expect(of('d')).toMatchObject({ state: 'under way', counted: 2 });
  });

  it('is not started when something is open and nothing shipped', () => {
    expect(of('e')).toMatchObject({ state: 'not started', counted: 1 });
  });
});

describe('backlog board without a bands file', () => {
  it('lists every open entry as unbanded and writes the page', () => {
    const dir = stage(CATALOG);
    try {
      const run = build(dir);
      expect(run.status).toBe(0);
      expect(run.stderr).toBe('');
      expect(existsSync(join(dir, 'docs/backlog-board/index.html'))).toBe(true);
      for (const entry of YAML.parse(CATALOG).filter((e) => e.status !== 'shipped')) {
        expect(run.stdout).toContain(`- ${entry.id}`);
      }
      expect(run.stdout).toContain('no band');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('--stamp with no bands file explains and writes nothing', () => {
    const dir = stage(CATALOG);
    try {
      const run = build(dir, ['--stamp']);
      expect(run.status).toBe(0);
      expect(run.stderr).toBe('');
      expect(run.stdout).toBe(
        'No bands file yet: copy .tropis/templates/backlog-bands.yaml to docs/backlog-board/bands.yaml first.\n',
      );
      expect(existsSync(join(dir, 'docs/backlog-board/bands.yaml'))).toBe(false);
      expect(existsSync(join(dir, 'docs/backlog-board/index.html'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is local only', () => {
    const dir = stage(CATALOG, BANDS);
    try {
      const run = build(dir);
      expect(run.status).toBe(0);
      expect(run.stdout).toContain('Open it in a browser.');
      expect(run.stdout).not.toMatch(/http/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('puts the README line in #readme when one is due, and leaves #readme empty when not', () => {
    const quiet = stage(CATALOG, BANDS);
    try {
      const quietRun = build(quiet);
      expect(quietRun.status).toBe(0);
      expect(page(quiet)).toContain('<div id="readme"></div>');
      expect(page(quiet)).toContain('#readme:empty{display:none}');
      expect(quietRun.stdout).not.toContain('Run /refresh-readme.');
    } finally {
      rmSync(quiet, { recursive: true, force: true });
    }

    const catalog = `- id: kept&page
  title: Kept page
  status: shaped
  type: feature
  layer: product
  value: A page.
  acceptanceCriteria:
    - It is there.
  modules: []
  refs: []
`;
    const due = stage(catalog);
    try {
      mkdirSync(join(due, 'docs/readme'), { recursive: true });
      writeFileSync(join(due, 'docs/readme/readme.yaml'), 'level: writes\nrefreshedAt: ""\n');
      const git = (args) => {
        const result = spawnSync('git', args, { cwd: due, encoding: 'utf8' });
        if (result.status !== 0) throw new Error(result.stderr || result.stdout);
        return result.stdout.trim();
      };
      git(['init', '-q']);
      git(['add', '.']);
      git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'refresh point']);
      const hash = git(['rev-parse', 'HEAD']);
      writeFileSync(join(due, 'docs/readme/readme.yaml'), `level: writes\nrefreshedAt: "${hash}"\n`);
      git(['add', 'docs/readme/readme.yaml']);
      git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'record the refresh point']);
      writeFileSync(join(due, 'feature-catalog.yaml'), catalog.replace('status: shaped', 'status: shipped'));
      git(['add', 'feature-catalog.yaml']);
      git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'ship']);
      const built = build(due);
      expect(built.status).toBe(0);
      expect(built.stderr).toBe('');
      const html = page(due);
      expect(html).toContain('<div id="readme">');
      expect(html).toContain('1 shipped since: kept&amp;page');
      // The id is also in the page data, now that closed entries are listed; the line is not.
      expect(html.match(/<div id="readme">(.*?)<\/div>/s)[1]).not.toContain('kept&page');
      const [pathLine, line] = built.stdout.split('\n');
      expect(pathLine).toContain('index.html');
      expect(line).toContain('1 shipped since: kept&page');
      expect(line).toContain('Run /refresh-readme.');
    } finally {
      rmSync(due, { recursive: true, force: true });
    }
  });
});

describe('/refresh-board', () => {
  it('asks, when banding, whether finishing an arc under way raises the band', () => {
    const cmd = readFileSync(resolve(here, '../commands/refresh-board.md'), 'utf8');
    expect(cmd).toMatch(/epic already under way/);
    expect(cmd).toMatch(/finishing (that|the) epic/i);
  });

  it('grooms: names groom, the four findings, and that nothing is applied without a yes', () => {
    const cmd = readFileSync(resolve(here, '../commands/refresh-board.md'), 'utf8');
    expect(cmd).toMatch(/\/refresh-board groom/);
    for (const finding of ['merge:', 'conflict:', 'bundle <name>:', 'close:']) expect(cmd).toContain(finding);
    expect(cmd).toMatch(/applies none without/);
    expect(cmd).toContain('Grooming: nothing to propose.');
  });
});

describe('backlog board bundles', () => {
  const bands = `open-a:
  band: A
  value: 4
  effort: 2
  bundle: pair
open-b:
  band: B
  value: 3
  effort: 3
  bundle: pair
waiting:
  band: B
  value: 2
  effort: 2
  bundle: alone
`;
  let dir;
  let run;
  beforeAll(() => {
    dir = stage(CLOSED_CATALOG, bands);
    run = build(dir);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('gives the page each row\'s bundle name, and the template draws it as a tag', () => {
    const html = page(dir);
    const anno = grab(html, 'ANNO');
    expect(anno['open-a'].bn).toBe('pair');
    expect(anno['open-b'].bn).toBe('pair');
    expect(html).toContain("'<span class=\"tag tag-bundle\">bundle '+esc(e.bn)");
  });

  it('reports a bundle with one row left', () => {
    expect(run.stdout).toContain('bundle alone has one backlog item — remove the field:\n  - waiting\n');
    expect(run.stdout).not.toContain('bundle pair has one backlog item');
  });
});

describe('the page carries each criterion\'s test levels', () => {
  const withStage = (fn) => {
    const dir = stage(CLOSED_CATALOG, BANDS);
    try {
      return fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  // Assembled, so this file's own source holds no tag for the project's guard to read.
  const tagFile = (dir, text) => {
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src/x.test.js'), `// covers ${text}\n`);
  };
  const passed = (dir) => {
    mkdirSync(join(dir, 'docs/verification'), { recursive: true });
    writeFileSync(join(dir, 'docs/verification/README.md'), '# Manual verification\n');
    writeFileSync(join(dir, 'docs/verification/2026-12-16-done-is-done.md'), [
      '### 2026-12-16 — Done is done (visual)',
      '',
      '- **Result:** pass',
      '- **Closes:** `done` — "Done."',
      '',
    ].join('\n'));
  };

  // covers unit: board-has-no-markdown-file#4
  it('gives every entry, closed ones included, its criteria and one array of levels for each', () => withStage((dir) => {
    expect(build(dir).status).toBe(0);
    const entries = grab(page(dir), 'ENTRIES');
    const catalog = YAML.parse(CLOSED_CATALOG);
    expect(entries.length).toBe(catalog.length);
    for (const e of entries) {
      const item = catalog.find((x) => x.id === e.id);
      expect(e.ac).toEqual(item.acceptanceCriteria);
      expect(Array.isArray(e.cv)).toBe(true);
      expect(e.cv.length).toBe(e.ac.length);
      for (const levels of e.cv) expect(levels).toEqual([]);
    }
  }));

  // covers unit: board-has-no-markdown-file#4
  it('names the level of a covers tag in a test file', () => withStage((dir) => {
    tagFile(dir, `${'unit'}: open-a#1`);
    expect(build(dir).status).toBe(0);
    const byId = Object.fromEntries(grab(page(dir), 'ENTRIES').map((e) => [e.id, e]));
    expect(byId['open-a'].cv).toEqual([['unit']]);
    expect(byId.done.cv).toEqual([[]]);
  }));

  // covers unit: board-has-no-markdown-file#4
  // covers unit: verification-log-entries-do-not-collide#2
  it('names by hand for a passed entry in docs/verification/, on a closed item too', () => withStage((dir) => {
    passed(dir);
    tagFile(dir, `${'unit'}: done#1`);
    expect(build(dir).status).toBe(0);
    const byId = Object.fromEntries(grab(page(dir), 'ENTRIES').map((e) => [e.id, e]));
    expect(byId.done.cl).toEqual({ k: 'shipped' });
    expect(byId.done.cv).toEqual([['unit', 'by hand']]);
  }));

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('stops counting a passed check by hand once a file behind its screen changes', () => withStage((dir) => {
    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com',
    };
    const git = (...args) => {
      const r = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
      if (r.status !== 0) throw new Error(r.stderr);
    };
    const commitAll = () => {
      git('add', '-A');
      git('commit', '-q', '--no-verify', '-m', 'x');
    };
    mkdirSync(join(dir, 'docs/playbooks'), { recursive: true });
    writeFileSync(join(dir, 'docs/playbooks/test-coverage.yaml'), [
      'screens:',
      '  - id: done-page',
      '    sources: [src/done/]',
      '    journeys: [{ journey: read it, manual: by eye }]',
      '',
    ].join('\n'));
    mkdirSync(join(dir, 'src/done'), { recursive: true });
    writeFileSync(join(dir, 'src/done/page.ts'), 'one\n');
    mkdirSync(join(dir, 'docs/verification'), { recursive: true });
    writeFileSync(join(dir, 'docs/verification/2026-12-16-done-is-done.md'), [
      '### 2026-12-16 — Done is done (visual)',
      '',
      '- **Screens:** `done-page`',
      '- **Result:** pass',
      '- **Closes:** `done` — "Done."',
      '',
    ].join('\n'));
    git('init', '-q', '-b', 'main');
    commitAll();
    const done = () => grab(page(dir), 'ENTRIES').find((e) => e.id === 'done').cv;
    expect(build(dir).status).toBe(0);
    expect(done()).toEqual([['by hand']]);
    writeFileSync(join(dir, 'src/other.ts'), 'one\n');
    commitAll();
    expect(build(dir).status).toBe(0);
    expect(done()).toEqual([['by hand']]);
    writeFileSync(join(dir, 'src/done/page.ts'), 'two\n');
    commitAll();
    expect(build(dir).status).toBe(0);
    expect(done()).toEqual([[]]);
  }));

  // covers unit: board-has-no-markdown-file#4
  it('gives the page the three figures coverageFacts gives', () => withStage((dir) => {
    passed(dir);
    tagFile(dir, `${'unit'}: open-a#1`);
    expect(build(dir).status).toBe(0);
    const catalog = YAML.parse(CLOSED_CATALOG);
    const facts = coverageFacts({
      catalog,
      tags: scanTags(dir),
      manual: manualCovers(verificationText(dir), catalog),
    });
    const shown = grab(page(dir), 'COVERAGE');
    expect(shown).toEqual({ covered: facts.covered, criteria: facts.criteria, gaps: facts.gaps });
    expect(shown).toEqual({ covered: 1, criteria: 1, gaps: 0 });
  }));

  // covers unit: board-has-no-markdown-file#4
  it('draws a criterion nothing covers as a gap on a building or shipped item, and as a dash otherwise', () => {
    const template = readFileSync(resolve(shipped, '../templates/backlog-board.html'), 'utf8');
    expect(template).toContain('const COVERAGE = __COVERAGE__;');
    expect(template).toMatch(/function noneMark\(e\)\{[^}]*"gap"[^}]*"—"/);
  });
});

describe('the board splits new work from legacy, and links to the testing page', () => {
  const GIT_ENV = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  const git = (dir, args) => {
    const r = spawnSync('git', args, { cwd: dir, env: GIT_ENV, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
  };
  const commitAll = (dir, message) => {
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '--no-verify', '-m', message]);
  };
  // Assembled, so this file's own source holds no tag for the project's guard to read.
  const tagLine = (refs) => `// cov${'ers'} unit: ${refs}\n`;

  // covers integration: covers-tags-count-in-a-projects-own-tooling-folder#1
  it('counts a tag in a hidden folder only once the project names the folder', () => {
    const dir = stage(CLOSED_CATALOG, BANDS);
    try {
      git(dir, ['init', '-q', '-b', 'main']);
      commitAll(dir, 'start');
      mkdirSync(join(dir, '.checks'));
      writeFileSync(join(dir, '.checks/a.test.js'), tagLine('done#1'));
      commitAll(dir, 'a tag nobody reads');
      expect(build(dir).status).toBe(0);
      expect(grab(page(dir), 'COVERAGE').covered).toBe(0);
      writeFileSync(join(dir, '.tropis/project.json'), '{ "tagFolders": [".checks"] }\n');
      commitAll(dir, 'the folder is named');
      expect(build(dir).status).toBe(0);
      expect(grab(page(dir), 'COVERAGE').covered).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // covers integration: criteria-gaps-split-new-from-legacy#2, criteria-gaps-split-new-from-legacy#3
  it('counts an item shipped before the first tag as legacy, and its tagged criterion as covered', () => {
    const dir = stage(CLOSED_CATALOG, BANDS);
    try {
      git(dir, ['init', '-q', '-b', 'main']);
      commitAll(dir, 'start');
      mkdirSync(join(dir, 'src'), { recursive: true });
      writeFileSync(join(dir, 'src/a.test.js'), tagLine('open-a#1'));
      commitAll(dir, 'first tag');
      expect(build(dir).status).toBe(0);
      let html = page(dir);
      const split = grab(html, 'SPLIT');
      expect(split.legacy.criteria).toBeGreaterThan(0);
      expect(split.legacy.covered).toBe(0);
      expect(split.newWork).toEqual({ criteria: 0, covered: 0, gaps: 0 });
      const done = grab(html, 'ENTRIES').find((e) => e.id === 'done');
      expect(done.lg).toBe(true);
      writeFileSync(join(dir, 'src/b.test.js'), tagLine('done#1'));
      commitAll(dir, 'legacy tagged');
      expect(build(dir).status).toBe(0);
      html = page(dir);
      expect(grab(html, 'SPLIT').legacy.covered).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // covers unit: criteria-gaps-split-new-from-legacy#2
  it('says why legacy cannot be told outside git, and the template draws both lines', () => {
    const dir = stage(CLOSED_CATALOG, BANDS);
    try {
      expect(build(dir).status).toBe(0);
      expect(grab(page(dir), 'SPLIT')).toEqual({ unknown: 'Legacy cannot be told: not a git checkout.' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const template = readFileSync(resolve(shipped, '../templates/backlog-board.html'), 'utf8');
    expect(template).toContain("'New work: <b>'+SPLIT.newWork.covered+'</b> of <b>'+SPLIT.newWork.criteria+'</b> criteria covered");
    expect(template).toContain("' owed &middot; Legacy: <b>'+SPLIT.legacy.covered+'</b> of <b>'+SPLIT.legacy.criteria+'</b> covered'");
    expect(template).toMatch(/function noneMark\(e\)\{ return e\.lg \? "legacy"/);
  });

  // covers unit: testing-page-shows-all-of-testing#6
  it('links to the testing page', () => {
    const template = readFileSync(resolve(shipped, '../templates/backlog-board.html'), 'utf8');
    expect(template).toContain('<a href="../testing/index.html" title="Build it with npm --prefix .tropis run testing">Testing</a>');
  });
});

describe('a criterion that says why it is not tested', () => {
  const UNTESTED_CATALOG = CATALOG.replace(`  acceptanceCriteria:
    - Done.
`, `  acceptanceCriteria:
    - Done.
    - Said only in the notes.
  untested:
    2: Only the release notes <say> it.
`);
  const template = () => readFileSync(resolve(shipped, '../templates/backlog-board.html'), 'utf8');
  // One top-level function of the template, by its braces.
  const fnSource = (text, name) => {
    const start = text.indexOf(`function ${name}(`);
    let depth = 0;
    for (let i = text.indexOf('{', start); i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      if (text[i] === '}') depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
    throw new Error(`no ${name}`);
  };
  const drawn = () => {
    const text = template();
    const esc = text.split('\n').find((l) => l.startsWith('const esc = '));
    const src = [esc, ...['noneMark', 'criteriaList', 'untestedCount'].map((n) => fnSource(text, n))].join('\n');
    // eslint-disable-next-line no-new-func
    return new Function(`${src}\nreturn { criteriaList, untestedCount };`)();
  };

  // covers unit: item-ships-only-with-every-criterion-covered#2
  it('gives the entry its reasons and leaves the criterion out of the gaps', () => {
    const dir = stage(UNTESTED_CATALOG, BANDS);
    try {
      expect(build(dir).status).toBe(0);
      const html = page(dir);
      const done = grab(html, 'ENTRIES').find((e) => e.id === 'done');
      expect(done.ut).toEqual([null, 'Only the release notes <say> it.']);
      expect(done.cv).toEqual([[], []]);
      expect(grab(html, 'ENTRIES').find((e) => e.id === 'open-a').ut).toBeUndefined();
      expect(grab(html, 'COVERAGE')).toEqual({ covered: 0, criteria: 2, gaps: 1 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // covers unit: item-ships-only-with-every-criterion-covered#2
  it('draws it as untested with its reason, and counts it apart from gaps', () => {
    const { criteriaList, untestedCount } = drawn();
    const html = criteriaList({
      cl: { k: 'shipped' }, ac: ['Done.', 'Said only in the notes.', 'Tested.'], cv: [[], [], ['unit']],
      ut: [null, 'Only the release notes <say> it.', null],
    });
    expect(html).toBe('<ol class="acs"><li>Done.<span class="lv lv-gap">gap</span></li>'
      + '<li>Said only in the notes.<span class="lv lv-none">untested</span> <span class="lv-why">Only the release notes &lt;say&gt; it.</span></li>'
      + '<li>Tested.<span class="lv">unit</span></li></ol>');
    expect(untestedCount({ criteria: 5, covered: 2, gaps: 1 })).toBe(' &middot; <b>2</b> untested by choice');
    expect(untestedCount({ criteria: 3, covered: 2, gaps: 1 })).toBe('');
    expect(template()).toContain("criteria covered'+untestedCount(SPLIT.newWork)+' &middot; <b>'+SPLIT.newWork.gaps");
    expect(template()).toContain("criteria covered'+untestedCount(COVERAGE)+' &middot; <b>'+COVERAGE.gaps");
  });
});

describe('the build writes the page alone', () => {
  const pagePath = (dir) => join(dir, 'docs/backlog-board/index.html');
  const filePath = (dir) => join(dir, 'docs/backlog-board/BOARD.md');

  // covers unit: board-has-no-markdown-file#1
  it.each([['no flag', []], ['--page-only', ['--page-only']], ['--file-only', ['--file-only']]])(
    'writes the page and no Markdown board with %s, and still reports the bands',
    (_label, args) => {
      const dir = stage(CATALOG, BANDS);
      try {
        const run = build(dir, args);
        expect(run.status).toBe(0);
        expect(run.stderr).toBe('');
        expect(existsSync(pagePath(dir))).toBe(true);
        expect(existsSync(filePath(dir))).toBe(false);
        expect(run.stdout.split('\n')[0]).toBe(pagePath(dir));
        expect(run.stdout).not.toContain('BOARD.md');
        expect(run.stdout).toContain('Open it in a browser.');
        expect(run.stdout).toContain('- open-b');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});

describe('nothing the framework ships names the Markdown board', () => {
  const src = resolve(here, '..');
  // The decision record keeps its history; the update deletes the file and the install
  // names the line a project added by hand, so those two may name it.
  const allowed = new Set(['framework/DECISIONS.md', 'scripts/take-version.mjs', 'scripts/install-board-hooks.mjs']);
  const files = (rel) => {
    const at = join(src, rel);
    if (!existsSync(at)) return [];
    return readdirSync(at, { withFileTypes: true }).flatMap((d) => {
      const child = `${rel}/${d.name}`;
      if (d.isDirectory()) return files(child);
      return d.isFile() ? [child] : [];
    });
  };

  // covers unit: board-has-no-markdown-file#2
  it('in rules, commands, templates, the user pages, the framework documents, the scripts, the README or bootstrap.md', () => {
    const scanned = [
      ...['rules', 'commands', 'templates', 'docs/user', 'framework', 'scripts'].flatMap(files),
      ...['README.md', 'bootstrap.md'].filter((f) => existsSync(join(src, f))),
    ];
    expect(scanned).toContain('scripts/build-backlog-board.mjs');
    const naming = scanned
      .filter((f) => !allowed.has(f))
      .filter((f) => readFileSync(join(src, f), 'utf8').includes('BOARD.md'));
    expect(naming).toEqual([]);
  });

  // covers unit: board-has-no-markdown-file#3
  it('and the README no longer says a board is kept in the repository by every commit', () => {
    const readme = readFileSync(join(src, 'README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(readme).not.toContain('kept in the repository by every commit');
  });
});

describe('the board built from what origin holds', () => {
  const entryFor = (id) => `- id: ${id}
  title: ${id}
  status: idea
  type: feature
  layer: product
  value: Only one place has it.
  acceptanceCriteria: []
  modules: []
  refs: []
`;
  const pagePath = (dir) => join(dir, 'docs/backlog-board/index.html');
  const run = (cwd, args) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr || result.stdout);
    return result.stdout.trim();
  };
  const commitAs = ['-c', 'user.email=t@example.com', '-c', 'user.name=t', '-c', 'commit.gpgsign=false'];
  const ids = (dir) => grab(page(dir), 'ENTRIES').map((e) => e.id);

  // A checkout whose origin's main branch has an entry only it holds, and whose working
  // tree has an uncommitted entry only it holds. `queueSteps` puts that many commits, each
  // adding an entry, on origin's tropis/paperwork.
  function withOrigin(queueSteps, fn) {
    const dir = stage(CATALOG, BANDS);
    const bare = mkdtempSync(join(tmpdir(), 'backlog-board-origin-'));
    try {
      run(bare, ['init', '-q', '--bare', '-b', 'main']);
      run(dir, ['init', '-q', '-b', 'main']);
      run(dir, ['remote', 'add', 'origin', bare]);
      writeFileSync(join(dir, 'feature-catalog.yaml'), CATALOG + entryFor('only-on-main'));
      run(dir, ['add', 'feature-catalog.yaml', 'docs/backlog-board/bands.yaml']);
      run(dir, [...commitAs, 'commit', '-qm', 'main']);
      run(dir, ['push', '-q', 'origin', 'main']);
      let catalog = CATALOG + entryFor('only-on-main');
      for (let i = 1; i <= queueSteps; i += 1) {
        catalog += entryFor(`queued-${i}`);
        writeFileSync(join(dir, 'feature-catalog.yaml'), catalog);
        run(dir, ['add', 'feature-catalog.yaml']);
        run(dir, [...commitAs, 'commit', '-qm', `queued step ${i}`]);
      }
      if (queueSteps) run(dir, ['push', '-q', 'origin', 'HEAD:refs/heads/tropis/paperwork']);
      run(dir, ['reset', '-q', '--hard', 'origin/main']);
      writeFileSync(join(dir, 'feature-catalog.yaml'), CATALOG + entryFor('only-in-checkout'));
      return fn(dir, bare);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      rmSync(bare, { recursive: true, force: true });
    }
  }
  const shortMain = (bare) => run(bare, ['rev-parse', '--short', 'refs/heads/main']);
  const shortQueue = (bare) => run(bare, ['rev-parse', '--short', 'refs/heads/tropis/paperwork']);

  // covers unit: board-shows-what-main-holds#1
  it('--from main builds from origin\'s main branch, not the checkout, and says so with the commit', () => withOrigin(0, (dir, bare) => {
    const built = build(dir, ['--from', 'main']);
    expect(built.stderr).toBe('');
    expect(built.status).toBe(0);
    expect(ids(dir)).toContain('only-on-main');
    expect(ids(dir)).not.toContain('only-in-checkout');
    expect(page(dir)).toContain(`Built from origin's main branch at ${shortMain(bare)}.`);
    expect(built.stdout).toContain(`Built from origin's main branch at ${shortMain(bare)}.`);
  }));

  // spawnSync keeps 1 MiB of a child's output unless told otherwise, and a real backlog
  // grows past that.
  // covers unit: board-shows-what-main-holds#1
  it('--from main reads a backlog larger than one mebibyte', () => withOrigin(0, (dir) => {
    const padding = `# ${'x'.repeat(98)}\n`.repeat(12000);
    writeFileSync(join(dir, 'feature-catalog.yaml'), CATALOG + entryFor('only-on-main') + padding);
    run(dir, ['add', 'feature-catalog.yaml']);
    run(dir, [...commitAs, 'commit', '-qm', 'a large backlog']);
    run(dir, ['push', '-q', 'origin', 'main']);
    const built = build(dir, ['--from', 'main']);
    expect(built.stderr).toBe('');
    expect(built.status).toBe(0);
    expect(ids(dir)).toContain('only-on-main');
  }));

  // covers unit: board-shows-what-main-holds#2
  it('--from queue builds from the paperwork queue and counts its waiting steps', () => withOrigin(2, (dir, bare) => {
    const built = build(dir, ['--from', 'queue']);
    expect(built.stderr).toBe('');
    expect(built.status).toBe(0);
    expect(ids(dir)).toEqual(expect.arrayContaining(['only-on-main', 'queued-1', 'queued-2']));
    expect(ids(dir)).not.toContain('only-in-checkout');
    expect(page(dir)).toContain(
      `Built from the paperwork queue at ${shortQueue(bare)}: the main branch and 2 waiting steps.`,
    );
  }));

  // covers unit: board-shows-what-main-holds#2
  it('--from queue says one waiting step in the singular', () => withOrigin(1, (dir) => {
    expect(build(dir, ['--from', 'queue']).status).toBe(0);
    expect(page(dir)).toContain(': the main branch and 1 waiting step.');
  }));

  // covers unit: board-shows-what-main-holds#2
  it('--from queue with no queue on origin builds from the main branch and says the queue is empty', () => withOrigin(0, (dir, bare) => {
    const built = build(dir, ['--from', 'queue']);
    expect(built.stderr).toBe('');
    expect(built.status).toBe(0);
    expect(ids(dir)).toContain('only-on-main');
    expect(ids(dir)).not.toContain('only-in-checkout');
    expect(page(dir)).toContain(`Built from origin's main branch at ${shortMain(bare)}: the paperwork queue is empty.`);
  }));

  // covers unit: board-shows-what-main-holds#3
  it('without --from builds from the checkout and names no source', () => withOrigin(0, (dir) => {
    const built = build(dir);
    expect(built.stderr).toBe('');
    expect(built.status).toBe(0);
    expect(ids(dir)).toContain('only-in-checkout');
    expect(ids(dir)).not.toContain('only-on-main');
    expect(page(dir)).not.toContain('Built from');
    expect(page(dir)).toContain('<div id="source"></div>');
    expect(built.stdout).not.toContain('Built from');
  }));

  // covers unit: board-shows-what-main-holds#3
  it('the hooks still build without --from', () => {
    const hooks = readFileSync(resolve(shipped, 'install-board-hooks.mjs'), 'utf8');
    expect(hooks).toContain('build-backlog-board.mjs');
    expect(hooks).not.toContain('--from');
  });

  // covers unit: board-shows-what-main-holds#4
  it('--from with --stamp is refused and leaves the bands file byte for byte', () => withOrigin(0, (dir) => {
    const bandsFile = join(dir, 'docs/backlog-board/bands.yaml');
    const before = readFileSync(bandsFile);
    const built = build(dir, ['--from', 'main', '--stamp']);
    expect(built.status).toBe(1);
    expect(built.stderr).toContain("--stamp edits this checkout's bands file; run it without --from");
    expect(built.stdout).toBe('');
    expect(readFileSync(bandsFile).equals(before)).toBe(true);
    expect(existsSync(pagePath(dir))).toBe(false);
  }));

  // covers unit: board-shows-what-main-holds#4
  it.each([['an unknown value', ['--from', 'nightly']], ['no value', ['--from']]])(
    '--from with %s is refused and writes nothing',
    (_label, args) => withOrigin(0, (dir) => {
      const built = build(dir, args);
      expect(built.status).toBe(1);
      expect(built.stderr).toContain('--from takes main or queue');
      expect(existsSync(pagePath(dir))).toBe(false);
    }),
  );

  // covers unit: board-shows-what-main-holds#4
  it.each([['main'], ['queue']])('--from %s exits 2 and writes no page when origin cannot be fetched', (from) => withOrigin(0, (dir, bare) => {
    run(dir, ['remote', 'set-url', 'origin', join(bare, 'not-there')]);
    const built = build(dir, ['--from', from]);
    expect(built.status).toBe(2);
    expect(built.stderr).toMatch(/^Could not fetch origin: .+\. Built nothing\.\n$/);
    expect(existsSync(pagePath(dir))).toBe(false);
  }));

  // covers unit: board-shows-what-main-holds#5
  it('/refresh-board builds with --from queue to look, and bands in a worktree started from the queue', () => {
    const cmd = readFileSync(resolve(here, '../commands/refresh-board.md'), 'utf8').replace(/\s+/g, ' ');
    expect(cmd).toContain('npm --prefix .tropis run board -- --from queue');
    expect(cmd).toMatch(/asks only to see the board/);
    expect(cmd).toContain('origin/tropis/paperwork');
    expect(cmd).toMatch(/paperwork worktree/);
  });
});
