// This repository's rule budgets: each file directly under rules/ has a word budget in
// .github/rule-budgets.json, and docs/rule-trials.md records every tidy-up pass and
// every past one-clause trial. Tested by guards/rule-budget.test.js. Not shipped to
// projects. Reads the working tree under the current directory, never git.
//   node .github/scripts/rule-budget.mjs report          each rule file against its budget
//   node .github/scripts/rule-budget.mjs check           exit 1 while a file is over budget
//   node .github/scripts/rule-budget.mjs record [file]   check docs/rule-trials.md
// Starting the agents, checking the pass and landing it stay in the command that runs
// this (/rule-prune).
import { readFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RECORD = 'docs/rule-trials.md';
const BUDGETS = '.github/rule-budgets.json';
const OUTCOMES = ['kept', 'removed', 'inconclusive', 'skipped'];
const TRIED_FIELDS = ['Rule file', 'Clause', 'Task', 'What the agent did', 'Ran on'];
const PRUNED_FIELDS = ['Rule file', 'Words', 'Changes', 'Check', 'Instructions removed', 'Ran on'];
const TRIAL_HEADING = /^Since v\d+\.\d+\.\d+$/;
const PASS_HEADING = /^Pass \d{4}-\d{2}-\d{2}, (rules\/[\w-]+\.md)$/;
const WORDS = /^(\d+) → (\d+), budget (\d+)$/;

export function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * @param {Record<string, unknown>} budgets the parsed budget file
 * @param {string[]} files the rule files found, as `rules/<name>.md`
 * @returns {string[]} sorted by file name, the missing budgets first; empty when sound
 */
export function budgetProblems(budgets, files) {
  const byName = (a, b) => a.localeCompare(b);
  const missing = files.filter((f) => !Object.hasOwn(budgets, f)).sort(byName)
    .map((f) => `${f} has no word budget: add it to ${BUDGETS}`);
  const rest = Object.keys(budgets).sort(byName).flatMap((k) => {
    if (!files.includes(k)) return [`${BUDGETS} names ${k}, which is not a rule file`];
    if (!(Number.isInteger(budgets[k]) && budgets[k] > 0)) {
      return [`${k}: a budget is a whole number of words above zero`];
    }
    return [];
  });
  return [...missing, ...rest];
}

/**
 * @param {Record<string, number>} budgets
 * @param {Record<string, number>} counts words per rule file
 * @returns {{ file: string, words: number, budget: number, over: number }[]} a file at
 *   its budget is within it
 */
export function overBudget(budgets, counts) {
  return Object.keys(counts)
    .filter((file) => counts[file] > budgets[file])
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({
      file, words: counts[file], budget: budgets[file], over: counts[file] - budgets[file],
    }));
}

/**
 * Reads the record: `## ` headings, each with `- Name: value` fields. Indented lines
 * continue the field above; lines inside a ``` fence (the format example) are ignored.
 * @returns {{ heading: string, fields: Record<string, string>, clauses: number, line: number }[]}
 */
