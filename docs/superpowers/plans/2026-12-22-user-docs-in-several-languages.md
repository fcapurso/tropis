# A project publishes its user documentation in several languages — Implementation Plan

**Goal:** a folder of `docs/user/` named for a language code, such as `nl-NL`, is a
language of the published site: its pages stand beside the default language's, with a
switcher, a sidebar, a search and a page language of their own.

**Backlog item:** `user-docs-in-several-languages`.

**Built by its author, reviewed fresh.** Nothing calls for handing it over: it fits this
session, and its design is settled while building.

**Merge authority: self-merge**, after the fresh review and the developer's look at the
screenshots.

**Merges after:** user-docs-writing-reaches-every-agent, user-docs-description-is-escaped

## Why

`stage()` in `scripts/user-docs.mjs` writes VitePress's whole configuration, with one
title, one sidebar and one search. Checked at `a88af1c`: it sets no `locales` and no
`lang`, so every page says `en-US`, VitePress's default, and a folder `docs/user/nl-NL/`
would be one more group of the English sidebar. A project cannot change that without
editing an installed file, which the installed-files guard refuses.

VitePress 1.6.4 does most of it once told. Read in the installed package:
`locales` gives each folder its `lang`, `dir`, `description`, `head` and `themeConfig`
(`dist/client/shared.js`, `resolveSiteDataByRoute`); its switcher opens the same page in
the other language (`theme-default/composables/langs.js`); its local search indexes each
locale alone. A locale's `head` replaces a site tag whose first attribute is the same.

## Decisions

1. **What names a language.** Two letters, or two or three letters with a script or a
   region, that Node's own language data knows: `nl`, `nl-NL`, `zh-Hans`, `fil-PH`. Three
   letters alone are never one, because `src`, `bin` and `new` are also language codes.
   A name that is a code in the wrong form, `nl_NL` or `nl-nl`, is an ordinary folder, and
   the build warns. A folder with the default language's own code is refused.
2. **The default language's code** is `userDocs.language` in `.tropis/project.json`,
   `en-US` when unset. Unset and with no language folder, the configuration is the same
   bytes as today.
3. **What a language says for itself is in its folder**, `docs/user/<code>/language.json`,
   optional: `description`, for the meta description and link preview, and `labels`, the
   site's own words ("On this page", "Search"). So no list in the settings names the
   languages again. `docs/user/language.json` may give `labels` for a default language
   that is not English; its `description` stays `userDocs.description`. An unknown key is
   refused, and a language that is not English with labels missing gets one warning.
4. **The build refuses** when a page exists in one language and not in another, naming
   each missing file, before it builds. A preview warns instead: a translation under way
   is what one previews. The release notes page is exempt while Tropis makes it.
5. **Pictures, videos and other files** of the default language are shared. The staged
   copy of a language's folder is filled with each such file it lacks, so the same
   relative address works in every language. `docs/user/<code>/public/` replaces files of
   `docs/user/public/`. In a language's page, an address starting with `/` opens that
   language's file or page where there is one, and a relative address that leaves the
   folder for a shared file opens the language's own when it has one. This is a shipped
   Markdown step, `templates/docs-site/language-paths.mjs`, used only by a site with
   languages.
6. **The release notes page** of each language is the same notes, marked as being in the
   default language, under a title the label `releaseNotes` can translate.
7. **Versions.** `versions.json` gains `languages`, the language folders with an
   `index.md` in each version's newest release tag, written only when there are any. The
   picker, the newer-version line and the notes redirect stay in the reader's language
   where that version has it, and open the default language where it does not.
8. The language logic is a module of its own, `scripts/user-docs-languages.mjs`: two
   more items of this sprint change `user-docs.mjs`.
9. A new decision record entry, extending FW-108 and FW-124.
10. The link to the newest version, in the line an older version shows, does nothing when
    clicked: VitePress's router takes the click. Seen in a browser with the script as it
    is on `main`. The line is rewritten here, so the link gets `target="_self"`.
11. `templates/optional-features.yaml` gets an entry, offered only when the product's
    screens speak several languages.
