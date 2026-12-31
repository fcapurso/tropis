#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * The steps of a project's own workflows that upload files, checked against the ones the
 * project approved (framework/DECISIONS.md, FW-167).
 *
 * usage: workflow-uploads.mjs list | record
 *
 *   list    Each such step, approved or not, and each entry that approves nothing any
 *           more. Exit 1 when one is not approved.
 *   record  Writes the project's first record, `allowedUploads` in .tropis/project.json,
 *           with every upload it has today. Changes nothing where there is a record.
 *
 * An entry is `{ "file", "step", "uploads", "reason" }` and approves that step for what it
 * uploads: another path, or another command line, needs an entry of its own. A new version
 * of the action does not. A step that passes values to a local action or workflow which
 * uploads files is listed too, with those values: they may be what is uploaded.
 *
 * What counts as an upload is the lists below, not every way out: a script the step
 * starts is not read, and neither is another repository's action or workflow, which is
 * judged by its name, nor where a variable in a command line got its value. The workflows Tropis ships are left out, since its own guards check
 * them; so a project's edit of one is found by the installed-files check instead.
 *
 * Read by .tropis/guards/own-workflow-uploads.test.js, and by take-version.mjs, which runs
 * where no package is installed: the functions take the yaml package as an argument.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHIPPED_PATHS } from './installed-files.js';
import { keysIn } from './known-keys.mjs';

export const SETTINGS = '.tropis/project.json';
export const KEY = 'allowedUploads';
const USAGE = 'usage: workflow-uploads.mjs list | record\n';
const WORKFLOWS = '.github/workflows';
const FIELDS = ['file', 'step', 'uploads', 'reason'];

/** Actions that take files elsewhere under a name that does not say "upload". */
const ACTIONS = new Set([
  'softprops/action-gh-release', 'ncipollo/release-action', 'peaceiris/actions-gh-pages',
  'jamesives/github-pages-deploy-action', 'crazy-max/ghaction-github-pages',
  'codecov/codecov-action', 'coverallsapp/github-action', 'nwtgck/actions-netlify',
  'amondnet/vercel-action', 'cloudflare/pages-action', 'cloudflare/wrangler-action',
  'firebaseextended/action-hosting-deploy', 'azure/static-web-apps-deploy', 'azure/webapps-deploy',
  'appleboy/scp-action', 'easingthemes/ssh-deploy', 'burnett01/rsync-deployments',
  'samkirkland/ftp-deploy-action', 'jakejarvis/s3-sync-action',
]);

