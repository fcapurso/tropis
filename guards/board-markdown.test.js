// Level: unit
/**
 * The Markdown board is a pure function of the backlog, the bands, the verification log
 * and the covers tags. These check what it writes: the bands an item lands in and its
 * order there, what an item expands to, that empty parts leave no empty paragraph, that
 * text from the backlog cannot break the Markdown, and that the same input always gives
 * the same file.
 */
import { boardMarkdown } from '../scripts/board-markdown.js';

const item = (id, extra = {}) => ({
  id,
  title: `Title of ${id}`,
  status: 'idea',
  type: 'feature',
  layer: 'product',
  value: `Value of ${id}.`,
  acceptanceCriteria: [],
  modules: [],
  refs: [],
  ...extra,
});
const board = (catalog, more = {}) => boardMarkdown({ catalog, bands: {}, logText: '', tags: [], name: null, ...more });
/** The part of the file under `## <heading>`, up to the next `## `. */
const section = (md, heading) => {
  const start = md.indexOf(`\n## ${heading}\n`);
  if (start < 0) throw new Error(`no section ${heading}`);
  const rest = md.slice(start + heading.length + 5);
  const end = rest.indexOf('\n## ');
  return end < 0 ? rest : rest.slice(0, end);
};
const ids = (text) => [...text.matchAll(/<code>([^<]+)<\/code> · /g)].map((m) => m[1]);

