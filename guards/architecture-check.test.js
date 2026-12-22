// Level: unit
/**
 * The architecture page, case by case: the shipped script's pure findings on invented
 * pages, the template and the generator skeleton a project starts from, a whole project
 * set up from them in a temporary folder, and the rule and the setup and update steps
 * that put the page in front of a session. Checks the source in this repository.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DIAGRAM_INIT,
  PALETTE,
  areaFindings,
  decisionIds,
  diagramFindings,
  pageFindings,
  parseRegions,
  proseFindings,
  regionFindings,
  replaceRegions,
  writePage,
} from '../scripts/architecture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const source = (path) => resolve(here, '..', path);
const read = (path) => readFileSync(source(path), 'utf8');

const REGIONS = ['modules', 'permissions', 'storage', 'interfaces', 'outside-apis', 'libraries', 'source-units', 'workflows'];
const region = (name, ...inner) => [`<!-- generated: ${name} begin -->`, ...inner, `<!-- generated: ${name} end -->`].join('\n');
const nothing = { exists: () => false, decisions: new Set() };
const style = (p) => `fill:${p.fill},stroke:${p.stroke},color:${p.color}`;
const diagram = (...lines) => ['```mermaid', ...lines, '```'].join('\n');
const classDefUi = `  classDef ui ${style(PALETTE[0])}`;
const ok = (...lines) => diagram(DIAGRAM_INIT, 'flowchart LR', classDefUi, ...lines, '  class a,b,c ui');
const noClass = (id) => `diagram at line 1: node "${id}" has no class, so it is not coloured by its layer`;

describe('parseRegions', () => {
  it('finds each named region and the lines between its markers', () => {
    const text = ['# Page', region('modules', '| a |'), 'prose', region('workflows')].join('\n');
    const { regions, errors } = parseRegions(text);
    expect(errors).toEqual([]);
    expect(regions.map((r) => [r.name, r.inner])).toEqual([['modules', '| a |'], ['workflows', '']]);
  });

  it('reads no marker inside a fenced code block', () => {
    const text = ['```html', '<!-- generated: modules begin -->', '```', region('workflows')].join('\n');
    const { regions, errors } = parseRegions(text);
    expect(errors).toEqual([]);
    expect(regions.map((r) => r.name)).toEqual(['workflows']);
  });

  it('reports a marker without its pair and a name used twice', () => {
    expect(parseRegions('<!-- generated: modules begin -->\ntext').errors)
      .toEqual(['region "modules" (line 1) has no end marker']);
    expect(parseRegions('text\n<!-- generated: modules end -->').errors)
      .toEqual(['line 2 ends region "modules", which is not open']);
    expect(parseRegions([region('modules'), region('modules')].join('\n')).errors)
      .toEqual(['region "modules" appears more than once']);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#2
  it('reads a shorter fence inside a longer one as content, not as its end', () => {
    const text = ['````md', '```', '<!-- generated: modules begin -->', '```', '````', region('workflows')].join('\n');
    const { regions, errors } = parseRegions(text);
    expect(errors).toEqual([]);
    expect(regions.map((r) => r.name)).toEqual(['workflows']);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#2
  it('does not close a tilde fence on a backtick fence', () => {
    const text = ['~~~', '<!-- generated: modules begin -->', '```', '<!-- generated: modules end -->', '~~~', region('workflows')].join('\n');
    const { regions, errors } = parseRegions(text);
    expect(errors).toEqual([]);
    expect(regions.map((r) => r.name)).toEqual(['workflows']);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#3
  it('reports a code block never closed that hides region markers, with its line', () => {
    const { regions, errors } = parseRegions(['# Page', '```js', 'code', region('modules')].join('\n'));
    expect(regions).toEqual([]);
    expect(errors).toEqual(['the code block opened at line 2 is never closed, so the region markers after it are read as code']);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#3
  it('says nothing of a code block never closed that hides no marker', () => {
    expect(parseRegions(['# Page', '```', 'code'].join('\n')).errors).toEqual([]);
  });
});

describe('replaceRegions', () => {
  const page = ['# Page', 'prose stays', region('modules', 'old'), 'more prose', region('libraries')].join('\n');

  it('rewrites every region and leaves the prose and markers alone', () => {
    const { text, errors } = replaceRegions(page, { modules: 'new\n\n', libraries: '| x |\n| y |' });
    expect(errors).toEqual([]);
    expect(text).toBe(['# Page', 'prose stays', region('modules', 'new'), 'more prose', region('libraries', '| x |', '| y |')].join('\n'));
    expect(replaceRegions(text, { modules: 'new', libraries: '| x |\n| y |' }).text).toBe(text);
  });

  it('refuses, changing nothing, a region with no renderer and a renderer with no region', () => {
    const { text, errors } = replaceRegions(page, { modules: 'new', storage: 'x' });
    expect(text).toBe(page);
    expect(errors).toEqual([
      'region "libraries" has no renderer: render() in pipeline/architecture.mjs returns no "libraries"',
      'render() returns "storage", which has no region on the page',
    ]);
  });
});

describe('regionFindings', () => {
  // covers unit: architecture-page-stays-true#3
  it('names a region that differs from a fresh render, and nothing once it is rewritten', () => {
    const page = region('modules', '| old |');
    expect(regionFindings(page, { modules: '| new |' })).toEqual([
      'region "modules" differs from a fresh render: run npm --prefix .tropis run architecture and commit docs/architecture.md',
    ]);
    const fresh = replaceRegions(page, { modules: '| new |' }).text;
    expect(regionFindings(fresh, { modules: '| new |' })).toEqual([]);
  });
});

describe('proseFindings', () => {
  // covers unit: architecture-page-stays-true#3
  it('names a path in backticks that does not exist, and passes one that does', () => {
    const text = 'Screens live in `src/ui/` and the store in `src/store.ts`.';
    const exists = (p) => p === 'src/ui';
    expect(proseFindings(text, { ...nothing, exists })).toEqual([
      'line 1 names `src/store.ts`, which does not exist; a name that is not a path in the repository goes without backticks',
    ]);
    expect(proseFindings('See `src/ui/README.md#layers`.', { ...nothing, exists: (p) => p === 'src/ui/README.md' })).toEqual([]);
  });

  it('leaves alone commands, globs, placeholders, code blocks and generated regions', () => {
    const text = [
      'Run `npm --prefix .tropis run architecture`; tests match `src/**/*.test.ts`; see `<folder>/`.',
      '```',
      'cat `missing/in-a-block.md`',
      '```',
      region('modules', '| `missing/in-a-region.ts` |'),
      'The word `render` and the flag `--fix` are not paths.',
    ].join('\n');
    expect(proseFindings(text, nothing)).toEqual([]);
  });

  // covers unit: architecture-page-stays-true#3
  it('names a decision the records do not hold, for a prefix the records use', () => {
    const decisions = decisionIds(['## D-1: storage per tenant\n### D-2 one region\n']);
    expect([...decisions]).toEqual(['D-1', 'D-2']);
    const text = 'Storage is per tenant (D-1, D-7); UTF-8 and ISO-8601 are not decisions.';
    expect(proseFindings(text, { ...nothing, decisions })).toEqual(['line 1 names decision D-7, which no decision record holds']);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#5
  it('reads nothing inside an HTML comment, on one line or across lines, and reads the text beside one', () => {
    const world = { exists: () => false, decisions: decisionIds(['## D-1: x\n']) };
    expect(proseFindings('Kept per tenant <!-- see D-3 and `missing/a.md` --> (D-1).', world)).toEqual([]);
    expect(proseFindings(['<!--', 'see D-7 in `missing/b.md`', '-->'].join('\n'), world)).toEqual([]);
    expect(proseFindings('<!-- note --> see D-9', world)).toEqual(['line 1 names decision D-9, which no decision record holds']);
  });
});