export function parseRecord(text) {
  const entries = [];
  let entry = null;
  let field = null;
  let fenced = false;
  text.split('\n').forEach((raw, i) => {
    if (/^\s*```/.test(raw)) { fenced = !fenced; return; }
    if (fenced) return;
    const heading = /^## (.+?)\s*$/.exec(raw);
    if (heading) {
      entry = { heading: heading[1], fields: {}, clauses: 0, line: i + 1 };
      entries.push(entry);
      field = null;
      return;
    }
    if (!entry) return;
    const start = /^- ([^:]+): ?(.*)$/.exec(raw);
    if (start) {
      field = start[1].trim();
      if (field === 'Clause') entry.clauses += 1;
      if (!(field in entry.fields)) entry.fields[field] = start[2].trim();
      else field = null;
      return;
    }
    if (field && /^ {2,}\S/.test(raw)) {
      entry.fields[field] = `${entry.fields[field]} ${raw.trim()}`.trim();
    } else if (raw.trim() === '') {
      field = null;
    }
  });
  return entries;
}

const bare = (s) => (s ?? '').replace(/`/g, '').trim();

function passProblems(e, file) {
  const name = `"${e.heading}"`;
  const outcome = e.fields.Outcome;
  if (outcome !== 'pruned' && outcome !== 'refused') {
    return [`${name}: Outcome of a pass must be pruned or refused`];
  }
  if (outcome === 'refused') return e.fields.Why ? [] : [`${name}: missing Why`];
  const out = [];
  for (const f of PRUNED_FIELDS) if (!e.fields[f]) out.push(`${name}: missing ${f}`);
  if (e.fields['Rule file'] && bare(e.fields['Rule file']) !== file) {
    out.push(`${name}: Rule file does not match the heading`);
  }
  if (e.fields.Words) {
    const w = WORDS.exec(e.fields.Words);
    if (!w) {
      out.push(`${name}: Words reads "<before> → <after>, budget <budget>"`);
    } else {
      const [before, after, budget] = w.slice(1).map(Number);
      if (after >= before) out.push(`${name}: a pruned file is shorter than it was`);
      if (after > budget) out.push(`${name}: a pruned file is within its budget`);
    }
  }
  return out;
}

/** @returns {string[]} one message per problem, each naming the heading; empty when sound */
export function recordProblems(entries) {
  const out = [];
  const seen = new Set();
  const kept = [];
  for (const e of entries) {
    const name = `"${e.heading}"`;
    const pass = PASS_HEADING.exec(e.heading);
    if (!pass && !TRIAL_HEADING.test(e.heading)) {
      out.push(`${name}: a heading is "Since vX.Y.Z" for a trial or "Pass YYYY-MM-DD, rules/<name>.md" for a tidy-up pass`);
    }
    if (seen.has(e.heading)) {
      out.push(pass ? `${name} appears twice` : `${name} appears twice: one trial per release`);
    }
    seen.add(e.heading);
    if (pass) {
      out.push(...passProblems(e, pass[1]));
      continue;
    }
    if (e.clauses > 1) out.push(`${name} tries more than one clause: one per release`);
    const outcome = e.fields.Outcome;
    if (!OUTCOMES.includes(outcome)) {
      out.push(`${name}: Outcome must be kept, removed, inconclusive or skipped`);
      continue;
    }
    if (outcome === 'skipped') {
      if (!e.fields.Why) out.push(`${name}: missing Why`);
      continue;
    }
    for (const f of TRIED_FIELDS) if (!e.fields[f]) out.push(`${name}: missing ${f}`);
    const key = `${bare(e.fields['Rule file'])}\n${bare(e.fields.Clause)}`;
    const earlier = kept.find((k) => k.key === key);
    if (earlier && e.fields['Rule file'] && e.fields.Clause) {
      out.push(`${name} tries again a clause kept at "${earlier.heading}"`);
    }
    if (outcome === 'kept') kept.push({ key, heading: e.heading });
  }
  return out;
}

function fail(message) {
  process.stdout.write(`${message}\n`);
  process.exit(1);
}

function readRecord(file) {
  return existsSync(file) ? parseRecord(readFileSync(file, 'utf8')) : [];
}

/** The budgets and each rule file's words, or exit 1 naming why they cannot be read. */
function loadBudgets() {
  if (!existsSync(BUDGETS)) fail(`${BUDGETS} is missing`);
  let budgets;
  try {
    budgets = JSON.parse(readFileSync(BUDGETS, 'utf8'));
  } catch {
    budgets = null;
  }
  if (!budgets || typeof budgets !== 'object' || Array.isArray(budgets)) {
    fail(`${BUDGETS} is not a JSON object`);
  }
  const files = existsSync('rules')
    ? readdirSync('rules', { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith('.md'))
      .map((d) => `rules/${d.name}`)
      .sort((a, b) => a.localeCompare(b))
    : [];
  const problems = budgetProblems(budgets, files);
  if (problems.length) fail(problems.join('\n'));
  const counts = Object.fromEntries(files.map((f) => [f, wordCount(readFileSync(f, 'utf8'))]));
  return { budgets, files, counts };
}

function cmdReport() {
  const { budgets, files, counts } = loadBudgets();
  const width = Math.max(...files.map((f) => f.length), 0);
  const lines = ['Rule files against their word budgets:'];
  for (const f of files) {
    const spare = budgets[f] - counts[f];
    const tail = spare >= 0 ? `${spare} to spare` : `over by ${-spare}`;
    lines.push(`  ${f.padEnd(width)}  ${counts[f]} of ${budgets[f]}  ${tail}`);
  }
  const over = overBudget(budgets, counts);
  lines.push(over.length
    ? `Over budget: ${over.map((o) => o.file).join(', ')}. Run /rule-prune.`
    : 'Every rule file is within its budget.');
  process.stdout.write(`${lines.join('\n')}\n`);
}

function cmdCheck() {
  const { budgets, files, counts } = loadBudgets();
  const over = overBudget(budgets, counts);
  if (over.length) {
    fail(over.map((o) => `${o.file} holds ${o.words} words, ${o.over} over its budget of `
      + `${o.budget}: run /rule-prune before the release`).join('\n'));
  }
  process.stdout.write(`rule-budgets: ${files.length} rule files within budget\n`);
}

function cmdRecord(file = RECORD) {
  const entries = readRecord(file);
  const problems = recordProblems(entries);
  if (problems.length) fail(problems.join('\n'));
  process.stdout.write(`rule-trials: ${entries.length} entries, no problems\n`);
}

function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'report') cmdReport();
  else if (cmd === 'check') cmdCheck();
  else if (cmd === 'record') cmdRecord(arg);
  else fail('usage: rule-budget.mjs report | check | record [file]');
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) main();
