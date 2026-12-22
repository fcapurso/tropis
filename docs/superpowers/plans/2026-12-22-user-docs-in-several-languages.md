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

## Delivers

user-docs-in-several-languages

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-user-docs-in-several-languages -b plan/user-docs-in-several-languages origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- No language is named as an adopter's. No shipped translation of the labels: Tropis
  would have to keep them true.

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
| `templates/docs-site/language-paths.mjs` | new: the Markdown step of decision 5 |
| `templates/docs-site/theme/versions.mjs` | the reader's language and each version's |
| `templates/docs-site/theme/VersionPicker.vue` | stays in the language; labels |
| `templates/docs-site/theme/NewerVersion.vue` | stays in the language; labels |
| `templates/optional-features.yaml` | the new entry |
| `templates/README.md` | the operator guide's section |
| `guards/user-docs-languages.test.js` | new |
| `guards/user-docs.test.js` | **adapts** — a new export or argument, if any |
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