describe('diagramFindings', () => {
  const [blue, green] = PALETTE;

  // covers unit: architecture-page-stays-true#5
  it('passes a flowchart with SVG labels whose every node has a class from the palette', () => {
    const text = diagram(
      DIAGRAM_INIT,
      'flowchart LR',
      `  classDef ui ${style(blue)}`,
      `  classDef data ${style(green)}`,
      '  a["Screen"]:::ui -->|saves| b[("Store")]',
      '  a -- reads --> c{{"Cache"}}',
      '  class b,c data',
    );
    expect(diagramFindings(text)).toEqual([]);
  });

  // covers unit: architecture-page-stays-true#5
  it('names HTML labels, colours off the palette, a node with no class and a class with two looks', () => {
    const first = diagram('flowchart LR', '  classDef ui fill:#ffffff,stroke:#000000,color:#000000', '  a[A]:::ui --> b[B]');
    const second = diagram(DIAGRAM_INIT, 'flowchart LR', `  classDef ui ${style(blue)}`, '  c[C]:::ui --> d[D]:::gone');
    expect(diagramFindings(`${first}\n\n${second}`)).toEqual([
      `diagram at line 1 does not start with ${DIAGRAM_INIT}, so its labels are HTML, which GitHub can cut off`,
      'diagram at line 1: class "ui" is not coloured from the shared palette (fill, stroke and color of one PALETTE entry)',
      'diagram at line 1: node "b" has no class, so it is not coloured by its layer',
      'diagram at line 7: class "ui" has other colours than in an earlier diagram',
      'diagram at line 7: class "gone" is used and not defined by a classDef in this diagram',
    ]);
  });

  it('passes comments, quoted labels holding brackets, and hyphenated ids', () => {
    const text = diagram(
      DIAGRAM_INIT,
      'flowchart LR',
      '  %% the storage layer',
      `  classDef ui ${style(blue)}`,
      '  a["Save (draft)"]:::ui --> b["List [all]"]:::ui',
      '  web-app["Web"]:::ui-->a',
      '  step-2["Next"] --> a',
      '  class step-2 ui',
    );
    expect(diagramFindings(text)).toEqual([]);
  });

  it('names an init line with one key, front matter, and a node styled off the palette', () => {
    const oneKey = diagram('%%{init: {"htmlLabels": false}}%%', 'flowchart LR', `  classDef ui ${style(blue)}`, '  a[A]:::ui');
    expect(diagramFindings(oneKey)).toEqual([
      `diagram at line 1 does not start with ${DIAGRAM_INIT}, so its labels are HTML, which GitHub can cut off`,
    ]);
    const front = diagram('---', 'title: Layers', '---', DIAGRAM_INIT, 'flowchart LR', `  classDef ui ${style(blue)}`, '  a[A]:::ui', '  style a fill:#ff0000,stroke:#000000,color:#000000');
    expect(diagramFindings(front)).toEqual([
      `diagram at line 1 opens with front matter; configure it with ${DIAGRAM_INIT} on its first line instead, so it is checked`,
      'diagram at line 1: node "a" is styled off the shared palette; give it a class instead',
    ]);
  });

  it('leaves diagrams other than flowcharts alone', () => {
    expect(diagramFindings(diagram('sequenceDiagram', '  A->>B: call'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no node in link text without spaces or in open links with text', () => {
    expect(diagramFindings(ok('  a -.reads.-> b', '  a --text--> b', '  a ==text==> b', '  a -- text --- b', '  a -. text .- b', '  a == text === b'))).toEqual([]);
    expect(diagramFindings(diagram(DIAGRAM_INIT, 'flowchart LR', classDefUi, '  a:::ui -.reads.-> d'))).toEqual([noClass('d')]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no link in a label whose own dashes or equals signs touch its words', () => {
    expect(diagramFindings(ok('  a[pre--post] --> b', '  c(x==y) --> b'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no node in a circle or cross end on either side', () => {
    expect(diagramFindings(ok('  a o--o b', '  a x--x b', '  a x-.-x b', '  a o==o b'))).toEqual([]);
    expect(diagramFindings(diagram(DIAGRAM_INIT, 'flowchart LR', classDefUi, '  ao--ob', '  class ao ui'))).toEqual([noClass('b')]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no node in an edge id', () => {
    expect(diagramFindings(ok('  a e1@--> b', '  a e2@-- text --> b'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads a subgraph id used as a link end as no node, and a subgraph title as none', () => {
    expect(diagramFindings(ok('  subgraph s1 [Store]', '    c', '  end', '  s1 --> a', '  b --> s1'))).toEqual([]);
    expect(diagramFindings(ok('  subgraph "Store"', '    c', '  end', '  Store --> a'))).toEqual([noClass('Store')]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no node in shape data over several lines', () => {
    expect(diagramFindings(ok('  a@{', '    shape: rect', '    label: "Store"', '  }', '  a --> b'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no node in shape data on one line', () => {
    expect(diagramFindings(ok('  a@{ shape: lean-r, label: "x" } --> b'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('reads no node in accessibility title and description lines', () => {
    expect(diagramFindings(ok('  accTitle: Layers', '  accDescr: How it is built', '  accDescr {', '    two lines', '    of words', '  }', '  a --> b'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#1
  it('still passes the link forms it already read', () => {
    expect(diagramFindings(ok(
      '  a --o b', '  a --x b', '  a ---o b', '  a <--> b', '  a <-.-> b', '  a <==> b', '  a ~~~ b',
      '  a ----> b', '  a -..-> b', '  a ===> b', '  a --> b & c', '  a -->|x| b;', '  a -- x --> b -- y --> c',
    ))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#4
  it('leaves front matter alone on a diagram other than a flowchart', () => {
    expect(diagramFindings(diagram('---', 'title: Calls', '---', 'sequenceDiagram', '  A->>B: call'))).toEqual([]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#5
  it('names a style line that names several nodes', () => {
    expect(diagramFindings(ok('  style a,b fill:#ff0000'))).toEqual([
      'diagram at line 1: style names "a,b", which Mermaid draws as one new node by that name; give each node a class instead',
    ]);
  });

  // covers unit: architecture-checks-read-every-mermaid-form#2
  it('checks a Mermaid block in a tilde fence and in a longer backtick fence', () => {
    const expected = [
      `diagram at line 1 does not start with ${DIAGRAM_INIT}, so its labels are HTML, which GitHub can cut off`,
      noClass('a'),
      noClass('b'),
    ];
    expect(diagramFindings(['~~~mermaid', 'flowchart LR', '  a --> b', '~~~'].join('\n'))).toEqual(expected);
    expect(diagramFindings(['````mermaid', 'flowchart LR', '  a --> b', '```', '````'].join('\n'))).toEqual(expected);
  });
});

describe('areaFindings', () => {
  // covers unit: architecture-page-stays-true#4
  it('names the page, the generator or a source glob the architecture area leaves out', () => {
    expect(areaFindings({}, [])).toEqual(['.claude/rule-areas.json has no "architecture" area, so the architecture rule reaches nobody']);
    expect(areaFindings({ architecture: ['docs/architecture.md', 'pipeline/architecture.mjs'] }, ['src/**']))
      .toEqual(['the "architecture" area in .claude/rule-areas.json leaves out src/**']);
  });
});

describe('the architecture page template', () => {
  const template = read('templates/architecture.md');

  // covers unit: architecture-page-stays-true#1
  it('has prose sections for what lasts, then one generated region per kind of thing that exists, in order', () => {
    const headings = [...template.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    expect(headings).toEqual(['Layers', 'Main flows', 'Who it calls the platform as', 'From a commit to a running site', 'Decisions', 'What exists']);
    const { regions, errors } = parseRegions(template);
    expect(errors).toEqual([]);
    expect(regions.map((r) => r.name)).toEqual(REGIONS);
    expect(template.indexOf('## What exists')).toBeLessThan(template.indexOf('<!-- generated: modules begin -->'));
  });

  // covers unit: architecture-page-stays-true#5
  it('draws its diagram as every page must, and lists the palette the script checks', () => {
    expect(template).toContain(DIAGRAM_INIT);
    expect(diagramFindings(template)).toEqual([]);
    for (const p of PALETTE) expect(template).toContain(style(p));
  });

  // covers unit: architecture-page-stays-true#6
  it('says the page stays out of the published user documentation', () => {
    expect(template).toMatch(/Never move it into docs\/user\/, which is\s+published/);
  });
});

describe('a project set up with the template and the skeleton', () => {
  let root;
  const areas = (extra = []) => JSON.stringify({ architecture: ['docs/architecture.md', 'pipeline/architecture.mjs', 'package.json', '.github/workflows/**', ...extra] });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'architecture-'));
    mkdirSync(join(root, 'docs'), { recursive: true });
    mkdirSync(join(root, 'pipeline'));
    mkdirSync(join(root, '.claude'));
    mkdirSync(join(root, '.github/workflows'), { recursive: true });
    cpSync(source('templates/architecture-generator.mjs'), join(root, 'pipeline/architecture.mjs'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { zeta: '^1.0.0', alpha: '2.1.0' } }));
    writeFileSync(join(root, '.github/workflows/ci.yml'), 'name: CI\non: push\n');
    writeFileSync(join(root, '.claude/rule-areas.json'), areas());
    // The template's prose is filled at setup; this page keeps only its regions.
    const { regions } = parseRegions(read('templates/architecture.md'));
    writeFileSync(join(root, 'docs/architecture.md'), ['# Architecture', 'Built by `pipeline/architecture.mjs`.', ...regions.map((r) => region(r.name))].join('\n\n'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  // covers unit: architecture-page-stays-true#2, architecture-page-stays-true#3
  it('writes every region from the code with one command, and the checks fail once the code moves on', async () => {
    expect((await pageFindings(root)).some((f) => f.startsWith('region "libraries" differs'))).toBe(true);
    expect((await writePage(root)).errors).toEqual([]);
    const page = readFileSync(join(root, 'docs/architecture.md'), 'utf8');
    expect(page).toContain('| alpha | 2.1.0 |\n| zeta | ^1.0.0 |');
    expect(page).toContain('| CI | .github/workflows/ci.yml |');
    expect(page).toContain(region('storage', '_None yet._'));
    expect(await pageFindings(root)).toEqual([]);

    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { alpha: '2.2.0' } }));
    expect(await pageFindings(root)).toEqual([
      'region "libraries" differs from a fresh render: run npm --prefix .tropis run architecture and commit docs/architecture.md',
    ]);
  });

  it('reads a page kept with CRLF line endings, and writes it back with them', async () => {
    const lf = readFileSync(join(root, 'docs/architecture.md'), 'utf8');
    writeFileSync(join(root, 'docs/architecture.md'), lf.replace(/\n/g, '\r\n'));
    expect((await writePage(root)).errors).toEqual([]);
    const page = readFileSync(join(root, 'docs/architecture.md'), 'utf8');
    expect(page.includes('\r\n')).toBe(true);
    expect(page.replace(/\r\n/g, '')).not.toContain('\n');
    expect(await pageFindings(root)).toEqual([]);
  });

  it('is not checked without regions, but a page under the user documentation always is', async () => {
    writeFileSync(join(root, 'docs/architecture.md'), '# Architecture\n\nNo regions yet, `missing/path.ts`.\n');
    expect(await pageFindings(root)).toEqual([]);
    mkdirSync(join(root, 'docs/user'));
    writeFileSync(join(root, 'docs/user/architecture.md'), region('modules'));
    expect(await pageFindings(root)).toEqual([
      'docs/user/architecture.md carries generated architecture regions; the architecture page stays in docs/architecture.md, never in the published user documentation',
    ]);
  });

  // covers unit: architecture-page-stays-true#4
  it('fails while the architecture area leaves out a glob the generator reads', async () => {
    await writePage(root);
    writeFileSync(join(root, '.claude/rule-areas.json'), JSON.stringify({ architecture: ['docs/architecture.md', 'pipeline/architecture.mjs'] }));
    expect(await pageFindings(root)).toEqual([
      'the "architecture" area in .claude/rule-areas.json leaves out package.json',
      'the "architecture" area in .claude/rule-areas.json leaves out .github/workflows/**',
    ]);
  });
});

describe('the rule, the setup and the update', () => {
  // covers unit: architecture-page-stays-true#4
  it('the architecture rule says to run the command and commit the page, never to edit between markers, and when to update the prose', () => {
    const rule = read('rules/architecture.md');
    expect(rule).toContain('npm --prefix .tropis run architecture');
    expect(rule).toMatch(/[Nn]ever edit between the markers/);
    for (const thing of ['a layer', 'a main flow', 'the path from a commit to a running site']) expect(rule).toContain(thing);
    expect(rule).toContain('docs/user/');
    const area = JSON.parse(read('templates/rule-areas.json')).architecture;
    expect(area).toEqual(['docs/architecture.md', 'pipeline/architecture.mjs']);
  });

  // covers unit: architecture-page-stays-true#7
  // covers unit: update-offers-how-to-adopt-each-new-feature#6
  it('setup copies the templates and drafts the page; an update offers it with the optional features', () => {
    const setup = read('scripts/set-up-project.sh');
    for (const file of ['architecture.md', 'architecture-generator.mjs']) expect(setup).toContain(`"$BP"/templates/${file}`);
    expect(setup).toContain('"$BP"/guards/architecture-page.test.js');
    expect(read('commands/bootstrap.md')).toMatch(/## Stage 3e — The architecture page\n/);
    expect(read('bootstrap.md')).toMatch(/## Step 3d — Draft the architecture page\n/);
    const update = read('commands/update.md');
    expect(update).toContain('node .tropis/scripts/optional-features.mjs');
    expect(update).not.toContain('.tropis/templates/architecture.md');
    expect(read('templates/optional-features.yaml')).toContain('\n  - id: architecture-page\n');
    expect(read('templates/package.json')).toContain('"architecture": "node ./scripts/architecture.mjs write"');
  });
});
