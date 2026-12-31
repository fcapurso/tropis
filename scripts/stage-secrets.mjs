// Shared machinery: no part of this file is project-owned.
/**
 * Which secrets each of a project's pipeline scripts receives (framework/DECISIONS.md, the
 * decision that a script gets only the secrets the project lists for it).
 *
 * The project's list is `pipeline/secrets.txt`: `<job>: NAME, NAME` lines, one for each name of
 * JOBS, a `production-only: NAME, NAME` line, blank lines and `#` comments. With the list, a
 * job without a line gets nothing. Without it every script gets every secret, and each run warns.
 *
 * GitHub fills in a secret only where the workflow file names it, so the names stand in the
 * workflow files: each `TROPIS_SECRETS` line sits alone in a project-owned block whose begin
 * line names the jobs it serves, and `write` fills the blocks from the list. What is inside
 * such a block is no change to the installed file.
 *
 *   node .tropis/scripts/stage-secrets.mjs write
 *       Fills the blocks of every file in .github/workflows/, a project's own copies included.
 *   node .tropis/scripts/stage-secrets.mjs check
 *       Exit 1, a line for each problem: an error in the list, a block that does not hold what
 *       the list says, a job that runs a project's script with every secret, a production-only
 *       secret listed for what a pull request can start. Says which secrets both reach, which is no problem.
 *       Reads YAML through the framework's packages; nothing else here needs one.
 *   node .tropis/scripts/stage-secrets.mjs propose [--secrets <NAME,NAME>]
 *       Drafts the list from what the scripts use, and says what to ask. --secrets gives the
 *       names of the secrets the repository has; without it, every variable the scripts read
 *       and nothing sets is drafted, for the developer to confirm.
 *
 * Exit 2 on a wrong argument. Library callers: pipeline.mjs and user-docs.mjs take a script's
 * environment from `scriptEnv`, and take-version.mjs fills the blocks of the workflows it
 * installs with `fillBlocks`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SECRETS_LIST = 'pipeline/secrets.txt';
/** GitHub's own token for the run, under the name a script receives it by. */
export const RUN_TOKEN = 'github_token';
const PRODUCTION_ONLY = 'production-only';
const WORKFLOWS = '.github/workflows';

/**
 * The names a list may use. `scripts` are what runs with a job's secrets, `pull` whether a
 * pull request's own code can run there, and `ships` whether it deploys or publishes.
 */
export const JOBS = Object.freeze({
  install: { scripts: ['pipeline/install.sh'], pull: true },
  sanity: { scripts: ['pipeline/sanity.sh'], pull: true },
  unit: { scripts: ['pipeline/unit.sh'], pull: true },
  integration: { scripts: ['pipeline/integration.sh'], pull: true },
  'end-to-end': { scripts: ['pipeline/end-to-end.sh'], pull: true },
  'end-to-end-main': { scripts: ['pipeline/end-to-end.sh'], needs: 'pipeline/branch/create.sh' },
  'one-test': {
    scripts: ['pipeline/end-to-end.sh', 'pipeline/end-to-end-list.sh'], needs: 'pipeline/branch/deployed.sh', pull: true,
  },
  'branch-create': { scripts: ['pipeline/branch/create.sh'], pull: true },
  'branch-deploy': { scripts: ['pipeline/branch/deploy.sh', 'pipeline/branch/deployed.sh'], pull: true },
  'branch-list': { scripts: ['pipeline/branch/list.sh'] },
  'branch-remove': { scripts: ['pipeline/branch/remove.sh'], pull: true },
  deploy: { scripts: ['pipeline/deploy.sh'], ships: true },
  staging: { scripts: ['pipeline/staging/reset.sh', 'pipeline/staging/deploy.sh'], ships: true },
  docs: { scripts: ['pipeline/docs/publish.sh'], ships: true },
});

/** The list, or a step's payload, is not what it should be. The message says what to change. */
export class SecretsError extends Error {}

/**
 * @param {string} text
 * @returns {{ jobs: Record<string, string[]>, productionOnly: string[] }} every job, one with
 *   no line as an empty array. Throws SecretsError naming the line.
 */
