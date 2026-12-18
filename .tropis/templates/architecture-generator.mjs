/**
 * Writes the generated regions of docs/architecture.md from the code. This file is the
 * project's own: setup copies it from .tropis/templates/architecture-generator.mjs and
 * fills it for the project's stack. `npm --prefix .tropis run architecture` runs it and
 * rewrites every region; the framework checks fail when a region differs from what it
 * renders.
 *
 * Keep the three parts apart:
 *   sources  the globs the regions are written from. Each must also be in the
 *            "architecture" area of .claude/rule-areas.json, so the architecture rule
 *            reaches whoever changes them; the checks fail otherwise.
 *   read     the only part that reads files. Returns plain data: one list of rows per
 *            region, each row an object of strings.
 *   render   pure: from that data to Markdown, one entry per region on the page. Sort
 *            every list, and write no date, time or absolute path, so two runs on the
 *            same code give the same bytes.
 *
 * A region the project has no use for is deleted from the page and from COLUMNS
 * together.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const sources = [
  'package.json',
  '.github/workflows/**',
  // Add the globs read() reads for the other regions, such as 'src/**' or a manifest.
];

/** The regions of docs/architecture.md, in page order, and the columns of each table. */
const COLUMNS = {
  modules: ['Module', 'Path', 'Layer', 'What it does'],
  permissions: ['Permission', 'Why it is needed'],
  storage: ['Store', 'What it holds', 'Written by'],
  interfaces: ['Interface', 'Kind', 'Where'],
  'outside-apis': ['API called', 'Called from', 'What for'],
  libraries: ['Library', 'Version'],
  'source-units': ['Unit', 'Files'],
  workflows: ['Workflow', 'File'],
};

/**
 * Reads what exists. Fill the regions left empty for the project's stack: modules from
 * its source folders, permissions and storage from its manifest or schema, interfaces
 * from its routes, screens or commands, outside APIs from the hosts its code calls.
 * @param {string} root The project root.
 * @returns {Promise<Record<string, Record<string, string>[]>>}
 */
export async function read(root) {
  const facts = Object.fromEntries(Object.keys(COLUMNS).map((region) => [region, []]));

  const manifest = join(root, 'package.json');
  if (existsSync(manifest)) {
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
    facts.libraries = Object.entries(pkg.dependencies ?? {})
      .map(([name, version]) => ({ Library: name, Version: String(version) }));
  }

  const workflows = join(root, '.github/workflows');
  if (existsSync(workflows)) {
    facts.workflows = readdirSync(workflows)
      .filter((file) => /\.ya?ml$/.test(file))
      .map((file) => {
        const text = readFileSync(join(workflows, file), 'utf8');
        const name = /^name:\s*(.+)$/m.exec(text)?.[1].trim().replace(/^['"]|['"]$/g, '') ?? file;
        return { Workflow: name, File: `.github/workflows/${file}` };
      });
  }

  return facts;
}

const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** A Markdown table of rows, sorted by their cells, or a line saying there are none. */
export function table(columns, rows) {
  if (rows.length === 0) return '_None yet._';
  const lines = rows
    .map((row) => `| ${columns.map((c) => cell(row[c])).join(' | ')} |`)
    .sort(byText);
  return [
    `| ${columns.join(' | ')} |`,
    `|${columns.map(() => '---').join('|')}|`,
    ...lines,
  ].join('\n');
}

/**
 * Pure: the Markdown of each region.
 * @param {Record<string, Record<string, string>[]>} facts
 * @returns {Record<string, string>}
 */
export function render(facts) {
  return Object.fromEntries(
    Object.entries(COLUMNS).map(([region, columns]) => [region, table(columns, facts[region] ?? [])]),
  );
}