12. **Changed after the developer's look, 2026-12-23**, on their instruction to translate the
    site's fixed words and to use VitePress without any tweak:
    - The Markdown step of decision 5 is gone, and the step for front matter with it. An
      address starting with `/` is VitePress's own: the default language's page or file,
      and `/nl-NL/…` for the language's. Relative addresses and shared files work as before,
      since the files are copied into the staged folder.
    - Tropis has the site's own words in Dutch, French, German, Italian, Portuguese and
      Spanish, against the second global constraint. `language.json` replaces any of them.
    - The page for a wrong address and "Copied" are translated per language, through
      `themeConfig.notFound` and `--vp-code-copy-copied-text-content`. The headings of boxes
      and "Copy code" have one VitePress setting for the site, in the default language.
    - The line on an older version stands above the page's text on a phone, through theme
      slots, in place of two rules that overrode VitePress's classes.

## Delivers

user-docs-in-several-languages

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-user-docs-in-several-languages -b plan/user-docs-in-several-languages origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- No language is named as an adopter's. No shipped translation of the labels, until
  decision 12.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- VitePress is not installed for the guards. What it does with the configuration is seen
  in a real build and a browser, whose results go in the handover report.
- `scripts/user-docs.mjs` finds the project root from its own folder, so a trial build
  uses a scratch project made by `scripts/set-up-project.sh`.
- `user-docs-description-is-escaped` changes `metaOf` in the same file; this plan merges
  after it, and a language's description must get the same escaping.

## Test levels

From `docs/playbooks/test-strategy.md`, a generated page:

- `unit`: which folders are languages, the configuration, the missing pages, the labels,
  the address step, the published languages.
- `integration`: `build` run in a real folder against a stand-in generator: the refusal,
  the staged files, `versions.json`.
- `by hand`: how the switcher, the labels and the version line look, from screenshots.
- `end-to-end`: nothing here changes a take. Once, by the builder: a real build opened
  in a browser.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs-languages.mjs` | new: languages, labels, missing pages, configuration |
| `scripts/user-docs.mjs` | uses it in `stage`, `build` and `preview` |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/user-docs-words.mjs` | new: the site's own words, in seven languages |
| `templates/docs-site/theme/index.mjs` | the older-version line above the page's text on a phone |
| `templates/docs-site/theme/versions.mjs` | the reader's language and each version's |
| `templates/docs-site/theme/VersionPicker.vue` | stays in the language; labels |
| `templates/docs-site/theme/NewerVersion.vue` | stays in the language; labels |
| `templates/optional-features.yaml` | the new entry |
| `templates/README.md` | the operator guide's section |
| `guards/user-docs-languages.test.js` | new |
| `templates/docs-site/theme/home.mjs` | new: a version's first page |
| `guards/release.test.js` | **adapts** — its scratch project copies the new script too |
| `guards/optional-features.test.js` | **adapts** — the new entry, if a case lists them |
| `docs/playbooks/test-coverage.yaml` | the new script |
| `docs/user/guides/maintainer.md` | a sentence on languages |
| `docs/user/reference.md` | the language folder's row |
| `docs/verification/2026-12-22-user-documentation-in-several-languages.md` | the developer's look |
| `framework/DECISIONS.md` | the new entry |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-user-docs-in-several-languages.md` | handover report, review record |

## Tasks

1. The languages module with its unit cases.
2. `user-docs.mjs`, the address step and the theme.
3. A real build in a scratch project with three languages and two versions, opened in a
   browser at a computer's and a phone's width.
4. The documents, the optional feature, the decision, the release note.
5. Append `## Handover report`, then one fresh reviewer, the developer's look, and
   `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard user-docs-languages` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard user-docs` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in success | names the failing guard |
| a real build of `docs/user/` with the old and the new script | `diff -r` prints nothing but the installed theme's own code | a page or `versions.json` differs |
| the browser check of the three-language site | each switch, search, language attribute and picture as the criteria say | names what differs |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 4, 5, 6, 7, 8 | `guards/user-docs-languages.test.js`, and the browser check for 5 and 8 |
| 3 | the configuration in that guard, the browser check, and the developer's look |

Append `## Handover report` to this file when the work is committed.

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0, node
v22.24.0, VitePress 1.6.4 and Chromium through Playwright, on Linux x86_64, in a Claude
Code cloud session.

### Task completion

Tasks 1 to 4 are done.

### Verification results