describe('the Markdown board', () => {
  // covers unit: board-is-a-markdown-file-on-main#2
  it('is titled from the name, or Backlog without one', () => {
    expect(board([item('a')], { name: 'Acme & Co' }).split('\n')[0]).toBe('# Acme &amp; Co backlog');
    expect(board([item('a')]).split('\n')[0]).toBe('# Backlog');
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('says what is next, or that nothing is ready, and what is in flight', () => {
    const ready = board(
      [item('pick', { status: 'shaped' }), item('done', { status: 'shipped' })],
      { bands: { pick: { band: 'A', value: 3, effort: 1 } } },
    );
    expect(ready).toContain('\n1 open, 1 shipped. Next: Title of pick (`pick`).\n');
    expect(section(ready, 'In flight')).toBe('\nNothing is being built.\n');

    const none = board([item('idle'), item('making', { status: 'building' })]);
    expect(none).toContain('\n2 open, 0 shipped. Nothing is ready.\n');
    expect(section(none, 'In flight')).toBe('\n- Title of making (`making`)\n');
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('puts a shelved item, one with an unknown letter and an unbanded one in band D', () => {
    const md = board(
      [item('shelf', { shelved: true }), item('odd'), item('loose'), item('top')],
      { bands: { shelf: { band: 'A' }, odd: { band: 'E' }, top: { band: 'A' } } },
    );
    expect(ids(section(md, 'A — Do now'))).toEqual(['top']);
    expect(ids(section(md, 'D — Leave it')).sort()).toEqual(['loose', 'odd', 'shelf']);
    expect(section(md, 'B — Do next')).toBe('\nWorth doing, no deadline.\n\nNothing in this band.\n');
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('orders a band by value over effort, then building first, then id', () => {
    const bands = {
      low: { band: 'B', value: 1, effort: 5 },
      high: { band: 'B', value: 5, effort: 1 },
      unscored: { band: 'B' },
      'b-idle': { band: 'B', value: 2, effort: 2 },
      'a-idle': { band: 'B', value: 2, effort: 2 },
      'z-built': { band: 'B', value: 2, effort: 2 },
      Upper: { band: 'B', value: 2, effort: 2 },
    };
    const md = board(
      Object.keys(bands).map((id) => item(id, id === 'z-built' ? { status: 'building' } : {})),
      { bands },
    );
    // Code-unit order puts an upper-case id before a lower-case one, whatever the locale.
    expect(ids(section(md, 'B — Do next'))).toEqual(['high', 'z-built', 'Upper', 'a-idle', 'b-idle', 'low', 'unscored']);
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('expands an item to every part it has, and leaves out the parts it lacks', () => {
    const full = item('full', {
      status: 'shaped',
      blockedBy: ['gate', 'gone'],
      after: ['first'],
      shelved: true,
      acceptanceCriteria: ['It works.'],
      refs: ['docs/a.md', 'docs/b.md'],
    });
    const catalog = [full, item('gate', { status: 'shipped' }), item('gone'), item('first')];
    const bands = {
      full: {
        band: 'B', value: 4, valueWhy: 'Worth it.', effort: 2, effortWhy: 'Small',
        verdict: 'Do it soon.', evidence: 'Checked.', bundle: 'pair',
      },
    };
    const md = board(catalog, { bands });
    expect(md).toContain([
      '<details>',
      '<summary><b>Title of full</b> · <code>full</code> · shaped · product · 4/2</summary>',
      '',
      'Do it soon.',
      '',
      'Value 4: Worth it. Effort 2: Small.',
      '',
      'Bundle: pair. Shelved. Blocked by `gone`. After `first`.',
      '',
      'Value of full.',
      '',
      'Evidence: Checked.',
      '',
      '| # | Acceptance criterion | Covered by |',
      '|---|---|---|',
      '| 1 | It works. | — |',
      '',
      'Refs: `docs/a.md`, `docs/b.md`',
      '',
      '</details>',
    ].join('\n'));

    const bare = board([item('bare', { value: '' })], { bands: { bare: { band: 'C', value: 3, effort: 1 } } });
    expect(bare).toContain([
      '<details>',
      '<summary><b>Title of bare</b> · <code>bare</code> · idea · product · 3/1</summary>',
      '',
      'Value 3. Effort 1.',
      '',
      'No acceptance criteria yet.',
      '',
      '</details>',
    ].join('\n'));
    expect(board([item('unscored')])).toContain('<summary><b>Title of unscored</b> · <code>unscored</code> · idea · product</summary>');
    for (const md2 of [md, bare]) {
      expect(md2).not.toMatch(/\n\n\n/);
      expect(md2.endsWith('\n')).toBe(true);
      expect(md2.endsWith('\n\n')).toBe(false);
    }
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('escapes <, & and > everywhere, and | inside a table cell', () => {
    const md = board([item('esc', {
      title: 'A <b>bold</b> & co',
      value: 'Line one\n  line two <x>',
      acceptanceCriteria: ['Pipes | stay <in> & cells'],
    })]);
    expect(md).toContain('<summary><b>A &lt;b&gt;bold&lt;/b&gt; &amp; co</b>');
    expect(md).toContain('\nLine one line two &lt;x&gt;\n');
    expect(md).toContain('| 1 | Pipes \\| stay &lt;in&gt; &amp; cells | — |');
    expect(md).not.toContain('<b>bold');
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('names the levels covering a criterion, and gap or — for none', () => {
    const catalog = [
      item('made', { status: 'building', acceptanceCriteria: ['One.', 'Two.'] }),
      item('later', { status: 'shaped', acceptanceCriteria: ['Three.'] }),
    ];
    const tags = [
      { file: 'a.test.js', line: 1, level: 'unit', id: 'made', n: 1 },
      { file: 'b.test.js', line: 1, level: 'integration', id: 'made', n: 1 },
    ];
    const logText = [
      '### 2026-12-01 — made',
      '- **Closes:** `made` "Two."',
      '- **Result:** pass',
      '',
    ].join('\n');
    const md = board(catalog, { tags, logText });
    expect(md).toContain('| 1 | One. | unit, integration |');
    expect(md).toContain('| 2 | Two. | by hand |');
    expect(md).toContain('| 1 | Three. | — |');
    expect(board(catalog)).toContain('| 2 | Two. | gap |');
    expect(md).toContain('\n2 of 2 acceptance criteria of building and shipped backlog items are covered by a test or a check by hand; 0 are gaps.\n');
    expect(board(catalog, { tags })).toContain('; 1 is a gap.\n');
  });

  // covers unit: board-is-a-markdown-file-on-main#2
  it('lists closed items apart, with their counts and how each closed', () => {
    const md = board([
      item('open'),
      item('done', { status: 'shipped', acceptanceCriteria: ['Shipped it.'] }),
      item('nope', { status: 'dropped', acceptanceCriteria: ['Dropped it.'] }),
      item('old', { supersededBy: ['open', 'done'] }),
    ]);
    const closed = section(md, 'Closed');
    expect(closed.startsWith('\n1 shipped, 1 dropped, 1 replaced.\n')).toBe(true);
    expect(closed).toContain('<summary><b>Title of done</b> · <code>done</code> · shipped</summary>\n\n| # |');
    expect(closed).toContain('| 1 | Shipped it. | gap |');
    expect(closed).toContain('| 1 | Dropped it. | — |');
    expect(closed).toContain('<summary><b>Title of old</b> · <code>old</code> · replaced by <code>open</code>, <code>done</code></summary>\n\nNo acceptance criteria.\n\n</details>');
    expect(ids(section(md, 'D — Leave it'))).toEqual(['open']);
    expect(md).toContain('\n1 open, 1 shipped.');
  });

  // covers unit: board-is-a-markdown-file-on-main#4
  it('returns the same string for the same input', () => {
    const input = () => ({
      catalog: [item('x', { status: 'building', acceptanceCriteria: ['Is.'] }), item('y', { status: 'shipped' })],
      bands: { x: { band: 'A', value: 2, effort: 1, verdict: 'Go.' } },
      logText: '',
      tags: [{ file: 'f.js', line: 2, level: 'unit', id: 'x', n: 1 }],
      name: 'Same',
    });
    expect(boardMarkdown(input())).toBe(boardMarkdown(input()));
  });
});
