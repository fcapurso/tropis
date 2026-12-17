// Level: unit
/**
 * Fails on a job of the project's own workflows that neither reads TROPIS_RUNS_ON in
 * its runs-on nor says, in a "# Stays on GitHub's runners: <why>" comment, why it stays
 * on GitHub's runners. Checks only while the variable is set: in CI the framework step
 * passes the repository variable in, and on a computer it is unset, since a repository
 * variable cannot be read there, so nothing is checked.
 *
 * Installed in every set-up project at .tropis/guards/. The cases are in the
 * uninstalled workflow-runners-check.test.js, which also shows this check can fail.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRunnerFindings } from '../scripts/workflow-runners.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the runners of the project's own workflows", () => {
  // covers unit: own-workflows-follow-the-chosen-runner#4
  it('each follow TROPIS_RUNS_ON or say why they stay on GitHub\'s runners', () => {
    expect(projectRunnerFindings(root)).toEqual([]);
  });
});
