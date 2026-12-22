// Level: unit
/**
 * Fails when a released version left no sample of the data it stored, and the project's
 * test strategy page neither says the product keeps nothing between versions nor names
 * that version with why its sample can no longer be made. Each finding says what to add.
 * Passes, saying so, where the project keeps no such page or has released nothing.
 *
 * Installed in every set-up project at .tropis/guards/. The cases are in the uninstalled
 * stored-data-check.test.js.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { storedData } from '../scripts/stored-data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe('the data each released version stored', () => {
  // covers unit: every-released-version-s-data-still-reads#4
  it('has a sample for each version, or a reason on the test strategy page', () => {
    const { findings, skipped } = storedData(root);
    for (const line of skipped) console.log(line);
    expect(findings).toEqual([]);
  });
});
