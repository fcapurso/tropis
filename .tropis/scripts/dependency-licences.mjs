// Shared machinery: no part of this file is project-owned.
/**
 * Checks every production dependency in the project's npm lock files against
 * allowed-licences.yaml, and compares THIRD-PARTY-NOTICES.md with them. It reads lock
 * files, not the installed tree, so it runs where only .tropis/ is installed.
 * Development-only dependencies are not checked. `notices` writes the notices file from
 * the installed tree, since licence text is not in a lock file. A project without
 * allowed-licences.yaml is not checked.
 *
 * Installed at .tropis/scripts/ and called by .tropis/guards/dependency-licences.test.js
 * and by `npm --prefix .tropis run notices`.
 */
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';

export const ALLOWED = 'allowed-licences.yaml';
export const NOTICES = 'THIRD-PARTY-NOTICES.md';

const LOCK_NAMES = new Set(['package-lock.json', 'npm-shrinkwrap.json']);
const LICENCE_FILE = /^(licen[cs]e|copying)([._-].*)?$/i;
const REDO = 'Install the dependencies of every lock file, run npm --prefix .tropis run notices, and commit it.';
const NONE = 'none declared';

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => typeof v === 'string' && v.trim() !== '';
// Plain code-unit comparison: the same order on every machine, whatever its locale.
const plain = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byNameVersion = (a, b) => plain(a.name, b.name) || plain(a.version, b.version);

/**
 * Every npm lock file under `root`, relative to it with `/` separators, sorted. Skips
 * node_modules and every folder whose name starts with a dot (.git, .tropis, tooling).
 * @param {string} root
 * @returns {string[]}
 */
export function lockFiles(root) {
  const found = [];
  const walk = (rel) => {
    for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && !entry.name.startsWith('.')) walk(path);
      } else if (entry.isFile() && LOCK_NAMES.has(entry.name)) {
        found.push(path);
      }
    }
  };
  walk('');
  return found.sort(plain);
}

function tokenize(expression) {
  return expression.match(/\(|\)|[^\s()]+/g) ?? [];
}

// SPDX expression: or := and ('OR' and)*; and := atom ('AND' atom)*;
// atom := '(' or ')' | id ['WITH' id]. Returns a tree, or null when it does not parse.
function parse(expression) {
  const tokens = tokenize(expression);
  let i = 0;
  const OPS = new Set(['AND', 'OR', 'WITH', '(', ')']);
  const atom = () => {
    if (tokens[i] === '(') {
      i += 1;
      const inner = or();
      if (inner === null || tokens[i] !== ')') return null;
      i += 1;
      return inner;
    }
    const id = tokens[i];
    if (id === undefined || OPS.has(id)) return null;
    i += 1;
    if (tokens[i] === 'WITH') {
      const exception = tokens[i + 1];
      if (exception === undefined || OPS.has(exception)) return null;
      i += 2;
      return { id: `${id} WITH ${exception}` };
    }
    return { id };
  };
  const chain = (op, next) => () => {
    const first = next();
    if (first === null) return null;
    const parts = [first];
    while (tokens[i] === op) {
      i += 1;
      const part = next();
      if (part === null) return null;
      parts.push(part);
    }
    return parts.length === 1 ? first : { op, parts };
  };
  const and = chain('AND', atom);
  const or = chain('OR', and);
  const tree = or();
  return tree !== null && i === tokens.length ? tree : null;
}

const normal = (id) => id.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Whether the SPDX expression is allowed by the identifiers in `licences`: `A OR B` when
 * either side is, `A AND B` when both are, AND binding tighter than OR, parentheses
 * grouping, `X WITH Y` one identifier. An expression that does not parse is one
 * identifier, the whole string trimmed. Case is ignored. `null` is never allowed.
 * @param {string | null} expression
 * @param {string[]} licences
 * @returns {boolean}
 */
