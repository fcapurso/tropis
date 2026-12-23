// Level: unit
/**
 * Fails while a build of the user documentation would refuse its languages: a page one
 * language has and another lacks, above all. The release's documentation job would say
 * the same, after the version is tagged. Passes on a site in one language and where there
 * is no user documentation.
 *
 * Installed in every set-up project at .tropis/guards/. The cases are in the uninstalled
 * user-docs-languages.test.js.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { languageRefusals } from '../scripts/user-docs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe('the languages of the user documentation', () => {
  // covers unit: missing-translation-is-seen-before-a-release#1
  it('hold the same pages, so that a release can build it', () => {
    expect(languageRefusals(root)).toEqual([]);
  });
});
