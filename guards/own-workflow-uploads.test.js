// Level: unit
/**
 * Fails on a step of the project's own workflows that uploads files and that no entry of
 * `allowedUploads` in .tropis/project.json approves with a reason. Another path in an
 * approved step needs an entry of its own. Which steps count is in
 * .tropis/scripts/workflow-uploads.mjs; the workflows Tropis ships are left out.
 *
 * Installed in every set-up project at .tropis/guards/. The cases are in the uninstalled
 * workflow-uploads-check.test.js.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from '../scripts/load-yaml.mjs';
import { projectFindings } from '../scripts/workflow-uploads.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root. Pointed at fixtures/
// by scripts/check-conformance.sh, so this guard can be seen to fail.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the uploads of the project's own workflows", () => {
  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('are each approved with a reason', () => {
    expect(projectFindings(root, YAML)).toEqual([]);
  });
});
