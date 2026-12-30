// Level: unit
/**
 * What in Tropis still needs GitHub, and why (FW-118).
 *
 * The workflow's core — the merge step, the reminder before a merge, the backlog
 * report's view of work in flight, the prerequisite check — works on any git host.
 * Every shipped file that still names `gh`, GitHub's command-line tool, is listed in
 * GITHUB_ONLY with what it needs GitHub for and what happens elsewhere, and a file that
 * names it unlisted fails here. Reads the source folders beside this guard; not shipped
 * to projects.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '..');

const SCANNED = ['scripts', 'commands', 'framework', 'rules', 'templates'];
// A record of decisions, not instructions; and lock files name packages, not the tool.
const NOT_SCANNED = (rel) => rel === 'framework/DECISIONS.md' || rel.endsWith('package-lock.json');
const NAMES_GH = /\bgh\b(?![-.])/;

/** A path, or a folder ending in `/`, to what it needs GitHub for and what happens elsewhere. */
const GITHUB_ONLY = {
  'templates/github/': "GitHub Actions wiring; another host's wiring is the idea pipeline-runs-on-gitlab",
  'templates/one-test-caller.yml': 'a GitHub Actions caller',
  'templates/staging-caller.yml': 'a GitHub Actions caller',
  'templates/optional-features.yaml': "how to see and print GitHub's rulesets and runner variable; elsewhere the gate is declined and the others are not offered",
  'templates/README.md': "the operator guide's GitHub sections: rulesets, Actions, auto-merge",
  'framework/workflow.md': 'its On GitHub parts and the default merge block; the merge step itself names no host (checked below)',
  'commands/bootstrap.md': "prints GitHub's rulesets for the gate; other hosts record why they are ungated",
  'commands/release.md': 'finds and waits for the GitHub Actions staging run; releases are wired only for GitHub',
  'commands/flush-upstream.md': "the framework's own repository is on GitHub, whatever the project's host",
  'scripts/submit-upstream.sh': "the framework's own repository is on GitHub, whatever the project's host",
  'scripts/auto-merge.mjs': "GitHub's auto-merge; elsewhere the merge block's command merges",
  'scripts/main-status.mjs': 'reads GitHub Actions runs; elsewhere it says it could not tell',
  'scripts/merge-token.mjs': "asks GitHub whether the holder's pull request is open; elsewhere staleness is judged from pushes alone",
  'scripts/paperwork.mjs': "opens the queue's pull request on GitHub; elsewhere it says to open it by hand",
  'scripts/pipeline.mjs': "its host step reads GitHub's rulesets and passed runs; its stage logic is host-neutral",
  'scripts/release-candidate.mjs': "asks which end-to-end tests the main branch owes, from GitHub's runs, only where the project keeps a reach list; elsewhere such a project's release is refused",
  'scripts/stage-lock.mjs': 're-runs GitHub Actions runs it held back',
  'scripts/sprint.mjs': 'lists open pull requests only when origin is on GitHub',
  'scripts/ci-minutes.mjs': 'counts GitHub Actions minutes',
  'scripts/closing-issues.mjs': "GitHub's issue-closing keywords",
  'scripts/coverage-reports.mjs': 'reads the coverage reports GitHub Actions keeps as artifacts',
  'scripts/leftover-references.mjs': 'only names gh among the programs a script may run; it calls nothing on GitHub',
  'scripts/stage-secrets.mjs': "says how to list a repository's secrets on GitHub, and reads which scripts use gh; it runs neither",
  'scripts/take-version.mjs': "prints how to list a repository's secrets on GitHub, only to a project with Tropis's workflows",
  'scripts/check-prerequisites.sh': 'reports gh as optional',
};

const listed = (rel) => Object.keys(GITHUB_ONLY)
  .some((path) => (path.endsWith('/') ? rel.startsWith(path) : rel === path));

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const full = join(dir, d.name);
    if (d.isDirectory()) return d.name === 'node_modules' ? [] : filesUnder(full);
    return d.isFile() ? [full] : [];
  });
}