export function licenceAllowed(expression, licences) {
  if (typeof expression !== 'string' || expression.trim() === '') return false;
  const allowed = new Set(licences.map(normal));
  const tree = parse(expression) ?? { id: expression.trim() };
  const ok = (node) => {
    if (node.id !== undefined) return allowed.has(normal(node.id));
    return node.op === 'OR' ? node.parts.some(ok) : node.parts.every(ok);
  };
  return ok(tree);
}

const licenceOf = (entry) => {
  if (filled(entry.license)) return entry.license;
  if (isMap(entry.license) && filled(entry.license.type)) return entry.license.type;
  return null;
};

/**
 * The production packages a lock file records, in key order, and the lock file's own
 * findings.
 * @param {string} lockText
 * @param {string} lockPath relative to the project root, for the findings
 * @returns {{ packages: { name: string, version: string, licence: string | null,
 *   key: string, optional: boolean }[], findings: string[] }}
 */
export function productionPackages(lockText, lockPath) {
  let doc;
  try {
    doc = JSON.parse(lockText);
  } catch {
    return { packages: [], findings: [`${lockPath}: not valid JSON, so its dependencies were not checked`] };
  }
  if (!isMap(doc) || !isMap(doc.packages)) {
    const v = isMap(doc) && doc.lockfileVersion !== undefined ? doc.lockfileVersion : 'unknown';
    return {
      packages: [],
      findings: [`${lockPath}: lockfileVersion ${v} records no licences. Rewrite it with npm 7 or later (npm install), and commit it.`],
    };
  }
  const packages = [];
  for (const [key, entry] of Object.entries(doc.packages)) {
    if (!key.includes('node_modules/') || !isMap(entry)) continue;
    if (entry.dev === true || entry.link === true) continue;
    const name = typeof entry.name === 'string'
      ? entry.name
      : key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    packages.push({ name, version: entry.version, licence: licenceOf(entry), key, optional: entry.optional === true });
  }
  return { packages, findings: [] };
}

function readList(root) {
  const path = join(root, ALLOWED);
  if (!existsSync(path)) return null;
  let doc;
  try {
    doc = YAML.parse(readFileSync(path, 'utf8'));
  } catch {
    return { stop: true, findings: [`${ALLOWED}: not valid YAML, so no dependency was checked`] };
  }
  const licences = isMap(doc) ? doc.licences : undefined;
  if (!Array.isArray(licences) || !licences.every(filled)) {
    return {
      stop: true,
      findings: [`${ALLOWED}: holds no list of licence identifiers under licences, so no dependency was checked`],
    };
  }
  const findings = [];
  let exceptions = [];
  if (doc.exceptions !== undefined && doc.exceptions !== null) {
    if (Array.isArray(doc.exceptions)) exceptions = doc.exceptions;
    else findings.push(`${ALLOWED}: exceptions is not a list`);
  }
  exceptions.forEach((e, i) => {
    const item = isMap(e) ? e : {};
    if (!filled(item.package)) findings.push(`${ALLOWED}, exception ${i + 1}: names no package`);
    if (!filled(item.reason)) findings.push(`${ALLOWED}, exception ${i + 1}: states no reason`);
    if (item.license !== undefined) findings.push(`${ALLOWED}, exception ${i + 1}: names license, which is not read. Write it licence.`);
    if (named(item) && !filled(item.licence)) findings.push(`${ALLOWED}, exception ${i + 1}: names a licence that is not text`);
  });
  return { stop: false, findings, licences, exceptions: exceptions.filter((e) => isMap(e) && filled(e.package)) };
}

const covers = (exception, p) => exception.package === p.name
  && (exception.version === undefined || exception.version === null || String(exception.version) === p.version);

const named = (exception) => exception.licence !== undefined && exception.licence !== null;

// An exception that names a licence lets its package through only while the package
// declares that expression, compared as text: case and spacing ignored, nothing parsed.
const letsThrough = (exception, p) => !named(exception)
  || (filled(exception.licence) && p.licence !== null && normal(exception.licence) === normal(p.licence));