export function parseSecrets(text) {
  const given = {};
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (line === '') return;
    const wrong = (why) => {
      throw new SecretsError(`${SECRETS_LIST} line ${i + 1}: ${why}`);
    };
    const at = line.indexOf(':');
    if (at < 0) wrong('expected <job>: NAME, NAME');
    const key = line.slice(0, at).trim();
    if (key !== PRODUCTION_ONLY && !Object.hasOwn(JOBS, key)) {
      wrong(`no job ${key}. A line starts with one of ${Object.keys(JOBS).join(', ')}, or ${PRODUCTION_ONLY}`);
    }
    if (Object.hasOwn(given, key)) wrong(`a second line for ${key}`);
    const names = line.slice(at + 1).split(',').map((name) => name.trim());
    if (names.length === 1 && names[0] === '') names.pop();
    for (const name of names) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) wrong(`${JSON.stringify(name)} is not the name of a secret`);
      if (name.toLowerCase() === RUN_TOKEN && name !== RUN_TOKEN) wrong(`write ${name} as ${RUN_TOKEN}, the name a script receives it by`);
      if (name !== RUN_TOKEN && /^(TROPIS|GITHUB)_/i.test(name)) wrong(`${name} cannot be a secret of a project`);
    }
    given[key] = [...new Set(names)];
  });
  const jobs = {};
  for (const job of Object.keys(JOBS)) jobs[job] = given[job] ?? [];
  return { jobs, productionOnly: given[PRODUCTION_ONLY] ?? [] };
}

/** The project's list, or null when it has none. */
export function readSecrets(root) {
  const path = join(root, SECRETS_LIST);
  return existsSync(path) ? parseSecrets(readFileSync(path, 'utf8')) : null;
}

// Assembled at runtime: this file is shipped, and a literal marker would be a block.
const MARK = `project-owned${':'}`;
const BLOCK_BEGIN = new RegExp(`^(\\s*)# ${MARK} begin — the secrets ${SECRETS_LIST.replace('.', '\\.')} lists for (.+?)\\s*$`);
const BLOCK_END = new RegExp(`^\\s*# ${MARK} end\\s*$`);
const EVERY_SECRET = '${{ toJSON(secrets) }}';

/** GitHub holds every secret's name in capitals and finds it by any spelling, so names compare so. */
const sameSecret = (a, b) => a.toUpperCase() === b.toUpperCase();

const namesFor = (list, jobs) => [...new Set(jobs.flatMap((job) => list.jobs[job]))];

/** The value of a `TROPIS_SECRETS` line serving `jobs`, as YAML. */
function payload(list, jobs) {
  if (list === null) return EVERY_SECRET;
  return `'{${namesFor(list, jobs).map((name) => `"${name}": \${{ toJSON(secrets.${name}) }}`).join(', ')}}'`;
}

/**
 * `text` with each block of secrets filled from the list, or with every secret when `list` is
 * null. A text with no such block comes back as it is.
 * @param {string} text a workflow file
 * @param {ReturnType<typeof parseSecrets> | null} list
 */
export function fillBlocks(text, list) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    out.push(lines[i]);
    const begin = BLOCK_BEGIN.exec(lines[i]);
    if (begin === null) continue;
    const jobs = begin[2].split(',').map((job) => job.trim());
    const unknown = jobs.find((job) => !Object.hasOwn(JOBS, job));
    if (unknown !== undefined) throw new SecretsError(`a block of secrets names no job ${unknown}`);
    let end = i + 1;
    while (end < lines.length && !BLOCK_END.test(lines[end])) end += 1;
    if (end === lines.length) throw new SecretsError(`the block of secrets for ${begin[2]} has no end line`);
    out.push(`${begin[1]}TROPIS_SECRETS: ${payload(list, jobs)}`);
    i = end - 1;
  }
  return out.join('\n');
}

function workflowFiles(root) {
  const dir = join(root, WORKFLOWS);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).sort()
    .map((name) => ({ path: `${WORKFLOWS}/${name}`, text: readFileSync(join(dir, name), 'utf8') }));
}

