# A project's user documentation is written and checked to be found by search — Implementation Plan

**Goal:** every page of a project's user documentation is written, published and checked so
that a search engine can find it and show it well, in each of its languages.

**Backlog item:** `user-docs-are-found-by-search`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review and the maintainer's review of the
guidance, which the first criterion asks for.

## Why

Checked at `0c7f36e`. `scripts/user-docs.mjs` writes one description for the whole site
and Open Graph and Twitter tags from it. No page but the site's root names a canonical
address, so each version's copy of a page competes with the others in search. There is no
sitemap. A site in several languages does not tell a search engine which pages are the
same page. `rules/user-docs.md` says nothing about search, and nothing looks at a page's
description, pictures or link text.

VitePress 1.6.4 offers all the build needs, read in the installed package
(`dist/node/chunk-*.js`):

- `description` in a page's front matter is that page's meta description, before the
  site's. Nothing to build.
- `sitemap: { hostname }` writes `sitemap.xml` into the build's folder. With `locales` set
  it groups the pages by language and lists each page's other languages as alternates.
- `transformPageData(pageData, { siteConfig })` is its build hook for adding to a page's
  own `frontmatter.head`; VitePress's documentation adds the canonical link this way. It
  also holds when the reader moves between pages in the browser, where `transformHead`
  does not. `siteConfig.pages` lists every page.

## Decisions

1. **VitePress's own features only**, on the maintainer's instruction of 2026-12-23 (FW-146,
   point 8): the sitemap setting and the `transformPageData` hook. No page's text, no built
   file and no part of the theme is changed. A canonical link differs from page to page and
   VitePress has no plain setting for that, so the configuration now holds one function. The
   guard case that says it holds none changes to: its own features, and this hook alone.
2. **Canonical.** Every page of every version names the page at the same path under
   `latest/`, in its own language. With `userDocs.address` set it is a full address,
   otherwise the path from the site's root, as the root page does today. A page removed
   since keeps a canonical link to an address that no longer exists; an older version is
   never rebuilt, so this cannot be known when it is built.
3. **Alternates.** On a site with several languages each page links every language's
   version of itself, its own included, and `x-default`, the default language's. They name
   pages under `latest/` in every version: Google reads alternates between canonical pages.
   They must be full addresses, so there are none without `userDocs.address`. Only pages
   that exist are named.
4. **Sitemap.** Written when `latest/` is built, at `latest/sitemap.xml`, listing the
   newest version alone. It needs `userDocs.address`. `build` prints its address, which the
   project gives to search engines: Tropis cannot write a host's `robots.txt`, which sits
   at the root of the domain.
5. **A page's own description is also its link preview's**, in the same hook. A tag the
   page's front matter already sets in `head` is left alone.
6. **The release notes page** is made by the build from the notes file. The front matter of
   the project's own `release-notes.md`, in each language's folder, is kept on it, so that
   page too can have a description.
7. **Warnings, not refusals**, as the criterion says: one line per kind naming each page,
   and for a picture or link its line. In `build`, `preview`, and a new command,
   `user-docs.mjs check`, which needs no installed generator, so a writer or reviewer sees
   them in a plan and not only at a release. `check` prints every warning, exits 1 where a
   build would refuse the pages, and otherwise 0.
   - No title: neither `title` in the front matter nor a `# ` heading.
   - No own description: only pages that are files of the project.
   - No alt text: `![](…)`, `![][…]`, or an `<img>` without `alt`. An `<img … alt="">` says
     that the picture is decoration, and passes.
   - Link text that is a bare address, an address written in the text included, since
     VitePress links it; or "here" or "click here", and "here" in the six languages Tropis
     has words for.
   Code, comments and front matter are not read.
8. **The guidance is a section of `rules/user-docs.md`**, so it arrives with the rule. Its
   word budget grows from 400 to 790 for it. It was drafted by an agent briefed as an SEO
   expert, against Google Search Central's and W3C's pages, and is put to the maintainer
   before the merge. The draft's advice to leave a forwarding page after a rename is out:
   the page would be in the sidebar and the sitemap. So are its lines on Mermaid, which the
   site does not draw.
9. **The review record** of a plan that changes `docs/user/` says the guidance was checked,
   in a line `Search guidance:` that opens *Found*, as `Public exposure:` does. Rule text in
   `rules/planning.md`, and a line in the fresh review's list. No guard: the existing line it
   mirrors has none, and a guard could see only that the words are there.
10. **The one backlog item**, `user-docs-are-reviewed-for-search`, is filed by
    `take-version.mjs` on the take that brings `user-docs-search.mjs`, where the project had
    `docs/user/` before that take, once, and not where `userDocs.off` holds `all` or
    `migration`.
11. **Tropis's own pages** get descriptions, and what `check` names in them is corrected.
    Its published address is not set in this plan: its next update asks for it, with the
    link preview's other settings.

## The guidance

Verbatim, appended to `rules/user-docs.md`:

~~~markdown
## Being found by search

For the published pages of `docs/user/`. The build adds the links to the newest version and
between languages, and the sitemap: write none of them.

- **Give each page a title no other page could carry.** In search results it stands alone:
  "Export a report as PDF", not "Exporting". Where newcomers use another word than the
  product does, work it once into the opening sentence, and never list synonyms. Make each
  heading say what its section holds. A section's first page may keep its plain name, such
  as "Troubleshooting": the site adds the product's name to every title.