// A line that could go either way, such as `aws s3 cp`, counts: asking once costs less.
const COMMANDS = [
  /\bgh\s+(?:release\s(?:.*\s)?(?:create|upload)|gist\s+create)\b/,
  /\bcurl(?:\.exe)?\s(?:.*\s)?(?:-(?![A-Za-z]*X)[A-Za-z]*[TF]|--upload-file\b|--form(?=[\s=])|(?:-[A-Za-z]*d|--data(?:-binary|-ascii|-urlencode)?|--json)[\s=]*["']?[\w.-]*@)/,
  /\bwget\s(?:.*\s)?--(?:post|body)-file\b/,
  /\baws\s(?:.*\s)?(?:s3\s(?:.*\s)?(?:cp|sync|mv)|s3api\s+(?:put-object|upload-part))\b/,
  /\bgsutil\s(?:.*\s)?(?:cp|rsync|mv)\b/,
  /\bgcloud\s(?:.*\s)?storage\s+(?:cp|rsync|mv)\b/,
  /\baz\s+storage\s.*\bupload(?:-batch)?\b/,
  /\brclone\s(?:.*\s)?(?:copy|copyto|sync|move|moveto|rcat)\b/,
  /\bazcopy\s+(?:copy|cp|sync)\b/,
  /(?:^|[\s;&|("'/])(?:scp|sftp|rsync)\s/,
];
const SCRIPT_UPLOAD = /upload/i;

/** Values left out of what is approved: a secret, and a published action's inputs that say neither which files go nor where. */
const SECRET = /token|secret|password|passphrase|(?:api|access|private)[-_]?key/i;
const SETTING = /^(?:name|if-no-files-found|retention-days|compression-level|overwrite)$/;

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => typeof v === 'string' && v.trim() !== '';
const oneLine = (text) => String(text).trim().split(/\s*\n\s*/).join(', ').replace(/[\p{Cc}\s]+/gu, ' ');

/** The action a `uses` names, without its version: `actions/upload-artifact`. */
const actionOf = (uses) => uses.trim().split('@')[0];

/** `text` in one line, without the keys known by their shape: it is printed, and committed. */
function shownText(text) {
  let shown = oneLine(text);
  for (const { kind, value } of [...keysIn(shown)]) shown = shown.replaceAll(value, `<${kind}>`);
  return shown;
}

/** The values a step gives in `with` or `env` that may say what is uploaded, in one line. */
const given = (values, leftOut = SECRET) => Object.entries(isMap(values) ? values : {})
  .filter(([key, value]) => !SECRET.test(key) && !leftOut.test(key) && !isMap(value) && value !== null)
  .map(([key, value]) => `${key}: ${shownText(value)}`).join('; ');

/** What a step runs, with the values it gives it. */
function withValues(step) {
  // An input of a local action may have any name: `name` can be the path there.
  const inputs = given(step.with, step.uses.trim().startsWith('./') ? SECRET : SETTING);
  const parts = [['with', inputs], ['env', given(step.env)]].filter(([, values]) => values !== '');
  return [actionOf(step.uses), ...parts.map(([key, values]) => `${key} ${values}`)].join(' ');
}

function isUploadAction(action) {
  const name = action.toLowerCase();
  // The owner's name says nothing of what the action does.
  return ACTIONS.has(name) || name.split('/').slice(1).join('/').includes('upload');
}

/** Each command of a script that uploads, one line for each, its continued lines joined. */
function uploadLines(script) {
  // Comments go first: no shell continues one, whatever character it ends in.
  return script.split(/\r?\n/).filter((line) => !line.trim().startsWith('#')).join('\n')
    .replace(/(?:\\|(?<=\s)`)\n/g, ' ').split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter((line) => COMMANDS.some((command) => command.test(line)));
}

/** What a step, or a job that calls a workflow, uploads, in one line; null for nothing. */
export function uploadsOf(step) {
  if (!isMap(step)) return null;
  if (filled(step.uses)) {
    const action = actionOf(step.uses);
    if (action.toLowerCase() === 'actions/github-script') {
      const script = String(step.with?.script ?? '').trim();
      const lines = script.split('\n').map((line) => line.trim())
        .filter((line) => !line.startsWith('//') && SCRIPT_UPLOAD.test(line));
      // The file may be named on another line than the call, so the whole script is approved.
      const hash = createHash('sha256').update(script).digest('hex').slice(0, 12);
      const env = given(step.env);
      return lines.length > 0 ? `${action}: ${shownText(lines.join('\n'))} (script ${hash})${env === '' ? '' : ` env ${env}`}` : null;
    }
    if (action.startsWith('./') || !isUploadAction(action)) return null;
    return withValues(step);
  }
  if (!filled(step.run)) return null;
  const lines = uploadLines(step.run);
  if (lines.length === 0) return null;
  // Every variable of the step, since a command can read one it does not name, such as GH_REPO.
  const values = given(step.env);
  const folder = filled(step['working-directory']) ? ` in ${shownText(step['working-directory'])}` : '';
  return `${shownText(lines.join('; '))}${folder}${values === '' ? '' : ` env ${values}`}`;
}

const nameOf = (step) => [step.name, step.id].find(filled)?.trim()
  ?? (filled(step.uses) ? actionOf(step.uses) : 'a step with no name');

function stepsIn(steps, before) {
  return (Array.isArray(steps) ? steps : []).filter(isMap)
    .map((step) => ({ step: `${before}${oneLine(nameOf(step))}`, what: step }));
}

/** The file of the local action or workflow a `uses` names, from the project's root; null for any other. */
function localFile(root, uses) {
  if (!filled(uses) || !uses.trim().startsWith('./')) return null;
  const path = posix.normalize(uses.trim());
  if (path.startsWith('..')) return null;
  const files = /\.ya?ml$/.test(path) ? [path] : ['action.yml', 'action.yaml'].map((name) => posix.join(path, name));
  return files.find((file) => existsSync(join(root, file)) && !SHIPPED_PATHS.includes(file)) ?? null;
}

/**
 * Every step that uploads, in the project's own workflows and in the local actions they
 * use, and every step that passes one of these its values, by file and then in the order written.
 * @param {string} root
 * @param {{ parse: (text: string) => unknown }} YAML the yaml package
 * @returns {{ steps: { file: string, step: string, uploads: string }[], unread: string[] }}
 *   `unread`: the files that are not valid YAML
 */
export function uploadSteps(root, YAML) {
  const folder = join(root, WORKFLOWS);
  const waiting = (existsSync(folder) ? readdirSync(folder) : [])
    .filter((name) => /\.ya?ml$/.test(name)).sort()
    .map((name) => `${WORKFLOWS}/${name}`)
    .filter((file) => !SHIPPED_PATHS.includes(file));
  const seen = new Set(waiting);
  const all = [];
  const unread = [];
  for (let file = waiting.shift(); file !== undefined; file = waiting.shift()) {
    let doc;
    try {
      doc = YAML.parse(readFileSync(join(root, file), 'utf8'));
    } catch {
      unread.push(file);
      continue;
    }
    if (!isMap(doc)) continue;
    const jobs = isMap(doc.jobs) ? Object.entries(doc.jobs).filter(([, job]) => isMap(job)) : [];
    const found = [
      // A job may call another repository's workflow, which has no steps here.
      ...jobs.flatMap(([id, job]) => [...(filled(job.uses) ? [{ step: id, what: job }] : []), ...stepsIn(job.steps, `${id} / `)]),
      ...(isMap(doc.runs) ? stepsIn(doc.runs.steps, '') : []),
    ];
    for (const { step, what } of found) {
      const calls = localFile(root, what.uses);
      all.push({ file, step, uploads: uploadsOf(what), calls, passes: calls !== null && `${given(what.with)}${given(what.env)}` !== '', what });
      if (calls !== null && !seen.has(calls)) {
        seen.add(calls);
        waiting.push(calls);
      }
    }
  }
  // The files with an upload in them, or in a local action or workflow they use.
  const uploading = new Set(all.filter(({ uploads }) => uploads !== null).map(({ file }) => file));
  for (let before = -1; before < uploading.size;) {
    before = uploading.size;
    for (const { file, calls } of all) if (uploading.has(calls)) uploading.add(file);
  }
  const steps = all
    .map(({ file, step, uploads, calls, passes, what }) => ({
      file, step, uploads: uploads ?? (passes && uploading.has(calls) ? withValues(what) : null),
    }))
    .filter(({ uploads }) => uploads !== null);
  return { steps, unread };
}

const same = (a, b) => a.file === b.file && a.step === b.step && a.uploads === b.uploads;

/**
 * The entries of a project's settings, and what is wrong with them. An entry with a fault
 * approves nothing.
 * @param {string | null} text
 * @returns {{ allowed: { file: string, step: string, uploads: string, reason: string }[], faults: string[] }}
 */
export function allowedUploads(text) {
  const where = `"${KEY}" in ${SETTINGS}`;
  if (text === null) return { allowed: [], faults: [] };
  let listed;
  try {
    listed = JSON.parse(text)?.[KEY];
  } catch {
    return { allowed: [], faults: [`${where} cannot be read: the file is not valid JSON`] };
  }
  if (listed === undefined) return { allowed: [], faults: [] };
  if (!Array.isArray(listed)) return { allowed: [], faults: [`${where} must be a list`] };
  const allowed = [];
  const faults = [];
  listed.forEach((entry, i) => {
    const missing = isMap(entry) ? FIELDS.filter((key) => !filled(entry[key])) : FIELDS;
    if (missing.length > 0) faults.push(`${where}: entry ${i + 1} has no ${missing.join(', no ')}`);
    else if (!/[\p{L}\p{N}]/u.test(entry.reason)) faults.push(`${where}: entry ${i + 1} gives no reason in words`);
    else allowed.push(entry);
  });
  return { allowed, faults };
}

const settingsText = (root) => (existsSync(join(root, SETTINGS)) ? readFileSync(join(root, SETTINGS), 'utf8') : null);

/** What to say of one step nobody approved: where it is, what it uploads, and how to approve it. */
export function notApproved({ file, step, uploads }) {
  return `${file}, step "${step}": uploads files and nobody has approved it (${uploads}). `
    + 'Have a person look at what these files can hold, since whoever can read the upload can read them. '
    + `To approve it, add this entry to the list "${KEY}" in ${SETTINGS}, with the reason, and commit it: `
    + JSON.stringify({ file, step, uploads, reason: '' });
}

/** What to say of a file whose uploads nobody knows. */
export const unreadText = (file) => `${file}: not valid YAML, so what it uploads was not read`;

/** Each step once, though a job may hold two that read the same. */
const distinct = (steps) => steps.filter((step, i) => steps.findIndex((other) => same(step, other)) === i);

/**
 * @param {string} root
 * @param {{ parse: (text: string) => unknown }} YAML
 * @returns {string[]} what is wrong with the record, the files that cannot be read, then
 *   each step that uploads with no approval
 */
export function projectFindings(root, YAML) {
  const { steps, unread } = uploadSteps(root, YAML);
  const { allowed, faults } = allowedUploads(settingsText(root));
  return [
    ...faults,
    ...unread.map(unreadText),
    ...distinct(steps).filter((step) => !allowed.some((entry) => same(entry, step))).map(notApproved),
  ];
}

/**
 * Writes the project's first record: every upload it has today, each with `reason`.
 * @returns {{ steps: { file: string, step: string, uploads: string }[], unread: string[] } | null}
 *   what was recorded, and the files that are not valid YAML; null, and nothing written,
 *   where the project has a record or settings that are no object
 */
export function recordFirst(root, YAML, reason) {
  const settings = JSON.parse(settingsText(root) ?? '{}');
  if (!isMap(settings) || settings[KEY] !== undefined) return null;
  const { steps: all, unread } = uploadSteps(root, YAML);
  const steps = distinct(all);
  // Written when there are none too: a second record would approve what was added since.
  writeFileSync(join(root, SETTINGS), `${JSON.stringify({ ...settings, [KEY]: steps.map((step) => ({ ...step, reason })) }, null, 2)}\n`);
  return { steps, unread };
}

/** One recorded or listed step, for a person to read. */
export const shownStep = ({ file, step, uploads }) => `${file}, step "${step}": ${uploads}`;

function list(root, YAML) {
  const { steps } = uploadSteps(root, YAML);
  const { allowed } = allowedUploads(settingsText(root));
  const lines = [];
  for (const step of distinct(steps)) {
    const entry = allowed.find((candidate) => same(candidate, step));
    if (entry) lines.push(`${shownStep(step)} — approved: ${oneLine(entry.reason)}`);
  }
  for (const entry of allowed) {
    if (!steps.some((step) => same(entry, step))) lines.push(`${shownStep(entry)} — approved, and no longer there: remove the entry`);
  }
  const findings = projectFindings(root, YAML);
  if (lines.length + findings.length === 0) lines.push("No step of the project's own workflows uploads files.");
  if (lines.length > 0) process.stdout.write(`${lines.join('\n')}\n`);
  if (findings.length > 0) process.stderr.write(`${findings.join('\n')}\n`);
  return findings.length > 0 ? 1 : 0;
}

function record(root, YAML) {
  if (!isMap(JSON.parse(settingsText(root) ?? '{}'))) throw new Error(`${SETTINGS} must hold an object`);
  const recorded = recordFirst(root, YAML, 'there before this check was; nobody has looked at it yet');
  if (recorded === null) {
    process.stdout.write(`${SETTINGS} already has a list "${KEY}", so nothing was recorded.\n`);
    return 0;
  }
  const { steps, unread } = recorded;
  for (const file of unread) process.stdout.write(`${unreadText(file)}\n`);
  if (steps.length === 0) process.stdout.write(`No step of the project's own workflows uploads files; ${SETTINGS} says so.\n`);
  else {
    process.stdout.write(`Recorded in ${SETTINGS}, for a person to look at:\n${steps.map((step) => `  ${shownStep(step)}\n`).join('')}`);
  }
  return 0;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) (async () => {
  const [command, ...rest] = process.argv.slice(2);
  const commands = { list, record };
  if (!Object.hasOwn(commands, command ?? '') || rest.length > 0) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
    return;
  }
  const { default: YAML } = await import('./load-yaml.mjs');
  const root = resolve(fileURLToPath(import.meta.url), '../../..');
  try {
    process.exitCode = commands[command](root, YAML);
  } catch (error) {
    process.stderr.write(`workflow-uploads: ${error instanceof SyntaxError ? `${SETTINGS} is not valid JSON` : error.message}\n`);
    process.exitCode = 1;
  }
})();
