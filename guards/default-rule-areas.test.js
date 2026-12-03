// Level: unit
/**
 * The areas a new project starts with cover every file the shipped rules name.
 *
 * A rule delivered by path never reaches an agent editing a file its area leaves out
 * (rules/learnings.md, "A rule's area covers every file the rule names"). The tests rule
 * names pipeline stage scripts and a scheduled workflow, so its default area covers the
 * folder a project fills its stages in and the folder its workflows live in.
 *
 * Checks the template in this repository, not a project: it is not installed. A project
 * keeps its own areas, which rule-areas.test.js checks.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const areas = JSON.parse(readFileSync(resolve(here, '../templates/rule-areas.json'), 'utf8'));

describe('the default rule areas', () => {
  it('hand the tests rule to whoever edits a stage script or a workflow', () => {
    const missing = ['pipeline/**', '.github/workflows/**'].filter((g) => !areas.tests.includes(g));
    expect(missing).toEqual([]);
  });
});
