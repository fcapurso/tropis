// Shared machinery: no part of this file is project-owned.
/**
 * Keeps a project's architecture page, `docs/architecture.md`, true. The page is
 * hand-written prose for what lasts, and generated regions for what exists, each between
 * `<!-- generated: <name> begin -->` and `<!-- generated: <name> end -->` on lines of
 * their own. The project's own generator, `pipeline/architecture.mjs`, exports
 * `sources` (the globs the regions are written from), `read(root)` (the only part that
 * reads files, returning plain data) and `render(facts)` (pure, returning
 * `{ <region name>: <Markdown> }`).
 *
 *   node .tropis/scripts/architecture.mjs write   rewrites every region from the code
 *   node .tropis/scripts/architecture.mjs check   prints what is out of date; exit 1 on any
 *
 * Everything above `pageFindings` is pure; the installed guard
 * `.tropis/guards/architecture-page.test.js` and `check` share `pageFindings`.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PAGE = 'docs/architecture.md';
export const GENERATOR = 'pipeline/architecture.mjs';
export const AREA = 'architecture';
export const USER_DOCS = 'docs/user';

/**
 * One palette for every diagram: a light fill, a darker stroke of the same hue and
 * near-black text. A node that carries its own fill and text colour reads the same on
 * GitHub's light and dark backgrounds; only the edges take the page's colours.
 */
export const PALETTE = Object.freeze([
  Object.freeze({ fill: '#dbeafe', stroke: '#1d4ed8', color: '#0f172a' }),
  Object.freeze({ fill: '#dcfce7', stroke: '#15803d', color: '#0f172a' }),
  Object.freeze({ fill: '#fef3c7', stroke: '#b45309', color: '#0f172a' }),
  Object.freeze({ fill: '#fce7f3', stroke: '#be185d', color: '#0f172a' }),
  Object.freeze({ fill: '#ede9fe', stroke: '#6d28d9', color: '#0f172a' }),
  Object.freeze({ fill: '#e2e8f0', stroke: '#475569', color: '#0f172a' }),
]);

/**
 * The line a flowchart starts with, so its labels are SVG text rather than HTML. Mermaid
 * 11.17.2 drew HTML labels with only the key under `flowchart`, which Mermaid documents
 * for flowcharts, and SVG text with the top-level key. GitHub does not say which version
 * it runs, so both are set.
 */
export const DIAGRAM_INIT = '%%{init: {"htmlLabels": false, "flowchart": {"htmlLabels": false}}}%%';

const MARKER = /^\s*<!--\s*generated:\s*([a-z0-9-]+)\s+(begin|end)\s*-->\s*$/;

/**
 * The page's generated regions, in order. `inner` is the lines strictly between the two
 * markers, joined with `\n`. A marker without its pair, an end before its begin, a
 * region inside another and a name used twice are errors, and their regions are left out.
 * @param {string} text
 * @returns {{ regions: { name: string, begin: number, end: number, inner: string }[], errors: string[] }}
 */
export function parseRegions(text) {
  const lines = text.split('\n');
  const regions = [];
  const errors = [];
  const seen = new Set();
  let open = null;
  let fence = null;
  lines.forEach((line, i) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (fence === null) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence !== null) return;
    const m = MARKER.exec(line);
    if (!m) return;
    const [, name, kind] = m;
    if (kind === 'begin') {
      if (open) {
        errors.push(`region "${open.name}" (line ${open.begin + 1}) has no end before region "${name}" begins`);
      }
      open = { name, begin: i };
      return;
    }
    if (!open || open.name !== name) {
      errors.push(`line ${i + 1} ends region "${name}", which is not open`);
      return;
    }
    if (seen.has(name)) errors.push(`region "${name}" appears more than once`);
    else regions.push({ name, begin: open.begin, end: i, inner: lines.slice(open.begin + 1, i).join('\n') });
    seen.add(name);
    open = null;
  });
  if (open) errors.push(`region "${open.name}" (line ${open.begin + 1}) has no end marker`);
  return { regions, errors };
}

