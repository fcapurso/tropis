// Level: unit
/**
 * Fails on any difference between docs/playbooks/test-coverage.yaml and what the
 * project's readers find: an endpoint, a screen or a tracked file the file does not
 * list, an entry nothing found, or an entry whose mark does not hold. Each finding names
 * the entry to add, remove or correct. Passes, saying so, where the project keeps no
 * coverage file, and says once which readers it skipped.
 *
 * Installed in every set-up project at .tropis/guards/. The cases are in the
 * uninstalled test-coverage-check.test.js, which also shows this check can fail.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectCoverage } from '../scripts/test-coverage.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the project's test coverage file", () => {
  // covers unit: new-work-stays-on-the-test-strategy#2
  it('lists every endpoint, screen and tracked file its readers find, and nothing else', () => {
    const { findings, skipped } = projectCoverage(root);
    for (const line of skipped) console.log(line);
    expect(findings).toEqual([]);
  });
});
