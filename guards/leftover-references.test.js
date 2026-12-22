// Level: unit
/**
 * `scripts/leftover-references.mjs`: which lines of a project's documents still name what
 * a take removed, and which only look as if they do. Each case writes an invented project
 * to a throwaway git repository, reads its state, removes something, and asks again.
 *
 * Not installed into projects: only a Tropis checkout takes releases.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { leftoverReferences, stateOf } from '../scripts/leftover-references.mjs';

const roots = [];
afterAll(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

function put(root, files) {
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) {
      rmSync(join(root, rel));
      continue;
    }
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
}

/**
 * The hits, as `file:line names`, after `change` is applied to a project holding `files`;
 * a null text deletes the file, and `emptied` are folders deleted with it.
 */
function hits(files, change, emptied = []) {
  const root = mkdtempSync(join(tmpdir(), 'leftover-'));
  roots.push(root);
  put(root, files);
  for (const args of [['init', '-q'], ['add', '-A']]) {
    const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
  }
  const before = stateOf(root);
  put(root, change);
  for (const dir of emptied) rmSync(join(root, dir), { recursive: true });
  return leftoverReferences(root, before).map(({ file, line, names }) => `${file}:${line} ${names.join(', ')}`);
}

const lines = (...all) => `${all.join('\n')}\n`;

describe('a file or folder that is gone', () => {
  const BOARD = 'docs/backlog-board/BOARD.md';

  // covers unit: update-lists-references-to-what-it-deleted#1
  it('is found by its path, the end of its path, its name, a link and an address', () => {
    expect(hits({
      [BOARD]: 'x',
      'README.md': lines(
        '`docs/backlog-board/BOARD.md`', 'nothing', 'Open **BOARD.md**.', '[b](./docs/backlog-board/BOARD.md#top)',
        'https://example.test/o/r/blob/main/docs/backlog-board/BOARD.md', 'backlog-board/BOARD.md', 'MYBOARD.md',
      ),
      'docs/guides/a.md': '[board](../backlog-board/BOARD.md)\n',
    }, { [BOARD]: null })).toEqual([
      ...[1, 3, 4, 5, 6].map((n) => `README.md:${n} ${BOARD}`), `docs/guides/a.md:1 ${BOARD}`,
    ]);
  });

  // covers unit: update-lists-references-to-what-it-deleted#1
  it('is found in the entry files, the operator guide, the README and docs/, and nowhere else', () => {
    const text = 'Read notes-old.md.\n';
    expect(hits({
      '.claude/framework/notes-old.md': 'x',
      'CLAUDE.md': text, 'AGENTS.md': text, 'README.md': text, '.tropis/README.md': text, 'docs/a.md': text,
      'src/a.md': text, 'feature-catalog.yaml': text,
    }, { '.claude/framework/notes-old.md': null })).toEqual(
      ['CLAUDE.md', 'AGENTS.md', 'README.md', '.tropis/README.md', 'docs/a.md']
        .map((file) => `${file}:1 .claude/framework/notes-old.md`),
    );
  });

  // covers unit: update-lists-references-to-what-it-deleted#1
  it('names the folder the take emptied, and any file said to be in it', () => {
    expect(hits({
      '.cursor/rules/a.mdc': 'x',
      'AGENTS.md': lines('`.cursor/rules/`', '`.cursor/rules/*.mdc`', '`.cursor/rules/b.mdc`', '`.cursor/`', 'the cursor rules'),
    }, {}, ['.cursor'])).toEqual([
      'AGENTS.md:1 .cursor/rules/', 'AGENTS.md:2 .cursor/rules/', 'AGENTS.md:3 .cursor/rules/', 'AGENTS.md:4 .cursor/',
    ]);
  });

  // covers unit: update-lists-references-to-what-it-deleted#3
  it('is not found where the project still has a file of that name', () => {
    expect(hits({
      '.tropis/rules/tests.md': 'x',
      'docs/tests.md': 'x',
      'README.md': lines('Read tests.md.', '`docs/tests.md`', '`~/.tropis/rules/tests.md`', '`rules/tests.md`'),
      'docs/index.md': '[tests](tests.md)\n',
    }, { '.tropis/rules/tests.md': null })).toEqual(['README.md:4 .tropis/rules/tests.md']);
  });

  // covers unit: update-lists-references-to-what-it-deleted#3
  it('is not found where another folder of that name is still there', () => {
    expect(hits({
      '.cursor/rules/a.mdc': 'x',
      'packages/web/.cursor/rules/own.mdc': 'x',
      'README.md': lines(
        'packages/web/.cursor/rules/', 'packages/web/.cursor/', 'packages/web/.cursor/rules/*.mdc', '.cursor/rules/',
      ),
      'packages/web/README.md': 'x',
    }, {}, ['.cursor'])).toEqual(['README.md:4 .cursor/rules/']);
  });

  // covers unit: update-lists-references-to-what-it-deleted#1
  it('is found when git ignored the file that went', () => {
    expect(hits({
      '.gitignore': 'docs/picks.md\n', 'docs/picks.md': 'x', 'README.md': 'See docs/picks.md.\n',
    }, { 'docs/picks.md': null })).toEqual(['README.md:1 docs/picks.md']);
  });

  // covers unit: update-lists-references-to-what-it-deleted#3
  it('is not looked for in records, the board, or a document marked generated or historical', () => {
    const text = 'Read notes-old.md.\n';
    expect(hits({
      'notes-old.md': 'x',
      'docs/superpowers/plans/a.md': text,
      'docs/verification/a.md': text,
      'docs/backlog-board/bands.yaml': text,
      'docs/list.md': `<!-- Generated from the code. -->\n${text}`,
      'docs/history.md': `> **Historical record.** Kept as it was.\n\n${text}`,
      'docs/image.bin': `\0${text}`,
      'AGENTS.md': `The list is generated. Do not edit by hand.\n${text}`,
    }, { 'notes-old.md': null })).toEqual(['AGENTS.md:2 notes-old.md']);
  });
});

