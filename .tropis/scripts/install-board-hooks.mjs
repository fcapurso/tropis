// Shared machinery: no part of this file is project-owned.
/**
 * Install the git hooks that keep the backlog board's page current. Runs as the
 * framework package's `prepare` script, so every `npm --prefix .tropis install` and
 * `ci` calls it, with `.tropis/` as the working directory.
 *
 * Writes post-commit, post-merge, post-checkout and post-rewrite, each a one-line
 * rebuild of the page, which is never committed, so no hook changes a tracked file. No
 * hook runs before a commit: a pre-commit hook carrying the marker was written by an
 * earlier release and is deleted. A hook file that does not carry the marker is the
 * project's and is left alone; so is everything when core.hooksPath is set. In both
 * cases the line to add by hand is printed, and a project's own pre-commit hook that
 * still holds the line an earlier release had it add is named, since that line can go.
 * Writes nothing unless the
 * project's folder is the top of its own git repository, so an install inside a
 * repository the project merely sits in cannot touch that repository's hooks.
 *
 * Always exits 0: a failed board must never fail an install of the framework package.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const MARKER = 'tropis-backlog-board';
const PAGE_HOOKS = ['post-commit', 'post-merge', 'post-checkout', 'post-rewrite'];

const PAGE_HOOK = `#!/bin/sh
# ${MARKER}: written by .tropis/scripts/install-board-hooks.mjs at each npm --prefix .tropis install.
# Rebuilds the backlog board's page, docs/backlog-board/index.html, from the backlog as checked out. Never fails or prints.
[ -d .tropis/node_modules ] || exit 0
node .tropis/scripts/build-backlog-board.mjs >/dev/null 2>&1
exit 0
`;

const PAGE_LINE =
  '  [ -d .tropis/node_modules ] && node .tropis/scripts/build-backlog-board.mjs >/dev/null 2>&1 || true';
// What an earlier release had a project add to a pre-commit hook of its own.
const OLD_FILE_CALL = 'build-backlog-board.mjs --file-only';

function git(...args) {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return run.status === 0 ? run.stdout.trim() : null;
}

function buildOnce() {
  spawnSync('node', [resolve(here, 'build-backlog-board.mjs')], { cwd: root, stdio: 'ignore' });
}

function install() {
  const top = git('rev-parse', '--show-toplevel');
  if (top === null || realpathSync(top) !== realpathSync(root)) {
    console.log(
      "Backlog board: no git hooks written, because this project's folder is not the top of a git repository. npm --prefix .tropis run board rebuilds the page.",
    );
    return;
  }

  const hooksPath = git('config', '--get', 'core.hooksPath');
  if (hooksPath) {
    console.log(
      'Backlog board: core.hooksPath is set, so no git hook was written. To rebuild the page at each commit, merge, checkout and rebase, add this line to the post-commit, post-merge, post-checkout and post-rewrite hooks there:',
    );
    console.log(PAGE_LINE);
    return;
  }

  const folder = resolve(root, git('rev-parse', '--git-path', 'hooks'));
  mkdirSync(folder, { recursive: true });
  const preCommit = resolve(folder, 'pre-commit');
  if (existsSync(preCommit)) {
    const current = readFileSync(preCommit, 'utf8');
    if (current.includes(MARKER)) rmSync(preCommit);
    else if (current.includes(OLD_FILE_CALL)) {
      console.log(
        `Backlog board: your pre-commit hook still runs ${OLD_FILE_CALL}. The Markdown board is no longer built, so that line can be deleted.`,
      );
    }
  }
  let ours = 0;
  for (const name of PAGE_HOOKS) {
    const file = resolve(folder, name);
    const current = existsSync(file) ? readFileSync(file, 'utf8') : null;
    if (current === null || current.includes(MARKER)) {
      if (current !== PAGE_HOOK) writeFileSync(file, PAGE_HOOK);
      chmodSync(file, 0o755);
      ours += 1;
    } else {
      console.log(`Backlog board: left your ${name} hook as it is. To rebuild the board from it, add:`);
      console.log(PAGE_LINE);
    }
  }
  if (ours > 0) console.log('Backlog board: rebuilds itself at each commit, merge, checkout and rebase.');
}

try {
  install();
} catch (error) {
  console.error(`Backlog board: ${error.message}`);
}
try {
  buildOnce();
} catch {
  // The page is a convenience; the install goes on without it.
}
process.exit(0);
