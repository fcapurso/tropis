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
import {
  existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync,
} from 'node:fs';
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

const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;

/**
 * Where each line stands against the page's fenced code blocks, as CommonMark reads
 * them, with any indentation: `open`, `close`, `inside` or `outside`. A fence opens on
 * three or more backticks or tildes (a backtick fence whose info string holds a
 * backtick is inline code, not a fence) and closes only on a line of the same character
 * at least as long, with nothing but whitespace after it; every other line in between is
 * content. A fence never closed runs to the end of the page and is returned as
 * `unclosed`. `info` is the opening fence's info string, trimmed.
 * @param {string[]} lines
 * @returns {{ states: { kind: 'open'|'close'|'inside'|'outside', fence: { info: string, line: number } | null }[], unclosed: { info: string, line: number } | null }}
 */
function fences(lines) {
  const states = [];
  let open = null;
  for (const [i, line] of lines.entries()) {
    const f = FENCE.exec(line);
    if (open === null) {
      if (f && !(f[1][0] === '`' && f[2].includes('`'))) {
        open = { char: f[1][0], length: f[1].length, info: f[2].trim(), line: i };
        states.push({ kind: 'open', fence: open });
      } else {
        states.push({ kind: 'outside', fence: null });
      }
      continue;
    }
    if (f && f[1][0] === open.char && f[1].length >= open.length && f[2].trim() === '') {
      states.push({ kind: 'close', fence: open });
      open = null;
      continue;
    }
    states.push({ kind: 'inside', fence: open });
  }
  return { states, unclosed: open };
}

/**
 * The page's generated regions, in order. `inner` is the lines strictly between the two
 * markers, joined with `\n`. A marker inside a fenced code block is no marker. A marker
 * without its pair, an end before its begin, a region inside another and a name used
 * twice are errors, and their regions are left out; so is a code block never closed
 * with a marker after its opening line, since that marker is read as code.
 * @param {string} text
 * @returns {{ regions: { name: string, begin: number, end: number, inner: string }[], errors: string[] }}
 */
export function parseRegions(text) {
  const lines = text.split('\n');
  const regions = [];
  const errors = [];
  const seen = new Set();
  let open = null;
  const { states, unclosed } = fences(lines);
  lines.forEach((line, i) => {
    if (states[i].kind !== 'outside') return;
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
  if (unclosed && lines.slice(unclosed.line + 1).some((line) => MARKER.test(line))) {
    errors.push(`the code block opened at line ${unclosed.line + 1} is never closed, so the region markers after it are read as code`);
  }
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

/**
 * The page's lines outside regions and outside fenced code blocks, with their numbers,
 * each with its HTML comments taken out: from `<!--` to the next `-->`, on one line or
 * across lines. A comment is not shown on the rendered page, so it is not prose.
 */
function proseLines(text) {
  const { regions } = parseRegions(text);
  const inRegion = new Set();
  for (const r of regions) for (let i = r.begin; i <= r.end; i += 1) inRegion.add(i);
  const lines = text.split('\n');
  const { states } = fences(lines);
  const kept = [];
  let inComment = false;
  lines.forEach((line, i) => {
    if (states[i].kind !== 'outside' || inRegion.has(i)) return;
    let rest = line;
    let out = '';
    while (rest !== '') {
      if (inComment) {
        const close = rest.indexOf('-->');
        if (close < 0) break;
        rest = rest.slice(close + 3);
        inComment = false;
      } else {
        const start = rest.indexOf('<!--');
        if (start < 0) {
          out += rest;
          break;
        }
        out += rest.slice(0, start);
        rest = rest.slice(start + 4);
        inComment = true;
      }
    }
    kept.push({ line: out, n: i + 1 });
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

/**
 * The page's Mermaid blocks, each with the number of its opening fence line: every
 * fence whose info string is `mermaid`, of either character and any length, to its
 * closing fence or, never closed, to the end of the page.
 */
function mermaidBlocks(text) {
  const blocks = [];
  let current = null;
  const lines = text.split('\n');
  const { states } = fences(lines);
  lines.forEach((line, i) => {
    const { kind, fence } = states[i];
    if (kind === 'open' && fence.info === 'mermaid') current = { start: i + 1, lines: [] };
    else if (current && kind === 'inside') current.lines.push(line);
    else if (current && kind === 'close') {
      blocks.push(current);
      current = null;
    }
  });
  if (current) blocks.push(current);
  return blocks;
}

const STATEMENT = /^(?:%%|(?:classDef|class|style|linkStyle|click|subgraph|end|direction|flowchart|graph|accTitle|accDescr)\b)/;

/** A flowchart node id: hyphens only inside, as in web-app or step-2. */
const ID = '[A-Za-z_]\\w*(?:-\\w+)*';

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

/**
 * Node ids a flowchart line uses, and the classes it gives with `:::`. Link text, edge
 * ids (`e1@-->`), shape data (`@{ ... }`) and a link's circle or cross ends are not
 * nodes, as Mermaid 11.17.2 reads them.
 */
function nodesOf(line) {
  const classed = [];
  // Quoted text first, so a bracket inside a label cannot end its shape.
  let s = line.replace(/"[^"]*"/g, '""');
  // Shape data on one line, and edge ids: an id directly followed by @ and a link.
  s = s.replace(/@\{[^}]*\}/g, ' ');
  s = s.replace(new RegExp(`${ID}@(?=[<=~.ox-])`, 'g'), ' ');
  // Edge text in the -->|text| form.
  s = s.replace(/\|[^|]*\|/g, ' ');
  // Shapes and their labels, outermost first, before link text, so a label's own
  // dashes, as in a[pre--post], are not read as a link.
  const shapes = /\[\[[^\]]*\]\]|\[\([^)]*\)\]|\(\([^)]*\)\)|\(\[[^\]]*\]\)|\{\{[^}]*\}\}|\[\/[^\]]*\]|\[\\[^\]]*\]|\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g;
  s = s.replace(shapes, '');
  // Text between a link's opening and its end, with or without spaces: --text-->,
  // -- text ---, ==text==>, == text ===, -.text.->, -. text .-. An opening is never
  // part of a longer run of its character, nor a link's end.
  s = s
    .replace(/(?<!-)--(?![->]|[ox](?:\s|$))(.+?)(?:-{2,}[>ox]|-{3,})/g, ' --> ')
    .replace(/(?<!=)==(?![=>]|[ox](?:\s|$))(.+?)(?:={2,}[>ox]|={3,})/g, ' ==> ')
    .replace(/(?<![-.])-\.(?![-.]|[ox](?:\s|$))(.+?)\.+-[>ox]?/g, ' -.-> ');
  s = s.replace(/(\w)>[^\]]*\]/g, '$1');
  // A circle or cross at a link's left end, read only after whitespace, so ao--ob is ao.
  s = s.replace(/(^|\s)[ox](?=-{2,}|={2,}|-\.)/g, '$1');
  // Links, so that a single hyphen is left only inside an id such as web-app.
  s = s.replace(/<?(?:-{2,}|={2,}|-\.+-)[>ox]?|~~~|&/g, ' ');
  for (const m of s.matchAll(new RegExp(`(${ID}):::([A-Za-z_][\\w-]*)`, 'g'))) classed.push([m[1], m[2]]);
  s = s.replace(/:::[A-Za-z_][\w-]*/g, ' ');
  const ids = [...s.matchAll(new RegExp(ID, 'g'))].map((m) => m[0]);
  return { ids, classed };
}