describe('a command, script, option or subcommand that is gone', () => {
  // covers unit: update-lists-references-to-what-it-deleted#2
  // covers unit: update-lists-references-to-what-it-deleted#3
  it('finds a slash command, and not a path, a tag or a longer name like it', () => {
    expect(hits({
      '.claude/commands/tidy.md': 'x',
      'README.md': lines('Run /tidy.', '`/tidy v1`', 'src/tidy', '</tidy>', '/tidy-up', '/tidy/all', '/tidy.html'),
    }, { '.claude/commands/tidy.md': null })).toEqual(['README.md:1 /tidy', 'README.md:2 /tidy']);
  });

  // covers unit: update-lists-references-to-what-it-deleted#3
  it('does not count a command that became a skill', () => {
    expect(hits({
      '.claude/commands/tidy.md': 'x', 'README.md': 'Run /tidy.\n',
    }, { '.claude/commands/tidy.md': null, '.claude/skills/tidy/SKILL.md': 'x' })).toEqual([]);
  });

  const pkg = (scripts) => JSON.stringify({ scripts });

  // covers unit: update-lists-references-to-what-it-deleted#2
  // covers unit: update-lists-references-to-what-it-deleted#3
  it("finds an npm script of the framework's package, not the project's own of that name", () => {
    expect(hits({
      '.tropis/package.json': pkg({ picks: 'node ./scripts/picks.mjs', next: 'x' }),
      'README.md': lines('npm --prefix .tropis run picks', 'npm run picks', 'npm --prefix .tropis run picks-all', 'npm --prefix .tropis run next',
        'npm run picks --prefix .tropis', '`cd .tropis && npm run picks`', 'npm --prefix .tropis/ run picks',
        'npm --prefix ./.tropis run picks', 'npm -C .tropis run picks', 'npm run picks, then npm --prefix .tropis run next',
        'The .tropis picks are yours.'),
    }, { '.tropis/package.json': pkg({ next: 'x' }) })).toEqual(
      [1, 5, 6, 7, 8, 9].map((n) => `README.md:${n} npm --prefix .tropis run picks`),
    );
  });

  const RUNNER = '.tropis/scripts/runner.mjs';
  const before = lines("run('git');", "if (command === 'launch') start();", "if (command === 'status') show();", "if (arg === '--tool') pick();", "if (arg === '--once') once();");
  const after = lines('// `launch` and --tool are gone: use status.', "if (command === 'status') show();", "if (arg === '--once') once();");

  // covers unit: update-lists-references-to-what-it-deleted#2
  it('finds an option and a subcommand beside their script, by its name or its npm script, wrapped or not', () => {
    expect(hits({
      [RUNNER]: before,
      '.tropis/package.json': pkg({ team: 'node ./scripts/runner.mjs' }),
      'README.md': lines(
        'node .tropis/scripts/runner.mjs launch x --tool y', 'npm --prefix .tropis run team -- launch', 'Run `runner.mjs',
        'launch`, or', '`node .tropis/scripts/runner.mjs', '--tool y`',
      ),
    }, { [RUNNER]: after })).toEqual([
      'README.md:1 runner.mjs --tool, runner.mjs launch', 'README.md:2 runner.mjs launch',
      'README.md:4 runner.mjs launch', 'README.md:6 runner.mjs --tool',
    ]);
  });

  // covers unit: update-lists-references-to-what-it-deleted#2
  it('finds a subcommand after words, options and placeholders the script takes', () => {
    expect(hits({
      [RUNNER]: before,
      'README.md': lines(
        'runner.mjs status launch', 'runner.mjs --once launch', 'runner.mjs <id> launch', '`runner.mjs status|launch`',
        'runner.mjs `status`, launch', 'the `runner.mjs` launch',
      ),
    }, { [RUNNER]: after })).toEqual([1, 2, 3, 4].map((n) => `README.md:${n} runner.mjs launch`));
  });

  // covers unit: update-lists-references-to-what-it-deleted#2
  // covers unit: update-lists-references-to-what-it-deleted#3
  it('gives an option to the script it belongs to', () => {
    expect(hits({
      [RUNNER]: before,
      'README.md': lines(
        '`runner.mjs status`, with `--tool x`', '`runner.mjs status` takes --tool', '',
        'See `runner.mjs status`, then `docker run --tool`.', 'Run `runner.mjs status`, then `other.mjs --tool x`.',
        'runner.mjs status && other --tool', 'other.mjs status, then runner.mjs --tool',
        'Pass `--tool x` to `runner.mjs status`.', 'The `--tool` option of `runner.mjs` picks.', 'Use --tool with runner.mjs.',
        '`runner.mjs` with `status --tool x`', '`runner.mjs status`. Pass --tool x.', '`runner.mjs status`; add `--tool x`',
        'Pass `docker run --tool` before `runner.mjs`.', '', 'Run `node .tropis/scripts/runner.mjs status', '--tool x` now.',
        'Run `runner.mjs status', '--tool x`, then `other.mjs`.', '```', '```', '`runner.mjs status` takes --tool.',
        'After `runner.mjs status`, run `git push --tool`.', 'docker run --tool x && node runner.mjs status',
      ),
    }, { [RUNNER]: after })).toEqual([1, 2, 7, 8, 9, 10, 11, 12, 13, 17, 19, 22].map((n) => `README.md:${n} runner.mjs --tool`));
  });

  // covers unit: update-lists-references-to-what-it-deleted#3
  it('does not find a word it kept, or one away from its script', () => {
    expect(hits({
      [RUNNER]: before,
      'README.md': lines(
        'runner.mjs status --once', 'Our launch is in May.', 'curl --tool x', 'runner.mjs is run at launch',
        'runner.mjs', 'other.mjs --tool', 'runner.mjs --tool-box',
      ),
    }, { [RUNNER]: after })).toEqual([]);
  });
});
