// Level: unit
/**
 * Fails when what the project's pipeline scripts receive is not what pipeline/secrets.txt
 * lists: an error in the list, a workflow not filled from it, a job that runs one of the
 * project's scripts with every secret, or a production-only secret that a pull request's
 * build would be given. A project without the list passes, and its runs warn.
 *
 * Installed in every set-up project at .tropis/guards/. The cases are in the uninstalled
 * stage-secrets-check.test.js, which also shows this check can fail.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { secretsProblems } from '../scripts/stage-secrets.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe('the secrets of the pipeline scripts', () => {
  it('are the ones pipeline/secrets.txt lists for each', async () => {
    expect(await secretsProblems(root)).toEqual([]);
  });
});