/**
 * What breaks the shared look of the page's flowcharts: front matter, a first line other
 * than `DIAGRAM_INIT`, a `classDef` outside the palette, one class name with two looks,
 * a class used and not defined in its diagram, a `style` off the palette or naming
 * several nodes, and a node with no class. A subgraph's own id is not a node; other
 * kinds of diagram are not read.
 * @param {string} text
 * @returns {string[]}
 */
export function diagramFindings(text) {
  const findings = [];
  const looks = new Map();
  for (const block of mermaidBlocks(text)) {
    const at = `diagram at line ${block.start}`;
    let lines = block.lines.map((l) => l.trim()).filter((l) => l !== '');
    let front = false;
    if (lines[0] === '---') {
      const close = lines.indexOf('---', 1);
      if (close > 0) {
        front = true;
        lines = lines.slice(close + 1);
      }
    }
    const init = lines[0] ?? '';
    const kind = lines.find((l) => !l.startsWith('%%')) ?? '';
    if (!/^(flowchart|graph)\b/.test(kind)) continue;
    if (front) {
      findings.push(`${at} opens with front matter; configure it with ${DIAGRAM_INIT} on its first line instead, so it is checked`);
    }
    const topLevel = /^%%\{\s*init\s*:\s*\{\s*"htmlLabels"\s*:\s*false\b/.test(init);
    const underFlowchart = /"flowchart"\s*:\s*\{[^}]*"htmlLabels"\s*:\s*false/.test(init);
    if (!topLevel || !underFlowchart) {
      findings.push(`${at} does not start with ${DIAGRAM_INIT}, so its labels are HTML, which GitHub can cut off`);
    }
    const defined = new Set();
    const classOf = new Map();
    const nodes = new Set();
    const subgraphs = new Set();
    // Inside shape data over several lines (`a@{` ... `}`), or an `accDescr {` block.
    let inShape = false;
    let inDescription = false;
    for (const line of lines) {
      if (inShape) {
        if (line.replace(/"[^"]*"/g, '""').includes('}')) inShape = false;
        continue;
      }
      if (inDescription) {
        if (line === '}') inDescription = false;
        continue;
      }
      if (/^accDescr\s*\{/.test(line)) {
        if (!line.includes('}')) inDescription = true;
        continue;
      }
      const sub = new RegExp(`^subgraph\\s+(${ID})\\s*(?:\\[.*)?$`).exec(line);
      if (sub) subgraphs.add(sub[1]);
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
      const several = /^style\s+(\S*,\S*)\s/.exec(line);
      if (several) {
        findings.push(`${at}: style names "${several[1]}", which Mermaid draws as one new node by that name; give each node a class instead`);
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
      let statement = line;
      const blanked = line.replace(/"[^"]*"/g, '""');
      const shape = blanked.indexOf('@{');
      if (shape >= 0 && !blanked.slice(shape).includes('}')) {
        statement = blanked.slice(0, shape);
        inShape = true;
      }
      const { ids, classed } = nodesOf(statement);
      for (const id of ids) nodes.add(id);
      for (const [id, c] of classed) classOf.set(id, c);
    }
    for (const id of [...nodes].sort()) {
      if (!classOf.has(id) && !subgraphs.has(id)) findings.push(`${at}: node "${id}" has no class, so it is not coloured by its layer`);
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

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  process.exitCode = await main(process.argv.slice(2));
}
