// Shared machinery: no part of this file is project-owned.
/**
 * The files the rule generator writes from a source file; empty when the path is not one.
 *
 * One answer, read by two things: the plan checks that refuse a plan listing a source
 * without what is written from it, and the guard that compares the two. A plan whose file
 * list names the rule but not what the generator writes forbids the regeneration the
 * generation guard then demands — a list written from memory got that pairing wrong in
 * two of three consecutive plans, despite a rule stating it. Kept here, not restated in
 * the checks, so the checks cannot drift from what the generator actually writes.
 *
 * - `.claude/rules/<n>.md` (a project's own rule, or a generated shipped one) → nothing;
 * - `.claude/rule-additions/<n>.md` → the shipped rule's `.claude/rules/<n>.md`;
 * - `.tropis/rules/<n>.md` (a shipped text) → its `.claude/rules/<n>.md`.
 *   A top-level `rules/` folder is not one: nothing generates from it, and in the
 *   framework's own repository it is the next release's source;
 * - `.claude/rule-areas.json` writes nothing by name: it changes every shipped rule's
 *   generated file, which the plan check asks for from the list of shipped rules (see
 *   plan-binding.js).
 *
 * A second agent tool's files would be named here too, beside the generator writing them.
 *
 * Pure — a repository-relative path in, paths out.
 *
 * @param {string} path
 * @returns {string[]}
 */
export function projectionOf(path) {
  if (path.includes('*')) return [];
  const source = /^\.claude\/rule-additions\/([^/]+)\.md$/.exec(path)
    ?? /^\.tropis\/rules\/([^/]+)\.md$/.exec(path);
  return source ? [`.claude/rules/${source[1]}.md`] : [];
}

/** The path of the file that holds every shipped rule's area. */
export const AREAS_FILE = '.claude/rule-areas.json';