- `guards/user-docs-languages.test.js` and `guards/user-docs.test.js`, run together from a
  copy of the source: `Tests: 77 passed, 77 total`.
- A site in one language, built with the script on `main` and with this one: every HTML
  page is the same once the hashes in file names are taken out, and `versions.json` is the
  same file. The theme's own script and stylesheet differ. Since decision 12 the theme's
  two further slots also leave empty comment marks in each page.
- A real site in English, Dutch and French, versions 1.0 (English), 1.1 (and Dutch) and
  1.2 (and French), opened in a browser by `.evidence/check.js`. Every address and page
  language was as expected: the switcher keeps the page; an address starting with `/` stayed
  in the language, before decision 12; `ankerketting` finds the Dutch page and `anchor` finds nothing there;
  1.2 to 1.1 to 1.2 stays Dutch, and 1.0 opens English; French to 1.1 opens English; the
  notes of 1.1 open the Dutch notes under `latest/`. An Arabic folder, in an earlier run,
  read from right to left.
- A picture of 9,000 bytes shared by three languages is published once.
- `preview` with a page missing warned, and showed the page once it was written.
- The self-check and the guards on the committed work: in the review record.

### Scope

Only files in the File Structure table. Worktree:
`../tropis-user-docs-in-several-languages`.

### Judgment calls

- Three letters alone are not a language, against the letter of the first criterion:
  `src`, `bin` and `new` are language codes too.
- A language's description and labels are in a file in its folder, not in the settings,
  so the folders stay the only list.
- Labels were not shipped in any language but English, and an address starting with `/` in
  a translated page stayed in its language: decision 12 changed both.
- A preview warns of a missing page where a build refuses it.

### What the plan got wrong

- Decision 10 came from the browser check. The same check showed that on a phone the line
  on an older version pushed the top bar down, under the open menu, so the menu could not
  be closed: two rules in `NewerVersion.vue` correct it. Both faults are on `main` today.

### Outstanding

The developer's look, `docs/verification/2026-12-22-user-documentation-in-several-languages.md`.

### After the developer's look

Decision 12, built and tried in the browser again on the same three-language site, whose
French folder has no `language.json` and whose Dutch one replaces one word. Every address,
page language and search result as in *Verification results*. The page for a wrong address,
the search box and its pop-up, the page links and "Copied" after a click are Dutch and
French on their pages; "Copy Code" and "TIP" are English on all three. At 1360 and 960
pixels wide the older-version line is above the bars, at 800 and 390 above the page's text,
and the phone's menu opens and closes.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus. The first reviewed the whole branch, the second the commit that
answered the first. Git 2.43.0, node v22.24.0, VitePress 1.6.4 and Chromium through
Playwright, Linux x86_64, in a Claude Code cloud session.

A third reviewed the commit of decision 12. Subagent tokens: 508821 (190,752, 143,096 and
174,973).

### Checks re-run

- By the first reviewer: the self-check, exit 1 on two cases of `guards/release.test.js`
  (finding 1); `--guard user-docs-languages` `27 passed`, `user-docs` `50 passed`,
  `private-material` `30 passed`, `optional-features` `23 passed`; the plan check; the
  three-language site and its browser check, every address and language `ok`; this
  repository's own documentation built with the old and the new script, 25 of 25 pages
  the same once file hashes and scope ids are taken out; seven guards broken on purpose,
  six caught.
- By the second reviewer: `--guard user-docs-languages` `29 passed`, `user-docs`
  `50 passed`, `release` `121 passed`, `optional-features` `23 passed`,
  `private-material` `30 passed`, `decision-titles` `17 passed`; four real builds, a
  preview, and the browser check; eight breaks, three caught.
- By the third reviewer: `--guard user-docs-languages` `30 passed`, `user-docs`
  `52 passed`, `release` `121 passed`, `optional-features` `24 passed`, `private-material`
  `30 passed`, `decision-titles` `17 passed`; the three-language site and its browser
  check, every line `ok`; three further real sites; five breaks, three caught.
- By the builder, after the last fix: the real build and the browser check, every line
  `ok`, and `bash scripts/check-blueprint.sh`
  `Self-check passed`, exit 0, on the branch rebased over both plans. That was before
  decision 12. The pull request's first run, after it, failed on two things the review
  had not run into: the new words module lacked the line that says it is shared, and the
  decision named it in backticks. Both fixed; the merge waits for the whole self-check in
  the pull request's own pipeline.