/** Fills the blocks of every workflow of the project. Returns the paths it changed. */
export function writeBlocks(root) {
  const list = readSecrets(root);
  const filled = workflowFiles(root).map(({ path, text }) => ({ path, text, next: fillBlocks(text, list) }));
  const changed = filled.filter(({ text, next }) => next !== text);
  for (const { path, next } of changed) writeFileSync(join(root, path), next);
  return changed.map(({ path }) => path);
}

const inActions = () => process.env.GITHUB_ACTIONS === 'true';
const warned = new Set();

/**
 * A warning on the run, once per text, on stderr: `plan` prints its answer on stdout. Written
 * past process.stderr, whose text becomes a failing command's annotation. Nothing outside
 * GitHub Actions.
 */
export function warnOnRun(message) {
  if (!inActions() || warned.has(message)) return;
  warned.add(message);
  writeSync(2, `::warning::${message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}\n`);
}

/** Warns that every script gets every secret, where the project keeps no list. */
export function warnNoList(root) {
  if (existsSync(join(root, SECRETS_LIST))) return;
  warnOnRun(`This project has no ${SECRETS_LIST}, so each of its pipeline scripts receives every secret of the repository. List what each one needs: node .tropis/scripts/stage-secrets.mjs propose drafts the list.`);
}

/**
 * The environment for one of the project's scripts: this process's own, and from the JSON
 * object in `TROPIS_SECRETS` each secret not already set there. With a list, only those it
 * gives `job`, and the run's token only when it gives `github_token`, then as GH_TOKEN too,
 * where `gh` reads it. The payload itself is never passed on. Outside a workflow, where there is no payload, nothing
 * is taken away.
 * @param {string} root
 * @param {string | undefined} job a name of JOBS; any other gets nothing once there is a list
 * @returns {NodeJS.ProcessEnv} Throws SecretsError on a wrong list or payload.
 */
export function scriptEnv(root, job) {
  const env = { ...process.env };
  const raw = env.TROPIS_SECRETS;
  delete env.TROPIS_SECRETS;
  if (raw === undefined) return env;
  let given = null;
  try {
    given = JSON.parse(raw);
  } catch {
    // Refused below, with what is JSON and no object.
  }
  if (given === null || typeof given !== 'object' || Array.isArray(given)) {
    throw new SecretsError('TROPIS_SECRETS is not a JSON object');
  }
  const list = readSecrets(root);
  const names = list === null ? Object.keys(given) : list.jobs[job] ?? [];
  if (list !== null && !names.includes(RUN_TOKEN)) {
    for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', RUN_TOKEN]) delete env[name];
  }
  const absent = [];
  for (const name of names) {
    const value = Object.hasOwn(given, name) ? given[name] : null;
    if (list !== null && (value === null || value === '')) absent.push(name);
    if (name === 'TROPIS_SECRETS' || env[name] !== undefined || value === null || (list !== null && value === '')) continue;
    env[name] = String(value);
  }
  if (list !== null && env.GH_TOKEN === undefined && env[RUN_TOKEN] !== undefined) env.GH_TOKEN = env[RUN_TOKEN];
  if (absent.length > 0) {
    warnOnRun(`${SECRETS_LIST} lists ${absent.join(', ')} for ${job}, and this step was given no such secret. Check the name, or add the secret to the repository, or to the GitHub environment where this job runs in one.${job === 'install' ? ' A workflow of your own needs a step that runs pipeline.mjs install, copied with its block from .github/workflows/tropis-*.yml.' : ''} A pull request from a fork is given none.`);
  }
  return env;
}

/** Whether a script installs packages itself, with one of the package managers named below. */
export function installsPackages(text) {
  const options = String.raw`(?:\s+-[^\s=]+(?:=\S+|\s+[^-\s;&|]\S*)?)*`;
  const command = new RegExp(
    String.raw`(?:^|[;&|(]|\s)(?:npm${options}\s+(?:ci|install|i|clean-install|install-clean|add)|(?:pnpm|yarn|bun)${options}\s+(?:install|i|add)|(?:pip3?|bundle|composer|poetry)${options}\s+install|uv${options}\s+sync)(?=$|[\s;&|)])`
    // Yarn alone installs too.
    + String.raw`|(?:^|[;&|(])\s*yarn(?:\s+--(?:frozen-lockfile|immutable|production|silent|non-interactive|check-files))*\s*(?=$|[;&|])`,
  );
  return withoutComments(text).split('\n').some((line) => command.test(line));
}

