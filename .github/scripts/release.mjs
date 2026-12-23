// This repository's release: the next version and the notes promotion, which
// /release runs before its notes commit, and the check the release job in ci.yml
// runs before it tags, and whether the docs job after it can publish the release's
// documentation. Tested by guards/release.test.js. Not shipped to projects.
import { appendFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BUMPS = ['patch', 'minor', 'major'];
const PLACEHOLDER = '_Nothing yet._';

/**
 * The version after `lastTag` for a `bump`. Below 1.0 a breaking (`major`) release raises
 * the middle number and anything else the last; from 1.0, semantic versioning.
 * @param {string} bump patch, minor or major
 * @param {string} lastTag the last release tag, vX.Y.Z, or '' when there is none
 * @returns {string} X.Y.Z, without the v
 */
export function nextVersion(bump, lastTag) {
  if (!BUMPS.includes(bump)) throw new Error(`Unknown bump "${bump}": use patch, minor or major.`);
  if (!lastTag) return '0.1.0';
  const m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(lastTag);
  if (!m) throw new Error(`Cannot read the last tag "${lastTag}" as vX.Y.Z.`);
  const [major, minor, patch] = m.slice(1).map(Number);
  if (major === 0) return bump === 'major' ? `0.${minor + 1}.0` : `0.${minor}.${patch + 1}`;
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * The notes with the Unreleased section moved under `version`, dated, and an empty
 * Unreleased section left above it. The section ends at the next `## [` heading or a
 * `---` line.
 */
export function promote(text, version, date) {
  const lines = text.split('\n');
  const start = lines.indexOf('## [Unreleased]');
  if (start === -1) throw new Error('The notes have no "## [Unreleased]" section.');
  if (lines.some((l) => l.startsWith(`## [${version}]`))) {
    throw new Error(`The notes already have a section for ${version}.`);
  }
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('## [') && lines[end] !== '---') end++;
  const body = lines.slice(start + 1, end).join('\n').trim();
  if (body === '' || body === PLACEHOLDER) {
    throw new Error('Nothing to release: the Unreleased section is empty. Run /release first.');
  }
  if (body.includes('(ask)')) {
    throw new Error('The notes still say (ask): answer "Checked on the release candidate" first.');
  }
  const section = ['## [Unreleased]', '', PLACEHOLDER, '', `## [${version}] — ${date}`, '', body, ''];
  return [...lines.slice(0, start), ...section, ...lines.slice(end)].join('\n');
}

/**
 * Throws unless the notes have already been promoted to `version`: an empty
 * Unreleased section, and `version` the newest section below it.
 * @param {string} text the notes
 * @param {string} version X.Y.Z, without the v
 */
export function checkReleased(text, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`"${version}" is not a version of the form X.Y.Z.`);
  const lines = text.split('\n');
  const start = lines.indexOf('## [Unreleased]');
  if (start === -1) throw new Error('The notes have no "## [Unreleased]" section.');
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('## [') && lines[end] !== '---') end++;
  const body = lines.slice(start + 1, end).join('\n').trim();
  if (body !== '' && body !== PLACEHOLDER) {
    throw new Error('The Unreleased section still holds notes: promote them under the version first.');
  }
  const next = lines.slice(start + 1).find((l) => l.startsWith('## ['));
  if (next === undefined) throw new Error('The notes have no version section below Unreleased.');
  if (!next.startsWith(`## [${version}]`)) {
    const found = /^## \[([^\]]*)\]/.exec(next)[1];
    throw new Error(`The newest version in the notes is ${found}, not ${version}.`);
  }
}

/**
 * Whether the release installed in the project at `dir` builds the documentation under
 * the root `.tropis/project.json` sets: a release before the one that added
 * `userDocs.root` ignores it, and its pages would link outside the published site.
 * @param {string} dir The project directory.
 * @returns {Promise<{ publish: boolean, why: string }>}
 */
export async function docsReady(dir) {
  const script = join(dir, '.tropis/scripts/user-docs.mjs');
  if (!existsSync(script)) return { publish: false, why: 'the installed release has no user-docs.mjs' };
  const settingsPath = join(dir, '.tropis/project.json');
  const text = existsSync(settingsPath) ? readFileSync(settingsPath, 'utf8') : null;
  let root = '/';
  try {
    const set = JSON.parse(text ?? 'null')?.userDocs?.root;
    if (typeof set === 'string') root = set;
  } catch { /* user-docs.mjs refuses a file that is not JSON */ }
  if (root === '/') return { publish: true, why: '' };
  let honoured = false;
  try {
    const { rootOf } = await import(pathToFileURL(script).href);
    honoured = typeof rootOf === 'function' && rootOf(text)?.root === root;
  } catch { /* a script that cannot be imported builds nothing */ }
  if (honoured) return { publish: true, why: '' };
  let version = 'an older release';
  try {
    const found = JSON.parse(readFileSync(join(dir, '.tropis/installed.json'), 'utf8'))?.version;
    if (typeof found === 'string' && found) version = found;
  } catch { /* no record of the installed version */ }
  return { publish: false, why: `the installed release, ${version}, cannot build the site under ${root}` };
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'version') {
    console.log(nextVersion(args[0], args[1] ?? ''));
  } else if (command === 'promote') {
    const [file, version, date] = args;
    writeFileSync(file, promote(readFileSync(file, 'utf8'), version, date));
  } else if (command === 'check') {
    const [file, version] = args;
    try {
      checkReleased(readFileSync(file, 'utf8'), version);
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
  } else if (command === 'docs-ready') {
    const { publish, why } = await docsReady(process.cwd());
    const line = `publish=${publish}\n`;
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, line);
    else process.stdout.write(line);
    if (!publish) {
      const said = `The documentation was not built: ${why}. The first release tagged with a newer release installed publishes it.`;
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${said}\n`);
      console.log(said);
    }
  } else {
    console.error(
      'usage: release.mjs version <bump> [<lastTag>] | promote <file> <version> <date> | check <file> <version> | docs-ready',
    );
    process.exit(2);
  }
}
