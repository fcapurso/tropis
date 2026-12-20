// Level: integration
/**
 * Holds the workflow and the stories that left it together (FW-127). A paragraph of
 * framework/workflow.md that ends `(Background: …)` names where its story went: `FW-NNN`,
 * an entry of framework/DECISIONS.md carrying a paragraph that starts
 * `**From the workflow`, or a name in italics, a `## ` section of
 * framework/workflow-background.md. Fails on a pointer that leads nowhere, a story
 * nothing points at, and a background page that an entry file or a rule area would load
 * into a session.
 *
 * Skips when the tree under test is not the framework repository.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '..');

function isBlueprintTree(dir) {
  return (
    existsSync(join(dir, 'bootstrap.md')) &&
    existsSync(join(dir, 'framework/workflow.md')) &&
    existsSync(join(dir, 'commands')) &&
    existsSync(join(dir, 'README.md'))
  );
}

const PAGE = 'framework/workflow-background.md';
const read = (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '');
const collapse = (text) => text.replace(/\s+/g, ' ');

/** The `## ` sections of a markdown text outside code fences, as { heading, body }. */
function sections(text) {
  const found = [];
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const m = !fenced && /^## (.+?)\s*$/.exec(line);
    if (m) found.push({ heading: m[1], body: [] });
    else if (found.length) found[found.length - 1].body.push(line);
  }
  return found.map((s) => ({ heading: s.heading, body: s.body.join('\n') }));
}

/** What the workflow's pointers name: decision ids and background sections, each once. */
function pointers(workflow) {
  const decisions = new Set();
  const named = new Set();
  const unread = [];
  for (const [, inside] of collapse(workflow).matchAll(/\(Background: ([^)…]+)\.\)/g)) {
    for (const item of inside.split(/, (?=FW-|\*)/)) {
      const decision = /^FW-\d+$/.exec(item);
      const section = /^\*(.+)\*$/.exec(item);
      if (decision) decisions.add(item);
      else if (section) named.add(section[1]);
      else unread.push(item);
    }
  }
  return { decisions, named, unread };
}

/** The ids of the decisions that carry a story from the workflow. */
function decisionsWithStories(record) {
  return sections(record)
    .filter((s) => /^\*\*From the workflow/m.test(s.body))
    .map((s) => /^(FW-\d+):/.exec(s.heading)?.[1])
    .filter(Boolean);
}

const run = isBlueprintTree(root) ? describe : describe.skip;

run('the workflow and the stories that left it', () => {
  const workflow = read('framework/workflow.md');
  const record = read('framework/DECISIONS.md');
  const page = read(PAGE);
  const { decisions, named, unread } = pointers(workflow);
  const pageSections = sections(page).map((s) => s.heading);

  test('the workflow says once what a Background pointer is', () => {
    expect(collapse(workflow)).toContain('A paragraph that ends `(Background: …)`');
    expect(workflow).toContain('`.claude/framework/workflow-background.md`');
  });

  test('every pointer names a decision or a section in italics', () => {
    expect(unread).toEqual([]);
    expect(decisions.size + named.size).toBeGreaterThan(0);
  });

  test('a decision the workflow points at carries a story from the workflow', () => {
    const carrying = decisionsWithStories(record);
    expect([...decisions].filter((id) => !carrying.includes(id))).toEqual([]);
  });

  test('a story under a decision is pointed at from the workflow', () => {
    expect(decisionsWithStories(record).filter((id) => !decisions.has(id))).toEqual([]);
  });

  test('a section the workflow points at is on the background page', () => {
    expect([...named].filter((name) => !pageSections.includes(name))).toEqual([]);
  });

  test('a section of the background page is pointed at from the workflow', () => {
    expect(pageSections.length).toBeGreaterThan(0);
    expect(pageSections.filter((name) => !named.has(name))).toEqual([]);
  });

  test('nothing loads the background page into a session', () => {
    for (const path of ['templates/AGENTS.md', 'templates/CLAUDE.md', 'templates/rule-areas.json']) {
      expect(read(path)).not.toContain('workflow-background');
    }
    expect(page).not.toMatch(/^paths:/m);
  });
});