/** A region's body as the writer leaves it: trailing blank lines dropped. */
function body(markdown) {
  return String(markdown ?? '').replace(/\s+$/, '');
}

/**
 * Pairs the page's regions with the renderer's output. Every region needs a rendering
 * and every rendering a region.
 * @param {string} text
 * @param {Record<string, string>} rendered
 * @returns {string[]}
 */
function pairingErrors(regions, rendered) {
  const errors = [];
  const names = new Set(regions.map((r) => r.name));
  for (const r of regions) {
    if (!Object.hasOwn(rendered, r.name)) {
      errors.push(`region "${r.name}" has no renderer: render() in ${GENERATOR} returns no "${r.name}"`);
    }
  }
  for (const name of Object.keys(rendered).sort()) {
    if (!names.has(name)) errors.push(`render() returns "${name}", which has no region on the page`);
  }
  return errors;
}

/**
 * The page with every region's lines replaced by its rendering. The prose and the
 * markers are left as they are. Nothing is replaced when there is any error.
 * @param {string} text
 * @param {Record<string, string>} rendered
 * @returns {{ text: string, errors: string[] }}
 */
export function replaceRegions(text, rendered) {
  const { regions, errors } = parseRegions(text);
  errors.push(...pairingErrors(regions, rendered));
  if (errors.length > 0) return { text, errors };
  const lines = text.split('\n');
  const out = [];
  let from = 0;
  for (const r of regions) {
    out.push(...lines.slice(from, r.begin + 1));
    const b = body(rendered[r.name]);
    if (b !== '') out.push(...b.split('\n'));
    from = r.end;
  }
  out.push(...lines.slice(from));
  return { text: out.join('\n'), errors: [] };
}

/**
 * What differs between the page's regions and a fresh rendering, one line each.
 * @param {string} text
 * @param {Record<string, string>} rendered
 * @returns {string[]}
 */
export function regionFindings(text, rendered) {
  const { regions, errors } = parseRegions(text);
  const findings = [...errors, ...pairingErrors(regions, rendered)];
  for (const r of regions) {
    if (!Object.hasOwn(rendered, r.name)) continue;
    if (r.inner !== body(rendered[r.name])) {
      findings.push(`region "${r.name}" differs from a fresh render: run npm --prefix .tropis run architecture and commit ${PAGE}`);
    }
  }
  return findings;
}

/** The page's lines outside regions and outside fenced code blocks, with their numbers. */
function proseLines(text) {
  const { regions } = parseRegions(text);
  const inRegion = new Set();
  for (const r of regions) for (let i = r.begin; i <= r.end; i += 1) inRegion.add(i);
  const kept = [];
  let fence = null;
  text.split('\n').forEach((line, i) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (fence === null) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence !== null || inRegion.has(i)) return;
    kept.push({ line, n: i + 1 });
  });
  return kept;
}

/**
 * Whether a backticked span reads as a path in the repository: no spaces, no glob or
 * placeholder, no scheme, and either a folder separator or a file extension.
 */
export function looksLikePath(span) {
  if (/[\s*<>{}$|:?]/.test(span) || span.startsWith('-') || span.startsWith('@')) return false;
  if (span.startsWith('/') || span.startsWith('~')) return false;
  return span.includes('/') || /\.[A-Za-z][A-Za-z0-9]{0,5}$/.test(span);
}

/**
 * The decision ids a project's decision records hold, from headings such as
 * `## FW-012: ...` or `### D-3 ...`.
 * @param {string[]} texts
 * @returns {Set<string>}
 */
