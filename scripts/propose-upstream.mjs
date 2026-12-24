// Shared machinery: no part of this file is project-owned.
/**
 * The question an agent asks when a project keeps its own version of something Tropis
 * offers: whether to propose it to Tropis. optional-features.mjs and operator-guide.mjs
 * print it with their steps. take-version.mjs loads this from a clone with no packages
 * installed, so it imports none.
 */

/** The heading the printed steps point at. */
export const PROPOSING = "When the project's own version is better";

export const HOW_TO_PROPOSE = `${PROPOSING}, in whole or in part, raise proposing it
to Tropis yourself; developers seldom think of it:

a. Compare the two: read the project's version and what Tropis offers. It is better when it
   does something Tropis's does not, or does it more reliably. That a feature is not needed
   here, or not now, or costs too much, is no improvement.
b. Ask whether that improvement would help any project. Leave out everything that comes
   from this project's domain, platform or code: when nothing useful is left, say so to the
   developer in one line, and do not recommend proposing it.
c. Otherwise tell the developer what is better about it, and recommend queueing it for
   Tropis, so that every project gains from it. Queue nothing without their yes: a choice
   to keep their version is not one.
d. On a yes, add an entry to docs/BLUEPRINT-UPSTREAM.md, in the form
   .claude/commands/capture-learning.md gives, creating the file where it is missing: what
   the project's version does better, what Tropis's lacks for it, and nothing that names
   this project, its product or its files. /flush-upstream sends it.`;
