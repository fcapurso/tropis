// Level: unit
/**
 * Backs the level criteria of product-readme-is-kept-current that live in command
 * and release text. Whitespace is collapsed so re-wrapping the markdown does not
 * fail the check.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(resolve(here, rel), 'utf8');
const flat = (text) => text.replace(/\s+/g, ' ');

describe('how a project chooses the README level', () => {
  const bootstrap = read('../commands/bootstrap.md');
  const stageAt = bootstrap.indexOf('## Stage 3a — Choose how Tropis keeps the README');
  const stage = flat(bootstrap.slice(stageAt, bootstrap.indexOf('## Stage 4', stageAt)));

  it('asks in Stage 3a', () => {
    expect(stageAt).toBeGreaterThanOrEqual(0);
  });

  it.each([
    ['Then run `/refresh-readme <level>`'],
    ['Recommend `writes` when the project had no `README.md`'],
    ['`suggests` when it had one'],
  ])('that stage contains %s', (phrase) => {
    expect(stage).toContain(phrase);
  });

  const refresh = read('../commands/refresh-readme.md');
  const levelAt = refresh.indexOf('**`/refresh-readme writes`');
  const level = flat(refresh.slice(levelAt, refresh.indexOf('**`/refresh-readme skeleton`', levelAt)));

  it.each([
    ['Commit that one file only'],
    ['Do not refresh'],
  ])('the level option contains %s', (phrase) => {
    expect(levelAt).toBeGreaterThanOrEqual(0);
    expect(level).toContain(phrase);
  });

  // Backs readme-skeleton-for-closed-products: both commands, and setup by hand, ask
  // whether the product is open or closed-source, and only the closed-source answer copies.
  const skeletonAt = refresh.indexOf('**`/refresh-readme skeleton`');
  const skeleton = flat(refresh.slice(skeletonAt, refresh.indexOf('**`/refresh-readme` with no option', skeletonAt)));
  const byHand = read('../bootstrap.md');
  const stepAt = byHand.indexOf('## Step 3a');
  const step = flat(byHand.slice(stepAt, byHand.indexOf('## Step 4', stepAt)));

  it.each([
    ['open or closed-source'],
    ['.tropis/templates/readme-skeleton-closed.md'],
    ['.tropis/templates/readme-skeleton.md'],
    ['do not ask'],
  ])('the skeleton option contains %s', (phrase) => {
    expect(skeletonAt).toBeGreaterThanOrEqual(0);
    expect(skeleton).toContain(phrase);
  });

  it.each([
    ['open or closed-source'],
    ['readme-skeleton-closed.md'],
    ['copy nothing'],
    ['already exists, in which case do not ask and leave it'],
  ])('bootstrap Stage 3a and Step 3a contain %s', (phrase) => {
    expect(stage).toContain(phrase);
    expect(stepAt).toBeGreaterThanOrEqual(0);
    expect(step).toContain(phrase);
  });

  const notes = read('../RELEASES.md');
  // /release rewrites these notes and the release job moves them from [Unreleased] under a
  // version, so the test pins the behaviour, not the wording or the section: in the newest
  // section that carries it, a numbered by-hand step asks for a README level with
  // /refresh-readme, and /update performs it because its bold lead is not marked Optional
  // (FW-023).
  const handSteps = (section) => {
    const handAt = section.indexOf('### After updating: what to do by hand');
    if (handAt < 0) return [];
    const hand = flat(section.slice(handAt, section.indexOf('\n### ', handAt + 1)));
    return hand.split(/(?=\*\*\d+\. )/).filter((s) => /^\*\*\d+\. /.test(s));
  };
  const readmeStep = notes
    .split(/^(?=## \[)/m)
    .flatMap(handSteps)
    .find((s) => s.includes('/refresh-readme writes'));

  it('the first update asks once, in a step /update performs', () => {
    expect(readmeStep).toBeDefined();
    expect(readmeStep).toMatch(/\/refresh-readme suggests/);
    expect(readmeStep).toMatch(/\/refresh-readme manual/);
    expect(readmeStep).not.toMatch(/^\*\*\d+\. Optional:/);
  });

  // Backs readme-check-that-finds-nothing-is-recorded: a check that finds the page
  // current moves refreshedAt, at writes and suggests only, with no yes asked.
  const quietAt = refresh.indexOf('## When nothing is out of date');
  const quiet = flat(refresh.slice(quietAt, refresh.indexOf('## At `suggests`', quietAt)));

  it.each([
    ['Only at `writes` or `suggests`'],
    ['ask nothing'],
    ['set `refreshedAt` in `docs/readme/readme.yaml` to the current `HEAD`'],
    ['Commit that one file only'],
    ['there is nothing to commit'],
    ['record nothing'],
  ])('the up-to-date section contains %s', (phrase) => {
    expect(quietAt).toBeGreaterThanOrEqual(0);
    expect(quiet).toContain(phrase);
  });

  it('both levels send an up-to-date page there', () => {
    const writesAt = refresh.indexOf('## At `writes`');
    const suggestsAt = refresh.indexOf('## At `suggests`');
    expect(flat(refresh.slice(writesAt))).toContain('do what *When nothing is out of date* says');
    expect(flat(refresh.slice(suggestsAt, writesAt))).toContain('do what *When nothing is out of date* says');
  });
});