const withoutComments = (text) => text.split('\n').filter((line) => !/^\s*(#|\/\/|\*|\/\*)/.test(line)).join('\n');

/** Secrets, but for the run's token, that both a pull request and a deploy or publication get. */
export function sharedSecrets(list) {
  const reach = (kind) => {
    const found = new Map();
    for (const [job, names] of Object.entries(list.jobs)) {
      if (!JOBS[job][kind]) continue;
      for (const name of names) {
        const key = name.toUpperCase();
        found.set(key, { name, jobs: [...(found.get(key)?.jobs ?? []), job] });
      }
    }
    return found;
  };
  const ships = reach('ships');
  return [...reach('pull')]
    .filter(([key, { name }]) => name !== RUN_TOKEN && ships.has(key) && !list.productionOnly.some((marked) => sameSecret(marked, name)))
    .map(([key, { name, jobs }]) => `${name} reaches a pull request's build (${jobs.join(', ')}) and ${ships.get(key).jobs.join(', ')}. Where production uses it too, a secret of its own for tests keeps the two apart; mark it ${PRODUCTION_ONLY} once they are.`);
}

const RUNS_PROJECT_SCRIPT = /pipeline\.mjs\s+(run|branch|staging|install)\b|user-docs\.mjs\s+publish\b|\bpipeline\/[\w./-]+\.sh\b/;
const RUNS_OWN = /pipeline\.mjs\s+run-own\b/;
const RUNS_LISTED_JOB = /pipeline\.mjs\s+(run(?!-own)|branch|staging|install)\b|user-docs\.mjs\s+publish\b/;
// An index that is no literal brings in the whole context too.
const TAKES_EVERY_SECRET = /\btoJSON\s*\(\s*secrets\s*\)|\bsecrets\s*\[\s*[^'"\s]|\bsecrets\s*\.\s*\*/i;

/**
 * What is wrong with the project's secrets, one line each. A project with no list is held only
 * to blocks that say so.
 * @param {string} root
 * @returns {Promise<string[]>}
 */
export async function secretsProblems(root) {
  let list;
  try {
    list = readSecrets(root);
  } catch (e) {
    if (e instanceof SecretsError) return [e.message];
    throw e;
  }
  const problems = [];
  const files = workflowFiles(root);
  for (const { path, text } of files) {
    try {
      if (fillBlocks(text, list) !== text) {
        problems.push(`${path} does not hold what ${list === null ? 'a project without a list has' : `${SECRETS_LIST} says`}. Run node .tropis/scripts/stage-secrets.mjs write and commit the result.`);
      }
    } catch (e) {
      if (!(e instanceof SecretsError)) throw e;
      problems.push(`${path}: ${e.message}`);
    }
  }
  if (list === null) return problems;
  const { default: YAML } = await import('./load-yaml.mjs');
  for (const { path, text } of files) {
    let doc;
    try {
      doc = YAML.parse(fillBlocks(text, list));
    } catch {
      continue; // GitHub refuses a workflow it cannot parse, and a block's error is named above.
    }
    for (const [id, job] of Object.entries(doc?.jobs ?? {})) {
      const runs = (Array.isArray(job?.steps) ? job.steps : []).map((step) => String(step?.run ?? '')).filter((run) => RUNS_PROJECT_SCRIPT.test(run));
      if (runs.length === 0) continue;
      if (!TAKES_EVERY_SECRET.test(JSON.stringify([doc.env, job]))) continue;
      problems.push(`${path}: job ${id} runs a script of the project and takes every secret. ${runs.every((run) => RUNS_OWN.test(run) && !RUNS_LISTED_JOB.test(run)) ? 'Name each one the step needs under its env, as in APP_PASSWORD: ${{ secrets.APP_PASSWORD }}, and in the --secrets of run-own.' : `Copy the block of the same step from .github/workflows/tropis-*.yml, its two marker lines included, and run node .tropis/scripts/stage-secrets.mjs write.`}`);
    }
  }
  for (const name of list.productionOnly) {
    const jobs = Object.keys(JOBS).filter((job) => JOBS[job].pull && list.jobs[job].some((given) => sameSecret(given, name)));
    if (jobs.length > 0) {
      problems.push(`${name} is marked ${PRODUCTION_ONLY} in ${SECRETS_LIST} and listed for ${jobs.join(', ')}, which a pull request's build runs. Take it off there, or give those jobs a secret of their own.`);
    }
  }
  return problems;
}

// Variables a shell, Node.js or a runner sets, never a secret of the project.
const NOT_SECRETS = /^(PATH|HOME|PWD|OLDPWD|USER|SHELL|LANG|TERM|IFS|CI|TMPDIR|OSTYPE|HOSTNAME|SECONDS|RANDOM|LINENO|UID|EUID|PPID|NODE_ENV|NODE_OPTIONS|DEBUG|OPTARG|OPTIND|REPLY|FUNCNAME|PIPESTATUS|LC_\w+|BASH\w*|GITHUB_\w+|RUNNER_\w+|TROPIS_\w+|ACTIONS_\w+|npm_\w+)$/;
const NAME = '[A-Za-z_][A-Za-z0-9_]*';

/** The variables a text reads, by the ways shell, Node.js, Python and Ruby read one. */
function variablesRead(text) {
  const found = new Set();
  const patterns = [
    new RegExp(String.raw`\$\{?([A-Z][A-Z0-9_]+)\b`, 'g'),
    new RegExp(String.raw`\benv\.(${NAME})`, 'g'),
    new RegExp(String.raw`\b(?:env|environ|ENV)\[['"](${NAME})['"]\]`, 'g'),
    new RegExp(String.raw`\b(?:getenv|environ\.get|ENV\.fetch)\(\s*['"](${NAME})['"]`, 'g'),
  ];
  for (const pattern of patterns) for (const match of text.matchAll(pattern)) found.add(match[1]);
  return found;
}

const names = (text, name) => new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(text);

/**
 * The texts a script runs, as far as reading can tell: the script, each file of the project
 * whose path it names, from the root or from its own folder, and each npm script it runs, and
 * so on from those. `files` are the files whose text was read.
 */
function reachedTexts(root, tracked, scripts) {
  const seen = new Set();
  const texts = [];
  const files = [];
  const queue = scripts.filter((path) => tracked.has(path));
  const read = (path) => readFileSync(join(root, path), 'utf8');
  const queueNamed = (text, folder) => {
    for (const [token] of text.matchAll(/[\w@./-]+/g)) {
      for (const base of ['', folder]) {
        const path = normalize(join(base, token));
        for (const candidate of [path, `${path}.js`, `${path}.mjs`, `${path}.ts`, `${path}.sh`]) {
          if (tracked.has(candidate) && !seen.has(candidate) && !candidate.startsWith('.tropis/')) queue.push(candidate);
        }
      }
    }
    for (const [, name] of text.matchAll(/\bnpm(?:\s+-{1,2}\S+(?:\s+[^-\s]\S*)?)*\s+(?:run(?:-script)?\s+)?([\w:.-]+)/g)) {
      for (const file of tracked) {
        if (!/(^|\/)package\.json$/.test(file) || file.startsWith('.tropis/') || seen.has(`${file}#${name}`)) continue;
        seen.add(`${file}#${name}`);
        let command;
        try {
          command = JSON.parse(read(file)).scripts?.[name];
        } catch {
          continue;
        }
        if (typeof command !== 'string') continue;
        texts.push(command);
        queueNamed(command, dirname(file));
      }
    }
  };
  while (queue.length > 0) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    if (!/(\.(sh|bash|[cm]?[jt]sx?|py|rb|json|ya?ml|toml)|(^|\/)[^./]+)$/.test(path) || /(^|\/)(package(-lock)?|npm-shrinkwrap)\.json$/.test(path)) continue;
    const text = withoutComments(read(path));
    texts.push(text);
    files.push(path);
    queueNamed(text, dirname(path));
  }
  return { texts, files };
}

const callsGh = (text) => /(^|[\s;&|(])gh\s+[a-z]/m.test(text);

/**
 * The first list, drafted from what the project's scripts use.
 * @param {string} root
 * @param {string[] | null} secrets the names the repository has, or null when they are not known
 * @returns {{ jobs: Record<string, string[]>, ask: string[] }} `ask` is what reading cannot settle
 */
export function draftSecrets(root, secrets) {
  const listed = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (listed.status !== 0) throw new SecretsError(`git ls-files failed: ${listed.stderr.trim()}`);
  const tracked = new Set(listed.stdout.split('\0').filter((path) => path !== '' && existsSync(join(root, path))));
  const known = secrets?.filter((name) => name.toLowerCase() !== RUN_TOKEN) ?? null;
  const ask = [];
  const jobs = {};
  const guessed = new Set();
  const reached = new Set();
  for (const [job, { scripts, needs }] of Object.entries(JOBS)) {
    jobs[job] = [];
    if (needs !== undefined && !tracked.has(needs)) continue;
    const { texts, files } = reachedTexts(root, tracked, scripts);
    for (const path of files) reached.add(path);
    if (texts.length === 0) continue;
    const all = texts.join('\n');
    if (known !== null) {
      jobs[job] = known.filter((name) => names(all, name));
    } else {
      jobs[job] = [...variablesRead(all)]
        .filter((name) => !NOT_SECRETS.test(name) && !/^(GH_TOKEN|github_token)$/.test(name))
        .filter((name) => !new RegExp(`(^|[\\s;(])${name}=`, 'm').test(all))
        .sort();
      for (const name of jobs[job]) guessed.add(name);
    }
    const token = /(?<![A-Za-z0-9_])(github_token|GITHUB_TOKEN|GH_TOKEN)(?![A-Za-z0-9_])/.test(all)
      || callsGh(all);
    if (token) jobs[job].push(RUN_TOKEN);
  }
  if (known === null && guessed.size > 0) {
    ask.push(`The names of the repository's secrets were not given, so these are only variables the scripts read and nothing in them sets. Which are secrets? ${[...guessed].sort().join(', ')}. Take the others off, and see whether another job runs a file that names one that stays.`);
  }
  const drafted = new Set(Object.values(jobs).flat());
  for (const name of known ?? []) {
    const found = spawnSync('git', ['grep', '-lwF', '-e', name, '--', '.', ':!.tropis', ':!.claude'], { cwd: root, encoding: 'utf8' });
    const all = found.stdout.split('\n').filter((path) => path !== '');
    // A file a script was seen to run is in the draft; prose, workflows and sample settings run nothing.
    const files = drafted.has(name)
      ? all.filter((path) => !reached.has(path) && !/\.(md|mdx|txt|example|sample)$|^\.github\//.test(path))
      : all;
    const some = `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}`;
    if (drafted.has(name)) {
      if (files.length > 0) ask.push(`${name}: these files name it too, and no pipeline script was seen to run them: ${some}. Does a job the draft does not give it to run them?`);
      continue;
    }
    ask.push(files.length > 0
      ? `${name}: no pipeline script was seen to use it, and these files name it: ${some}. Which jobs run them?`
      : `${name}: no file of the project names it. Does a pipeline script still need it, under this name?`);
  }
  for (const name of [...drafted, ...(known ?? [])].filter((n, i, every) => every.indexOf(n) === i)) {
    if (!/PROD/i.test(name)) continue;
    const pulled = Object.keys(JOBS).filter((job) => JOBS[job].pull && jobs[job].includes(name));
    ask.push(pulled.length > 0
      ? `${name} looks like production's, and ${pulled.join(', ')} use it, which a pull request's build runs. Is that meant?`
      : `${name} looks like production's. Mark it ${PRODUCTION_ONLY}, so that the check fails if a pull request's build is ever given it?`);
  }
  for (const [job, { scripts }] of Object.entries(JOBS)) {
    if (job === 'install' || job === 'one-test' || job === 'end-to-end-main') continue;
    for (const path of scripts.filter((script) => tracked.has(script) && installsPackages(readFileSync(join(root, script), 'utf8')))) {
      ask.push(`${path} installs packages itself, so each package's own install script sees the secrets of ${job}. Move the install to pipeline/install.sh, which runs before any of them is present?`);
    }
  }
  return { jobs, ask };
}

const LIST_HEAD = `# The secrets each of this project's pipeline scripts receives, by name: a line for each job,
# <job>: NAME, NAME. A job with nothing after the colon, or with no line, gets none.
# ${RUN_TOKEN} is GitHub's own token for the run. production-only: NAME marks a secret no pull
# request's build may be given. After a change, run
# node .tropis/scripts/stage-secrets.mjs write and commit the workflows it fills.
`;

/** A list as text, every job on a line of its own. */
export const listText = (jobs) => `${LIST_HEAD}${Object.entries(jobs).map(([job, given]) => `${job}:${given.length > 0 ? ` ${given.join(', ')}` : ''}\n`).join('')}`;

function proposeCommand(root, secrets) {
  if (existsSync(join(root, SECRETS_LIST))) {
    process.stdout.write(`This project already has ${SECRETS_LIST}. Change it there, then run node .tropis/scripts/stage-secrets.mjs write.\n`);
    return 0;
  }
  const { jobs, ask } = draftSecrets(root, secrets);
  process.stdout.write([
    `A draft of ${SECRETS_LIST}, from what the scripts were seen to use:`,
    '',
    listText(jobs),
    ask.length > 0 ? 'Ask the developer, and change the draft by the answers:' : 'Nothing in it was unclear.',
    ...ask.map((line) => `- ${line}`),
    '',
    'Show the developer the draft before writing it: once the file exists, a script gets only what its',
    'line names. Then write the file, run node .tropis/scripts/stage-secrets.mjs write to fill the',
    'workflows from it, run node .tropis/scripts/stage-secrets.mjs check, and commit the file and the',
    'workflows together. Never print the value of a secret.',
    '',
  ].join('\n'));
  return 0;
}

const USAGE = 'usage: node .tropis/scripts/stage-secrets.mjs write | check | propose [--secrets <NAME,NAME>]\n';

async function main(args) {
  const [command, ...rest] = args;
  let secrets = null;
  if (command === 'propose' && rest.length === 2 && rest[0] === '--secrets') {
    secrets = rest[1].split(/[\s,]+/).filter((name) => name !== '');
    if (secrets.some((name) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name))) {
      process.stderr.write(USAGE);
      return 2;
    }
  } else if (!['write', 'check', 'propose'].includes(command) || rest.length > 0) {
    process.stderr.write(USAGE);
    return 2;
  }
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  const root = top.status === 0 ? top.stdout.trim() : join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  if (command === 'propose') return proposeCommand(root, secrets);
  if (command === 'write') {
    const changed = writeBlocks(root);
    process.stdout.write(changed.length > 0
      ? `stage-secrets: filled ${changed.join(', ')}\n`
      : 'stage-secrets: every workflow already holds what the list says\n');
    return 0;
  }
  const problems = await secretsProblems(root);
  if (problems.length > 0) {
    process.stderr.write(problems.map((line) => `stage-secrets: ${line}\n`).join(''));
    return 1;
  }
  const list = readSecrets(root);
  process.stdout.write(list === null
    ? `stage-secrets: no ${SECRETS_LIST}, so every script receives every secret\n`
    : `stage-secrets: each script receives what ${SECRETS_LIST} lists for it\n`);
  for (const line of list === null ? [] : sharedSecrets(list)) process.stdout.write(`stage-secrets: ${line}\n`);
  return 0;
}

// A symlink or a relative path still counts as this file. A missing argv[1]
// (the module was imported) does not.
const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof SecretsError)) throw e;
    process.stderr.write(`stage-secrets: ${e.message}\n`);
    process.exitCode = 1;
  }
}