export function decisionIds(texts) {
  const ids = new Set();
  for (const text of texts) {
    for (const m of text.matchAll(/^#{2,3}\s+([A-Z][A-Z0-9]*-\d+)\b/gm)) ids.add(m[1]);
  }
  return ids;
}

/**
 * Paths and decisions the prose names that do not exist. A decision id is checked when
 * its prefix is one the decision records use; other words of that shape are left alone.
 * @param {string} text
 * @param {{ exists: (path: string) => boolean, decisions: Set<string> }} world
 * @returns {string[]}
 */
export function proseFindings(text, { exists, decisions }) {
  const findings = [];
  const prefixes = new Set([...decisions].map((id) => id.replace(/-\d+$/, '')));
  for (const { line, n } of proseLines(text)) {
    for (const m of line.matchAll(/`([^`]+)`/g)) {
      const span = m[1].replace(/#.*$/, '').replace(/\/+$/, '');
      if (looksLikePath(span) && !exists(span)) {
        findings.push(`line ${n} names \`${m[1]}\`, which does not exist; a name that is not a path in the repository goes without backticks`);
      }
    }
    for (const m of line.matchAll(/\b([A-Z][A-Z0-9]*)-(\d+)\b/g)) {
      const id = `${m[1]}-${m[2]}`;
      if (prefixes.has(m[1]) && !decisions.has(id)) {
        findings.push(`line ${n} names decision ${id}, which no decision record holds`);
      }
    }
  }
  return findings;
}

/** The page's Mermaid blocks, each with the number of its opening fence line. */
function mermaidBlocks(text) {
  const blocks = [];
  let current = null;
  text.split('\n').forEach((line, i) => {
    if (current === null) {
      if (/^\s*```mermaid\s*$/.test(line)) current = { start: i + 1, lines: [] };
      return;
    }
    if (/^\s*```\s*$/.test(line)) {
      blocks.push(current);
      current = null;
      return;
    }
    current.lines.push(line);
  });
  return blocks;
}

const STATEMENT = /^(?:%%|(?:classDef|class|style|linkStyle|click|subgraph|end|direction|flowchart|graph)\b)/;

/** Parses `fill:#abc,stroke:#def,color:#000` into lower-cased properties. */
function styleOf(spec) {
  const style = {};
  for (const part of spec.split(/[,;]/)) {
    const [k, v] = part.split(':').map((s) => s && s.trim().toLowerCase());
    if (k && v) style[k] = v;
  }
  return style;
}

function inPalette(style) {
  return PALETTE.some((p) => p.fill === style.fill && p.stroke === style.stroke && p.color === style.color);
}

/** Node ids a flowchart line uses, and the classes it gives with `:::`. */
function nodesOf(line) {
  const classed = [];
  // Quoted text first, so a bracket inside a label cannot end its shape.
  let s = line.replace(/"[^"]*"/g, '""');
  // Edge text: -->|text|, -- text -->, == text ==>, -. text .->
  s = s.replace(/\|[^|]*\|/g, ' ');
  s = s.replace(/--\s[^>]*?-->/g, '-->').replace(/==\s[^>]*?==>/g, '==>').replace(/-\.\s[^>]*?\.->/g, '-.->');
  // Shapes and their labels, outermost first.
  const shapes = /\[\[[^\]]*\]\]|\[\([^)]*\)\]|\(\([^)]*\)\)|\(\[[^\]]*\]\)|\{\{[^}]*\}\}|\[\/[^\]]*\]|\[\\[^\]]*\]|\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g;
  s = s.replace(shapes, '');
  s = s.replace(/(\w)>[^\]]*\]/g, '$1');
  // Links, so that a single hyphen is left only inside an id such as web-app.
  s = s.replace(/<?(?:-{2,}|={2,}|-\.+-)[>ox]?|~~~|&/g, ' ');
  const ID = '[A-Za-z_]\\w*(?:-\\w+)*';
  for (const m of s.matchAll(new RegExp(`(${ID}):::([A-Za-z_][\\w-]*)`, 'g'))) classed.push([m[1], m[2]]);
  s = s.replace(/:::[A-Za-z_][\w-]*/g, ' ');
  const ids = [...s.matchAll(new RegExp(ID, 'g'))].map((m) => m[0]);
  return { ids, classed };
}

/**
 * What breaks the shared look of the page's diagrams: a flowchart that does not start
 * with `DIAGRAM_INIT`, a `classDef` outside the palette, one class name with two looks,
 * a class used and not defined in its diagram, and a node with no class.
 * @param {string} text
 * @returns {string[]}
 */