function everyLock(root) {
  return lockFiles(root).map((lockPath) => ({
    lockPath,
    ...productionPackages(readFileSync(join(root, lockPath), 'utf8'), lockPath),
  }));
}

/**
 * The list's own findings, then each lock file's findings and its production packages
 * the list does not allow. An exception lets its package through, and one that names a
 * licence only while the package declares it. `[]` without allowed-licences.yaml.
 * @param {string} root
 * @returns {string[]}
 */
export function licenceFindings(root) {
  const list = readList(root);
  if (list === null) return [];
  const findings = [...list.findings];
  if (list.stop) return findings;
  for (const { lockPath, packages, findings: own } of everyLock(root)) {
    findings.push(...own);
    for (const p of packages) {
      if (licenceAllowed(p.licence, list.licences)) continue;
      const granted = list.exceptions.filter((e) => covers(e, p));
      if (granted.some((e) => letsThrough(e, p))) continue;
      if (granted.length > 0) {
        const declares = p.licence === null ? 'declares no licence' : `is licensed ${p.licence}`;
        const grantedFor = granted.map((e) => String(e.licence)).join(' or ');
        findings.push(`${lockPath}: ${p.name} ${p.version} ${declares}, but its exception in allowed-licences.yaml was granted for ${grantedFor}. Only the developer changes that exception.`);
        continue;
      }
      findings.push(p.licence === null
        ? `${lockPath}: ${p.name} ${p.version} declares no licence, so allowed-licences.yaml cannot allow it. Only the developer adds an exception for it to that list.`
        : `${lockPath}: ${p.name} ${p.version} is licensed ${p.licence}, which allowed-licences.yaml does not allow. Only the developer adds a licence or an exception to that list.`);
    }
  }
  return findings;
}

const creditKey = (p) => `${p.name}\u0000${p.version}\u0000${p.licence ?? ''}`;

// One entry for each distinct (name, version, licence), the first in lock file then key
// order giving its place; sorted by name, then version.
function distinctPackages(locks) {
  const seen = new Map();
  for (const { lockPath, packages } of locks) {
    for (const p of packages) {
      const k = creditKey(p);
      if (!seen.has(k)) seen.set(k, { ...p, lockPath });
    }
  }
  return [...seen.values()].sort(byNameVersion);
}

// The (name, version, licence) a notices file credits, outside its fenced licence texts.
function credited(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const found = [];
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (fence !== null) {
      if (line === fence) fence = null;
      continue;
    }
    const open = /^(`{3,})text$/.exec(line);
    if (open) {
      fence = open[1];
      continue;
    }
    const heading = /^## (\S+) (\S+)$/.exec(line);
    if (heading && lines[i + 1] === '' && lines[i + 2]?.startsWith('Licence: ')) {
      const licence = lines[i + 2].slice('Licence: '.length);
      found.push({ name: heading[1], version: heading[2], licence: licence === NONE ? null : licence });
    }
  }
  return found;
}

/**
 * Compares THIRD-PARTY-NOTICES.md with the production packages of every lock file, as
 * the set of (name, version, licence). `[]` without allowed-licences.yaml.
 * @param {string} root
 * @returns {string[]}
 */
export function noticesFindings(root) {
  if (!existsSync(join(root, ALLOWED))) return [];
  const path = join(root, NOTICES);
  if (!existsSync(path)) return [`${NOTICES} is missing. ${REDO}`];
  const held = distinctPackages(everyLock(root));
  const inFile = credited(readFileSync(path, 'utf8'));
  const fileKeys = new Set(inFile.map(creditKey));
  const heldKeys = new Set(held.map(creditKey));
  const extra = new Map();
  for (const p of inFile) if (!heldKeys.has(creditKey(p))) extra.set(creditKey(p), p);
  return [
    ...held.filter((p) => !fileKeys.has(creditKey(p)))
      .map((p) => `${NOTICES} does not credit ${p.name} ${p.version}, licensed ${p.licence ?? NONE}. ${REDO}`),
    ...[...extra.values()].sort(byNameVersion)
      .map((p) => `${NOTICES} credits ${p.name} ${p.version}, licensed ${p.licence ?? NONE}, which no lock file holds as a production dependency. ${REDO}`),
  ];
}

/**
 * @param {string} root
 * @returns {string[]} licenceFindings, then noticesFindings
 */
export function projectFindings(root) {
  return [...licenceFindings(root), ...noticesFindings(root)];
}

const HEADER = `# Third-party notices

This product includes the packages below. Each is credited with the licence its package
declares and the licence text it ships. Development-only dependencies are not included.

Generated by \`npm --prefix .tropis run notices\` from the installed production
dependencies of every npm lock file in the repository. Do not edit it by hand.`;

const placeOf = (lockPath, key) => posix.join(posix.dirname(lockPath), key);

function fenced(text) {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}text\n${text}\n${fence}`;
}

function licenceTexts(root, place) {
  const dir = join(root, place);
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && LICENCE_FILE.test(e.name))
    .map((e) => e.name)
    .sort(plain);
  if (files.length === 0) return 'No licence file ships with this package.';
  return files.map((file) => {
    const text = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
    return `\`${file}\`:\n\n${fenced(text)}`;
  }).join('\n\n');
}

