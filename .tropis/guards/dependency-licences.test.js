// Level: unit
/**
 * Fails on a production dependency, in any npm lock file of the project, whose licence
 * allowed-licences.yaml does not allow, and on a THIRD-PARTY-NOTICES.md that credits
 * other packages, versions or licences than the lock files hold. Development-only
 * dependencies are not checked. A project without allowed-licences.yaml is not checked.
 *
 * Installed in every set-up project at .tropis/guards/, so the pipeline's framework
 * stage runs it.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectFindings } from '../scripts/dependency-licences.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root. Pointed at fixtures/
// by scripts/check-conformance.sh, so this guard can be seen to fail.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the project's production dependencies", () => {
  // covers unit: dependency-licences-are-checked#1, dependency-licences-are-checked#4, dependency-licences-are-checked#5
  it('carry allowed licences and are credited in THIRD-PARTY-NOTICES.md (development-only dependencies are not checked)', () => {
    expect(projectFindings(root)).toEqual([]);
  });
});