export function diagramFindings(text) {
  const findings = [];
  const looks = new Map();
  for (const block of mermaidBlocks(text)) {
    const at = `diagram at line ${block.start}`;
    let lines = block.lines.map((l) => l.trim()).filter((l) => l !== '');
    if (lines[0] === '---') {
      const close = lines.indexOf('---', 1);
      if (close > 0) {
        findings.push(`${at} opens with front matter; configure it with ${DIAGRAM_INIT} on its first line instead, so it is checked`);
        lines = lines.slice(close + 1);
      }
    }
    const init = lines[0] ?? '';
    const kind = lines.find((l) => !l.startsWith('%%')) ?? '';
    if (!/^(flowchart|graph)\b/.test(kind)) continue;
    const topLevel = /^%%\{\s*init\s*:\s*\{\s*"htmlLabels"\s*:\s*false\b/.test(init);
    const underFlowchart = /"flowchart"\s*:\s*\{[^}]*"htmlLabels"\s*:\s*false/.test(init);
    if (!topLevel || !underFlowchart) {
      findings.push(`${at} does not start with ${DIAGRAM_INIT}, so its labels are HTML, which GitHub can cut off`);
    }
    const defined = new Set();
    const classOf = new Map();
    const nodes = new Set();
    for (const line of lines) {
      const def = /^classDef\s+([\w-]+(?:\s*,\s*[\w-]+)*)\s+(.+)$/.exec(line);
      if (def) {
        const style = styleOf(def[2]);
        for (const name of def[1].split(/\s*,\s*/)) {
          defined.add(name);
          if (!inPalette(style)) {
            findings.push(`${at}: class "${name}" is not coloured from the shared palette (fill, stroke and color of one PALETTE entry)`);
          }
          const look = `${style.fill}|${style.stroke}|${style.color}`;
          if (looks.has(name) && looks.get(name) !== look) {
            findings.push(`${at}: class "${name}" has other colours than in an earlier diagram`);
          }
          if (!looks.has(name)) looks.set(name, look);
        }
        continue;
      }
      const own = /^style\s+([\w-]+)\s+(.+)$/.exec(line);
      if (own) {
        const look = styleOf(own[2]);
        if (['fill', 'stroke', 'color'].some((k) => k in look) && !inPalette(look)) {
          findings.push(`${at}: node "${own[1]}" is styled off the shared palette; give it a class instead`);
        }
        continue;
      }
      const cls = /^class\s+([\w,\s-]+?)\s+([\w-]+)\s*;?$/.exec(line);
      if (cls) {
        for (const id of cls[1].split(/\s*,\s*/)) classOf.set(id, cls[2]);
        continue;
      }
      if (STATEMENT.test(line)) continue;
      const { ids, classed } = nodesOf(line);
      for (const id of ids) nodes.add(id);
      for (const [id, c] of classed) classOf.set(id, c);
    }
    for (const id of [...nodes].sort()) {
      if (!classOf.has(id)) findings.push(`${at}: node "${id}" has no class, so it is not coloured by its layer`);
    }
    for (const c of new Set(classOf.values())) {
      if (!defined.has(c)) findings.push(`${at}: class "${c}" is used and not defined by a classDef in this diagram`);
    }
  }
  return findings;
}

/**
 * What the `architecture` rule area leaves out: the page, the generator and every glob
 * the generator reads, so the rule reaches whoever changes them.
 * @param {Record<string, string[]> | null} areas
 * @param {string[]} sources
 * @returns {string[]}
 */
export function areaFindings(areas, sources) {
  const area = areas?.[AREA];
  if (!Array.isArray(area)) return [`.claude/rule-areas.json has no "${AREA}" area, so the architecture rule reaches nobody`];
  return [PAGE, GENERATOR, ...sources]
    .filter((glob) => !area.includes(glob))
    .map((glob) => `the "${AREA}" area in .claude/rule-areas.json leaves out ${glob}`);
}

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...markdownFiles(path));
    else if (name.endsWith('.md')) out.push(path);
  }
  return out;
}