const scanned = () => SCANNED
  .flatMap((top) => filesUnder(join(source, top)))
  .map((full) => relative(source, full).split('\\').join('/'))
  .filter((rel) => !NOT_SCANNED(rel))
  .sort();

const namesGh = (rel) => readFileSync(join(source, rel), 'utf8').split('\n').some((l) => NAMES_GH.test(l));

const read = (rel) => readFileSync(join(source, rel), 'utf8');

describe('what still needs GitHub is listed', () => {
  // covers unit: project-chooses-its-repository-host#6
  it('every file that names gh is on the GitHub-only list', () => {
    const files = scanned();
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((rel) => namesGh(rel) && !listed(rel))).toEqual([]);
  });

  // covers unit: project-chooses-its-repository-host#8
  it('every entry on the list still names gh or holds GitHub wiring', () => {
    for (const [path, reason] of Object.entries(GITHUB_ONLY)) {
      expect([path, existsSync(join(source, path))]).toEqual([path, true]);
      expect(reason.length).toBeGreaterThan(0);
      if (path.endsWith('/')) {
        expect(statSync(join(source, path)).isDirectory()).toBe(true);
        expect([path, filesUnder(join(source, path)).length > 0]).toEqual([path, true]);
      } else {
        expect([path, namesGh(path)]).toEqual([path, true]);
      }
    }
  });

  // covers unit: project-chooses-its-repository-host#2
  // covers unit: project-chooses-its-repository-host#6
  it('the merge step names no host outside its block', () => {
    const workflow = read('framework/workflow.md');
    const from = workflow.indexOf('## Merge and clean up');
    const to = workflow.indexOf('### On GitHub', from);
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const step = workflow.slice(from, to);
    const begin = step.indexOf('<!-- project-owned: begin merge');
    expect(begin).toBeGreaterThan(-1);
    const end = step.indexOf('<!-- project-owned: end -->', begin);
    expect(end).toBeGreaterThan(begin);
    const outside = step.slice(0, begin) + step.slice(end + '<!-- project-owned: end -->'.length);
    expect(outside).not.toMatch(NAMES_GH);
    expect(outside).not.toContain('GitHub');
  });

  // covers unit: project-chooses-its-repository-host#3
  it('the merge reminder does not key on a host command', () => {
    expect(read('scripts/capture-at-merge.sh')).not.toContain('gh pr merge');
    expect(read('templates/settings.json')).not.toContain('gh pr merge');
  });

  // covers unit: project-chooses-its-repository-host#4
  it("the backlog report's command names no host tool", () => {
    expect(read('commands/next.md')).not.toMatch(NAMES_GH);
  });

  // covers unit: project-chooses-its-repository-host#1
  it("bootstrap writes the merge block for the project's host", () => {
    const bootstrap = read('commands/bootstrap.md');
    expect(bootstrap).toContain('glab mr merge');
    expect(bootstrap).toContain('Merge on the website');
  });

  // covers unit: project-chooses-its-repository-host#5
  it('the prerequisite check requires git and calls gh optional', () => {
    const check = read('scripts/check-prerequisites.sh');
    expect(check).toMatch(/gone git /);
    expect(check).toContain('optional: on GitHub, and to send changes to the framework');
    expect(check).not.toMatch(/gone gh /);
  });

  // covers unit: project-chooses-its-repository-host#7
  it('setup offers the GitHub wiring on GitHub and the CI commands elsewhere', () => {
    const bootstrap = read('commands/bootstrap.md');
    expect(bootstrap).toContain('**GitHub.** Offer to write `.github/workflows/pipeline.yml`');
    expect(bootstrap).toContain('**Any other host.** Show the output of `node .tropis/scripts/pipeline.mjs commands`');
  });
});
