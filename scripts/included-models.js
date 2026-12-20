// Shared machinery: no part of this file is project-owned.
/**
 * The models each subscription includes, from the list the framework ships
 * (`.claude/framework/included-models.md`, FW-053): which of them a subscriptions record
 * includes, most capable first, and a model found by either of its names. The list's
 * order is the only ranking. Reads text it is given; starts no process and writes no file.
 */
import { parseSubscriptions } from './plan-binding.js';

/** Where a project holds the list, from its root. */
export const INCLUDED_MODELS = '.claude/framework/included-models.md';

/** The three reasons no model can be named, in the order they apply. */
export const NO_LIST = `this project has no list of included models (${INCLUDED_MODELS}).`;
export const NOT_RECORDED = 'which subscriptions the developer holds is not recorded on this machine. Ask them, '
  + 'then run node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>", or set TROPIS_SUBSCRIPTIONS.';
export const NONE_INCLUDED = 'the list includes no model for the recorded subscriptions, and a model that costs extra is not used (FW-053).';

const cellsOf = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const withoutNotes = (text) => text.replace(/\([^)]*\)/g, '');

/**
 * `<tool>: <value>, <value>; <tool>: ...` as tool key → { tool, values: [{ key, label }] },
 * a note in brackets dropped and `none` read as no value.
 */
function toolCell(cell) {
  const tools = new Map();
  for (const part of withoutNotes(cell).split(';')) {
    const m = part.match(/^([^:]+):\s*(.*)$/);
    if (!m) continue;
    const tool = m[1].trim();
    const values = m[2].split(',').map((v) => v.trim()).filter((v) => v !== '' && v.toLowerCase() !== 'none')
      .map((label) => ({ key: label.toLowerCase(), label }));
    tools.set(tool.toLowerCase(), { tool, values });
  }
  return tools;
}

/**
 * The list's rows in its own order, or null when the text has no table with Model and
 * Included on columns.
 * @param {string|null} text
 * @returns {{model: string, names: Map<string, {tool: string, values: {key: string, label: string}[]}>,
 *   included: Map<string, {tool: string, values: {key: string, label: string}[]}>}[]|null}
 */
export function parseIncludedModels(text) {
  if (text === null || text === undefined) return null;
  const lines = text.split('\n');
  const start = lines.findIndex((l) => {
    if (!l.trim().startsWith('|')) return false;
    const cells = cellsOf(l.trim());
    return cells[0] === 'Model' && cells.includes('Included on');
  });
  if (start === -1) return null;
  const header = cellsOf(lines[start].trim());
  const at = { included: header.indexOf('Included on'), names: header.indexOf('Command-line name') };
  const rows = [];
  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim();
    if (!line.startsWith('|')) break;
    if (/^\|\s*:?-{3}/.test(line)) continue;
    const cells = cellsOf(line);
    if (!cells[0]) continue;
    rows.push({
      model: cells[0],
      names: at.names === -1 ? new Map() : toolCell(cells[at.names] ?? ''),
      included: toolCell(cells[at.included] ?? ''),
    });
  }
  return rows;
}

/**
 * The models a subscriptions record includes, most capable first, each in the first tool
 * whose recorded subscription includes it. With `tool`, only that tool, and only models
 * the list gives that tool's command-line name for.
 * @param {ReturnType<typeof parseIncludedModels>} list
 * @param {string|null} subscriptionsText
 * @param {string} [tool]
 * @returns {{model: string, tool: string, name: string|null, subscription: string}[]}
 */
export function includedModels(list, subscriptionsText, tool) {
  if (!list || subscriptionsText === null) return [];
  const held = parseSubscriptions(subscriptionsText);
  const out = [];
  for (const row of list) {
    for (const [key, { tool: toolName, values }] of row.included) {
      if (tool !== undefined && key !== tool.toLowerCase()) continue;
      const mine = held.get(key);
      const match = mine && values.find((v) => mine.has(v.key));
      if (!match) continue;
      const name = row.names.get(key)?.values[0]?.label ?? null;
      if (tool !== undefined && name === null) continue;
      out.push({ model: row.model, tool: toolName, name, subscription: match.label });
      break;
    }
  }
  return out;
}

/**
 * The models that can be named and, when none can, why: the first reason that applies.
 * @param {string|null} listText the list, or null when the project has none
 * @param {string|null} subscriptionsText the record, or null when none is recorded
 * @param {string} [tool] only this tool, by its name in the list
 * @returns {{models: ReturnType<typeof includedModels>, reason: string|null}}
 */
export function modelChoice(listText, subscriptionsText, tool) {
  const list = parseIncludedModels(listText);
  if (!list || list.length === 0) return { models: [], reason: NO_LIST };
  if (subscriptionsText === null) return { models: [], reason: NOT_RECORDED };
  if (tool !== undefined && !parseSubscriptions(subscriptionsText).has(tool.toLowerCase())) {
    return {
      models: [],
      reason: `which ${tool} subscription the developer holds is not recorded on this machine. Ask them, `
        + 'then run node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>", or set TROPIS_SUBSCRIPTIONS.',
    };
  }
  const models = includedModels(list, subscriptionsText, tool);
  if (models.length > 0) return { models, reason: null };
  return {
    models,
    reason: tool === undefined
      ? NONE_INCLUDED
      : `the list includes no model for the recorded ${tool} subscription, and a model that costs extra is not used (FW-053).`,
  };
}

/**
 * The list's row for `name`, matched by its model name or any of its command-line names,
 * in any letter case; null when the list has none.
 * @param {ReturnType<typeof parseIncludedModels>} list
 * @param {string} name
 */
export function findModel(list, name) {
  const want = String(name ?? '').trim().toLowerCase();
  if (!list || want === '') return null;
  return list.find((row) => row.model.toLowerCase() === want
    || [...row.names.values()].some(({ values }) => values.some((v) => v.key === want))) ?? null;
}

/** `<Model> (<command-line name>), in <Tool>`, or without the name where the list gives none. */
export function modelLine({ model, tool, name }) {
  return name ? `${model} (${name}), in ${tool}` : `${model}, in ${tool}`;
}

/**
 * Whether `name` is a model the developer's subscriptions include.
 * @returns {{ok: true, entry: ReturnType<typeof includedModels>[number]}
 *   | {ok: false, reason: string|null, models: ReturnType<typeof includedModels>}}
 *   `reason` is set when nothing can be checked, null when the model is simply not included.
 */
export function checkModel(listText, subscriptionsText, name) {
  const { models, reason } = modelChoice(listText, subscriptionsText);
  if (reason !== null) return { ok: false, reason, models };
  const row = findModel(parseIncludedModels(listText), name);
  const entry = row && models.find((m) => m.model === row.model);
  return entry ? { ok: true, entry } : { ok: false, reason: null, models };
}