async function loadGenerator(root) {
  const path = join(root, GENERATOR);
  if (!existsSync(path)) return { error: `${PAGE} has generated regions but ${GENERATOR} does not exist` };
  const mod = await import(pathToFileURL(path).href);
  for (const name of ['read', 'render']) {
    if (typeof mod[name] !== 'function') return { error: `${GENERATOR} exports no ${name}() function` };
  }
  if (!Array.isArray(mod.sources)) return { error: `${GENERATOR} exports no sources array` };
  return { mod };
}

async function rendering(root, mod) {
  return mod.render(await mod.read(root));
}

/**
 * Everything wrong with the project's architecture page, one line each. A project
 * without the page, or whose page has no generated region, is checked only for regions
 * under the user documentation, which is published.
 * @param {string} root
 * @returns {Promise<string[]>}
 */
export async function pageFindings(root) {
  const findings = markdownFiles(join(root, USER_DOCS))
    .filter((file) => parseRegions(readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).regions.length > 0)
    .map((file) => `${relative(root, file)} carries generated architecture regions; the architecture page stays in ${PAGE}, never in the published user documentation`);
  const pagePath = join(root, PAGE);
  if (!existsSync(pagePath)) return findings;
  const text = readFileSync(pagePath, 'utf8').replace(/\r\n/g, '\n');
  const parsed = parseRegions(text);
  if (parsed.regions.length === 0 && parsed.errors.length === 0) return findings;
  const { mod, error } = await loadGenerator(root);
  if (error) return [...findings, error];
  findings.push(...regionFindings(text, await rendering(root, mod)));
  const records = ['DECISIONS.md', '.claude/framework/DECISIONS.md']
    .map((p) => join(root, p))
    .filter((p) => existsSync(p))
    .map((p) => readFileSync(p, 'utf8'));
  findings.push(...proseFindings(text, { exists: (p) => existsSync(join(root, p)), decisions: decisionIds(records) }));
  findings.push(...diagramFindings(text));
  const areasPath = join(root, '.claude/rule-areas.json');
  const areas = existsSync(areasPath) ? JSON.parse(readFileSync(areasPath, 'utf8')) : null;
  findings.push(...areaFindings(areas, mod.sources));
  return findings;
}

/** Rewrites every region of the page from the code. */
export async function writePage(root) {
  const pagePath = join(root, PAGE);
  if (!existsSync(pagePath)) return { errors: [`${PAGE} does not exist: copy .tropis/templates/architecture.md there first`] };
  const { mod, error } = await loadGenerator(root);
  if (error) return { errors: [error] };
  const raw = readFileSync(pagePath, 'utf8');
  const text = raw.replace(/\r\n/g, '\n');
  const result = replaceRegions(text, await rendering(root, mod));
  const changed = result.text !== text;
  // A page kept with CRLF line endings is written back with them.
  if (result.errors.length === 0 && changed) writeFileSync(pagePath, raw === text ? result.text : result.text.replace(/\n/g, '\r\n'));
  return { errors: result.errors, changed };
}

async function main(argv) {
  const here = dirname(fileURLToPath(import.meta.url));
  // Installed at .tropis/scripts/, two levels below the project root.
  const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');
  const [command] = argv;
  if (command === 'write') {
    const { errors, changed } = await writePage(root);
    for (const e of errors) console.error(`architecture: ${e}`);
    if (errors.length > 0) return 1;
    console.log(changed ? `architecture: rewrote the generated regions of ${PAGE}; commit it` : `architecture: ${PAGE} is up to date`);
    return 0;
  }
  if (command === 'check') {
    const findings = await pageFindings(root);
    for (const f of findings) console.log(`architecture: ${f}`);
    if (findings.length === 0) console.log('architecture: nothing to report');
    return findings.length > 0 ? 1 : 0;
  }
  console.error('usage: architecture.mjs write | check');
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
