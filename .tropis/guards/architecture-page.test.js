// Level: unit
/**
 * Fails while the project's architecture page, docs/architecture.md, is not true: a
 * generated region differs from what pipeline/architecture.mjs renders from the code,
 * the prose names a path or a decision that does not exist, a diagram is off the shared
 * palette or draws HTML labels, or the architecture rule area leaves out what the
 * regions are written from. A project whose page has no generated region is not
 * checked, except that no page under docs/user/, which is published, may carry one.
 *
 * Installed in every set-up project at .tropis/guards/, so the pipeline's framework
 * stage runs it.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageFindings } from '../scripts/architecture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root. Pointed at fixtures/
// by scripts/check-conformance.sh, so this guard can be seen to fail.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the project's architecture page", () => {
  // covers unit: architecture-page-stays-true#3, architecture-page-stays-true#6
  it('matches a fresh render of its regions, names only paths and decisions that exist, and stays out of the user documentation', async () => {
    expect(await pageFindings(root)).toEqual([]);
  });
});
