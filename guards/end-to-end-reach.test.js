// Level: unit
/**
 * Fails on what is wrong with pipeline/end-to-end-reach.txt: a line that is no entry, a
 * pattern that matches no file, a test that does not exist or that
 * pipeline/end-to-end-tests.txt does not list. A project without the list is not checked.
 *
 * Installed in every set-up project at .tropis/guards/, so the pipeline's framework
 * stage runs it. The cases are in the uninstalled pipeline.test.js.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reachFindings } from '../scripts/pipeline.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root. Pointed at fixtures/
// by scripts/check-conformance.sh, so this guard can be seen to fail.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the project's list of which end-to-end tests a change reaches", () => {
  // covers unit: end-to-end-runs-the-tests-a-change-can-reach#6
  it('names only tests that exist, by patterns that match files', () => {
    expect(reachFindings(root)).toEqual([]);
  });
});
