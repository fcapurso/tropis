// Shared machinery: no part of this file is project-owned.
/**
 * Where a project's own workflow jobs run, checked against the runner TROPIS_RUNS_ON
 * chooses. The variable moves only the workflows Tropis ships, so every job of
 * .github/workflows/ that starts a runner (has a runs-on key) must either read the
 * variable in its runs-on or carry a comment "# Stays on GitHub's runners: <why>"
 * between its key and the end of its runs-on line.
 *
 * The comment is found in the job's text, not in the parsed comments: yaml attaches a
 * comment near runs-on to the job map, to the value, or to nothing, depending on where
 * it sits, so the span from the job's key to the end of its runs-on line is searched
 * line by line instead. The span ends with the line where the value ends (its range[1]):
 * the value's range[2] also takes in comment lines below runs-on, which do not count.
 *
 * Installed at .tropis/scripts/ and read by .tropis/guards/own-workflow-runners.test.js,
 * which checks only while TROPIS_RUNS_ON is set: in CI the framework step passes the
 * repository variable in; on a computer it is unset. Run from the project root, it lists
 * the jobs that do not read the variable, for setup and update.
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';

export const MARK = "Stays on GitHub's runners:";

const COMMENT = /#\s*Stays on GitHub's runners:\s*(\S.*)$/;
const VARIABLE = 'vars.TROPIS_RUNS_ON';

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function eventNames(on) {
  if (typeof on === 'string') return [on];
  if (Array.isArray(on)) return on.filter((n) => typeof n === 'string');
  if (isMap(on)) return Object.keys(on);
  return [];
}

// The pair under a map node whose key's value is `name`.
const pairOf = (map, name) => (YAML.isMap(map) ? map.items.find((p) => (YAML.isScalar(p.key) ? p.key.value : p.key) === name) : undefined);

function reason(text, from, to) {
  const end = text.indexOf('\n', to);
  const span = text.slice(from, end === -1 ? text.length : end);
  for (const line of span.split('\n')) {
    const m = COMMENT.exec(line);
    if (m) return m[1].trim();
  }
  return null;
}

/**
 * @param {{ file: string, text: string }[]} workflows `file` is the name in .github/workflows/
 * @returns {({ file: string, job: string, runsOn: string, triggers: string[], reads: boolean, stays: string | null } | { file: string, failed: true })[]}
 *   each job with a runs-on key, in file order then job order; a file that does not
 *   parse appears once, in its place, as failed
 */
export function workflowJobs(workflows) {
  const out = [];
  for (const { file, text } of workflows) {
    const doc = YAML.parseDocument(text);
    if (doc.errors.length > 0) {
      out.push({ file, failed: true });
      continue;
    }
    const data = doc.toJS();
    // yaml (YAML 1.2 core) reads the key `on` as a string; accept the boolean form too.
    const triggers = isMap(data) ? eventNames(data.on ?? data[true]) : [];
    const jobs = pairOf(doc.contents, 'jobs');
    if (!jobs || !YAML.isMap(jobs.value)) continue;
    for (const pair of jobs.value.items) {
      const runs = pairOf(pair.value, 'runs-on');
      if (!runs || !pair.key?.range || !runs.value?.range) continue;
      const value = runs.value.toJS(doc);
      const runsOn = typeof value === 'string' ? value : JSON.stringify(value);
      out.push({
        file,
        job: String(YAML.isScalar(pair.key) ? pair.key.value : pair.key),
        runsOn,
        triggers,
        reads: JSON.stringify(value).includes(VARIABLE),
        stays: reason(text, pair.key.range[0], runs.value.range[1]),
      });
    }
  }
  return out;
}

/**
 * @param {{ file: string, text: string }[]} workflows
 * @returns {string[]} one finding per file that does not parse, then one per job that
 *   neither reads TROPIS_RUNS_ON nor says why it stays on GitHub's runners
 */
export function runnerFindings(workflows) {
  const jobs = workflowJobs(workflows);
  return [
    ...jobs.filter((j) => j.failed)
      .map((j) => `.github/workflows/${j.file}: not valid YAML, so its jobs' runners were not read`),
    ...jobs.filter((j) => !j.failed && !j.reads && j.stays === null)
      .map((j) => `.github/workflows/${j.file}, job ${j.job}: runs on ${j.runsOn}, which TROPIS_RUNS_ON does not move. If it is started by hand while someone works, make its runs-on read the variable as Tropis's own workflows do; if it runs unattended or does something irreversible, keep it and write "# ${MARK} <why>" above its runs-on.`),
  ];
}

/**
 * @param {string} root the project root
 * @returns {{ file: string, text: string }[]} every workflow in <root>/.github/workflows/,
 *   sorted by name; none when the folder is absent
 */
export function projectWorkflows(root) {
  const dir = join(root, '.github/workflows');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8') }));
}

/**
 * @param {string} root
 * @param {Record<string, string | undefined>} env
 * @returns {string[]} no findings while TROPIS_RUNS_ON is unset or blank
 */
export function projectRunnerFindings(root, env = process.env) {
  if ((env.TROPIS_RUNS_ON ?? '').trim() === '') return [];
  return runnerFindings(projectWorkflows(root));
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
  const jobs = workflowJobs(projectWorkflows(process.cwd()));
  const lines = [];
  for (const j of jobs) {
    if (j.failed || j.reads) continue;
    const started = j.triggers.length > 0 ? j.triggers.join(', ') : 'none';
    const where = j.stays !== null
      ? `stays on GitHub's runners: ${j.stays}`
      : `runs on ${j.runsOn}, which TROPIS_RUNS_ON does not move`;
    lines.push(`${j.file}, job ${j.job} (started by: ${started}): ${where}`);
  }
  for (const j of jobs) {
    if (j.failed) lines.push(`.github/workflows/${j.file}: not valid YAML, so its jobs' runners were not read`);
  }
  if (lines.length === 0) lines.push("Every job of the project's own workflows reads TROPIS_RUNS_ON.");
  process.stdout.write(`${lines.join('\n')}\n`);
}
