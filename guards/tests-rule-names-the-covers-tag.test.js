// Level: unit
/**
 * The tests rule teaches the covers tag in the form the coverage scan reads.
 *
 * The board counts a criterion as covered at a level only when a test carries a tag
 * scripts/coverage.js finds, and the tests rule is where an agent writing a test is
 * told to add one. If the scan's form or levels change and the rule does not, agents go
 * on writing tags nothing counts.
 *
 * Checks the source rule in this repository, not a project: it is not installed. The
 * sample tag is built at run time, because a filled-in tag in a committed file is read
 * by the scan and refused when it names no backlog item.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { CODE_LEVELS, scanTags } from '../scripts/coverage.js';

const here = dirname(fileURLToPath(import.meta.url));
const rule = readFileSync(resolve(here, '../rules/tests.md'), 'utf8');
const FORM = '`covers <level>: <backlog id>#<criterion number>`';

describe('the tests rule', () => {
  it('gives the covers tag in a form the coverage scan reads', () => {
    expect(rule).toContain(FORM);
    const sample = FORM.slice(1, -1)
      .replace('<level>', 'unit')
      .replace('<backlog id>', 'alpha')
      .replace('<criterion number>', '2');
    const dir = mkdtempSync(join(tmpdir(), 'covers-tag-'));
    try {
      writeFileSync(join(dir, 'sample.test.js'), `// ${sample}\n`);
      expect(scanTags(dir)).toEqual([{ file: 'sample.test.js', line: 1, level: 'unit', id: 'alpha', n: 2 }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('names every level the coverage scan counts', () => {
    const section = rule.slice(rule.indexOf('## Which criterion a test covers'));
    const missing = CODE_LEVELS.filter((level) => !section.includes(`\`${level}\``));
    expect(missing).toEqual([]);
  });
});