/**
 * The text of THIRD-PARTY-NOTICES.md, from the installed tree. Throws when a production
 * package that is not optional is not installed at the version its lock file holds.
 * @param {string} root
 * @returns {string}
 */
export function notices(root) {
  const locks = everyLock(root);
  for (const { lockPath, packages } of locks) {
    for (const p of packages) {
      if (p.optional) continue;
      const place = placeOf(lockPath, p.key);
      const manifest = join(root, place, 'package.json');
      let version;
      try {
        version = JSON.parse(readFileSync(manifest, 'utf8')).version;
      } catch {
        version = undefined;
      }
      if (version !== p.version) {
        const folder = posix.dirname(lockPath) === '.' ? 'the repository root' : posix.dirname(lockPath);
        throw new Error(`notices: ${place} is not installed at ${p.version}. Run npm ci in ${folder}, then run this again.`);
      }
    }
  }
  const sections = distinctPackages(locks).map((p) => {
    const body = p.optional
      ? 'Optional, and installed only where its platform matches, so its licence text is not copied here.'
      : licenceTexts(root, placeOf(p.lockPath, p.key));
    return `## ${p.name} ${p.version}\n\nLicence: ${p.licence ?? NONE}\n\n${body}`;
  });
  return `${[HEADER, ...sections].join('\n\n')}\n`;
}

const here = dirname(fileURLToPath(import.meta.url));
const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');
  const command = process.argv[2];
  if (command === 'notices') {
    let text;
    try {
      text = notices(root);
    } catch (e) {
      process.stderr.write(`${e.message}\n`);
      process.exit(1);
    }
    writeFileSync(join(root, NOTICES), text);
    const count = distinctPackages(everyLock(root)).length;
    process.stdout.write(`notices: credited ${count} production dependencies from ${lockFiles(root).length} lock files in ${NOTICES}. Development-only dependencies are not included.\n`);
  } else if (command === 'check') {
    const findings = projectFindings(root);
    if (findings.length > 0) {
      process.stdout.write(`${findings.join('\n')}\n`);
      process.exit(1);
    }
    process.stdout.write(existsSync(join(root, ALLOWED))
      ? "check: every production dependency's licence is allowed and credited. Development-only dependencies are not checked.\n"
      : `check: no ${ALLOWED}, so no dependency is checked.\n`);
  } else {
    process.stderr.write('usage: dependency-licences.mjs notices | check\n');
    process.exit(2);
  }
}