- After the rebase over the two plans this one merges after: every conflict was both sides
  adding at one place, in `RELEASES.md`, `framework/DECISIONS.md`,
  `guards/optional-features.test.js`, `templates/README.md` and
  `templates/optional-features.yaml`, and was settled by keeping both. A comparison of the
  branch's added and removed lines before and after the first rebase shows only the
  decision's new number and a heading both sides had. A real build with a quoted Dutch description writes it escaped on
  every Dutch page, and the browser check is `ok` on every line.

### Found

Public exposure: both reviewers read the added lines for names, home paths, hostnames and
addresses: nothing.

First review:

1. The self-check was red: a scratch project of `guards/release.test.js` lacked the new
   script — fixed, and the file added to the plan's table. The handover had left the
   self-check to this record without saying it had not finished.
2. A folder inside another named for a language, such as `guides/fr`, was shown as French
   — fixed: the build refuses it.
3. Front matter and `srcset` did not keep the language's files — fixed.
4. No rule tells an agent to write a page in every language, and a missing one is found
   only by the release's documentation job — kept: filed as
   `missing-translation-is-seen-before-a-release`, since the rule it belongs to is
   another item's work.
5. English notes read wrongly inside a right-to-left page — fixed.
6. The label `releaseNotes` did nothing for the default language — fixed.
7. The optional feature was recognised only by `language.json` — fixed.
8. The refusal did not say why a folder counts as a language — fixed.
9. Addresses in the text of raw HTML code were rewritten — fixed.
10. No test of where the version picker leads — fixed: the choice is a function of its own.
11. A version whose default language was another one opens its default — kept: rare, and
    in FW-146.

Second review, of those fixes:

1. A raw HTML tag with a `>` in an attribute was skipped — fixed, with a case.
2. The refusal of finding 2 also took `guides/FR`, which VitePress shows correctly —
   fixed: only the exact name.
3. Front matter text starting with `/` was rewritten — fixed: only the keys that hold an
   address.
4. The pattern of finding 7 missed `fil-PH` — fixed. It takes `ui/` for a language —
   kept, and said beside it.
5. Four fixes had no guard — fixed, one case or assertion each.
6. The wording of a refusal and an unwrapped line — fixed.

The second review's fixes are mechanical, each as the reviewer described it, and got no
review of their own.

Third review, of decision 12:

1. The headings of `> [!NOTE]` boxes have no setting in VitePress, so three of the words did
   nothing — fixed: the words are gone, and the guide says such a box takes a title.
2. A Chinese, Korean, Persian or Russian page lost VitePress's own "Copied" — fixed.
3. On a phone, pages with the layouts `page` and `home` lacked the older-version line or had it
   edge to edge — fixed. The page for a wrong address has no such place and goes without.
4. Four words a screen reader speaks in the search box could be translated — fixed.
5. This file was damaged and contradicted decision 12 — fixed.
6. Pages of a one-language site differ by empty comment marks — kept, harmless, and said in
   the handover report.
7. Two parts had no guard — fixed, a case each.
8. "Copied" could come from the wrong region — fixed.
9. Wording, and a space before a French colon — fixed.

These fixes are as the reviewer described them too, and got no review of their own.

### Outstanding disposition

- The developer's look: passed on 2026-12-23, recorded in
  `docs/verification/2026-12-22-user-documentation-in-several-languages.md`. They then
  asked for the site's fixed words to be translated with VitePress as it comes: decision 12.
- A raw HTML link to `/page` never gets the site's root, in any language, and did not
  before: kept, a Markdown link does.

### Learnings routed

- VitePress finds a page's language by a pattern anywhere in its path, and its router
  takes the click on a link to another version: in FW-146 and beside the code.
- Nothing for another project beyond what this item ships.

### Merged because

Three fresh reviews have reported, every finding is answered above, the checks pass, and the
developer has looked at the pages.

### Tests changed

- `guards/release.test.js` — **adapts**: its scratch project copies both scripts.
- `guards/optional-features.test.js` — **adapts**: the new feature joins the list of what
  a project that uses it has.