- **Write each page its own `description` in its front matter.** Search results may show it
  under the title. In a sentence or two, say what the reader can do here and what could
  rule them out, such as "Needs an administrator account".
- **Name the file in a few plain words joined by hyphens, then leave it alone.**
  `export-report.md`, not `page2.md`. The path is the page's address, so moving or renaming
  it breaks bookmarks and search results; a reworded title is no reason to. If you must,
  rename it in every language, update the links to it, and have the host redirect the old
  address for good. Where the host cannot, keep the name.
- **Make link text name what it opens.** It should make sense read alone: "set up single
  sign-on", not "read more".
- **Write alt text that says what the picture tells the reader here.** "Export menu with PDF
  selected", not "screenshot". Explain a drawing in the text beside it and keep its alt text
  short; an inline SVG takes a `<title>` that its `aria-labelledby` names. Write a picture
  that is only decoration as `<img src="./…" alt="">`: without the `./` the build fails.
- **Translate everything the reader sees**, title, description, link text, alt text and the
  words inside drawings included, in the words people search with in that language. File
  names stay the same.
- **Review page by page what no check can judge.** `node .tropis/scripts/user-docs.mjs check`
  finds a missing title, not a vague one. Ask whether the title and description fit only
  this page, each link opens what it promises, the alt text matches the picture as it is
  now, and each translation reads naturally.
~~~

## Delivers

user-docs-are-found-by-search

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-user-docs-are-found-by-search -b plan/user-docs-are-found-by-search origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- VitePress's own features only (decision 1).
- The guidance changes only as the maintainer or a review finding asks.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- VitePress is not installed for the guards: what it does with the configuration is seen in
  a real build, in a scratch project made by `scripts/set-up-project.sh`.
- `escapeDescription` in `user-docs.mjs` relies on the generator tag following the
  description, so the hook must not write a `description` tag of its own.
- `sitemap.hostname` must hold the version's folder and end in `/`: VitePress joins each
  page's path to it and does not add `base`.
- The configuration file is in a scratch folder, so the hook's module is imported by its
  absolute address.

## Test levels

From `docs/playbooks/test-strategy.md`, a generated page:

- `unit`: what the hook adds to a page, and what the check finds in a page's text.
- `integration`: `build` and `check` run in a real folder against a stand-in generator; a
  take that files the backlog item.
- `end-to-end`: nothing here changes how a take works. Once, by the builder: a real build
  in three languages and two versions, its pages and sitemap read.
- `by hand`: none. Nothing here shows on a page.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs-search.mjs` | new: the page hook, the sitemap setting, the checks |
| `scripts/user-docs.mjs` | uses it in `stage`, `build` and `preview`; the `check` command |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/take-version.mjs` | files the backlog item |
| `rules/user-docs.md` | the guidance |
| `rules/planning.md` | the `Search guidance:` line |
| `.github/rule-budgets.json` | the rule's budget |
| `framework/workflow.md` | the fresh review checks the guidance |
| `commands/update.md` | says the take files the item |
| `guards/user-docs-search.test.js` | new |
| `guards/user-docs-languages.test.js` | **changes** — stops holding: the configuration holds no function, and is plain JSON; allowed by: criterion 3 |
| `guards/user-docs.test.js` | **adapts** — its stand-in generator reads the settings from the new form of the file |
| `scripts/user-docs-languages.mjs` | exports the list of pages |
| `guards/take-version.test.js` | **adapts** — new cases, none moved |
| `guards/release.test.js` | **adapts** — its scratch project copies the new script too |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `templates/README.md` | the operator guide's section |
| `docs/user/index.md` | description |
| `docs/user/install.md` | description |
| `docs/user/getting-started.md` | description |
| `docs/user/guides/index.md` | description |
| `docs/user/guides/developer.md` | description |
| `docs/user/guides/maintainer.md` | description, and a sentence on search |
| `docs/user/guides/contributor.md` | description |
| `docs/user/reference.md` | description |
| `docs/user/troubleshooting.md` | description |
| `docs/user/data-and-security.md` | description |
| `docs/user/release-notes.md` | description |
| `framework/DECISIONS.md` | the new entry |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-23-user-docs-are-found-by-search.md` | handover report, review record |

## Tasks

1. The search module with its unit cases.
2. `user-docs.mjs`: the hook, the sitemap, the warnings, `check`, the release notes page's
   front matter.
3. The item the take files.
4. The rule, `rules/planning.md`, the workflow and the budget.
5. A real build in a scratch project, three languages and two versions.
6. The documents, Tropis's own pages, the decision, the release note.
7. Append `## Handover report`; then a fresh-agent check of the rule, one fresh reviewer,
   the maintainer's review of the guidance, and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard user-docs-search` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard user-docs-languages` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard take-version` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in success | names the failing guard |
| `node .github/scripts/rule-budget.mjs check` | within budget | names the rule |
| the real build | canonical, alternates and `latest/sitemap.xml` as decisions 2 to 4 say, on every page | names the page |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | the maintainer's review, recorded here, and the fresh-agent check |
| 2, 3, 4 | `guards/user-docs-search.test.js`, and the real build |
| 5 | the same guard for the warnings; the text of `rules/planning.md` for the record |
| 6 | `guards/take-version.test.js` |

Append `## Handover report` to this file when the work is committed.
