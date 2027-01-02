# {{PROJECT_NAME}} — working with the framework

This project is developed with Tropis, the agent-project framework, set up inside this
repository: rules, commands and hook wiring in `.claude/`, the framework's code and
checks in `.tropis/`, the backlog in `feature-catalog.yaml`, specs and plans in
`docs/superpowers/`. All of it is committed, so a clone is a working copy.

## Setting up a working copy

    npm --prefix .tropis ci

A plan's worktree needs the same before its suite can run: the session that builds a plan
runs it, and the prompt `/dispatch` prints says so when a plan is handed over. When this project needs more than the
line above — a submodule, its own dependency install, a second tools package — write
every command, in order and one per line, in `.tropis/worktree-setup.txt`, the line above
included: the file replaces it rather than adding to it. Lines starting with `#` are
comments. An update moves one from `.claude/worktree-setup.txt` into it, and otherwise
never touches it.

An agent creates every branch in a worktree of its own beside this folder, never in this
folder: two sessions sharing it would move each other's branch. A hook refuses
`git checkout -b`, `git switch -c` and `git branch <name>` here and prints the command
that creates the worktree instead. Your own commands in a terminal are not affected.

`.tropis/project.json` holds the project's own settings: `name`, `public`, `ungated`,
`optionalFeatures` (*Your choice of optional features*), `operatorGuide` (*Keeping this
guide up to date*), `timeZone`, `tagFolders` (*What to type*), `allowedKeys` (*The
pipeline*, and *A commit that adds a secret* there), `allowedUploads` (*An upload in a workflow
of your own* there) and `testPatterns`, an
array of globs for test files beyond the usual conventions, which a plan must mark when it
edits one that exists.
No update replaces it; an update moves an older `.claude/project.json` into it.

The display name is `{ "name": "…" }`. Setup writes it when it is given one; the backlog
board is titled with it, and with this folder's name when the file lacks it.

**Plans are dated on your calendar.** A plan's file name starts with the day it was
written, and a check refuses one dated after today. Today is the UTC date unless the
file names a time zone, as `{ "timeZone": "Europe/Rome" }` (an IANA name). Name yours if
you work far from UTC: otherwise a plan written in the first hours of your day is
refused until UTC reaches the same date. A name that is not a time zone fails the check
and says so.

**If the repository is or will be public**, say so in that file, with `"public": true`
beside any key already there. Setup asks and writes it; a project that goes public later
writes the same key. Then the agent is told at every `git commit` and `git push` to read
what is going out for private material — people's names, customers, another project's
name or internals, home paths, hostnames — and to ask you before going on if it finds any;
a review record's *Found* opens with a `Public exposure:` line; and `/release` lists
anything private in the release window before drafting the notes. Without the key, or
with anything but `true`, none of this happens.

On GitHub, also run `node .tropis/scripts/saved-secrets.mjs remove` when you write that key:
the check for saved secrets cannot run in a public repository (*The pipeline*). Setup does it
with your answer, and the next update does it for a project that has not.

## What to type

    npm --prefix .tropis run next

`/next` is a report. It does not start the next command. The board is one page,
`docs/backlog-board/index.html`, to open in a browser: every open backlog item under its
band, and the closed ones after them. It is never committed, so no check reads it and no
merge or rebase conflicts on it. The git hooks that `npm --prefix .tropis install` writes
rebuild it at each commit, merge, checkout and rebase, and `npm --prefix .tropis run board`
rebuilds it at once, such as after an edit not yet committed, and prints its path. With
`-- --from main` it builds the page from the backlog as origin's main branch holds it, and
with `-- --from queue` as the paperwork queue holds it, from any checkout and without a
pull, and the page names which. Where
the install found a hook of your own, or `core.hooksPath` set, it wrote nothing there and
printed the line to add.

Each backlog item on the board expands to its acceptance criteria and the test levels
that cover each: sanity, unit, integration, end-to-end and by hand. A criterion of a
building or shipped item that nothing covers is a gap. A test names the criterion it
covers in a comment of the form `covers <level>: <backlog id>#<criterion number>`,
several separated by commas, numbers counting from 1, and the project's checks refuse one
that names nothing. The by-hand level is the passed entries in `docs/verification/`, one
file each, and in a verification log an update has not yet moved there.

**Tests in a hidden folder.** Tags are not read in a folder whose name starts with a dot.
If yours keeps tests, name it in `.tropis/project.json`, by its path from the repository
root: `{ "tagFolders": [".checks"] }`. Its tags then count everywhere, on the board, on
the testing page and when an item ships. A hidden folder inside it needs naming too. An
item shipped after the first tag there may change from legacy (below) to new work.
`.tropis/` is never read, and the project's checks refuse a name that is no folder or
whose tags can never count.

Line and branch coverage is your test tool's own report; Tropis measures nothing itself. A
stage script that measures writes it into `coverage/<stage>/`: `lcov.info`, in LCOV, which
most coverage tools write, plus whatever the tool writes beside it, such as its HTML
report. The pipeline keeps the folder as the run's artifact `tropis-coverage-<stage>` and
shows each file's lines and branches on the run's summary page. After a local run,
`node .tropis/scripts/coverage-summary.mjs <stage>` prints the same table, and the folder
holds the report to open. `coverage/` is ignored by git.

Items that shipped before tests could name criteria are **legacy**: an item already
shipped just before the first commit, on the checkout's first-parent history, that added
a covers tag. Their uncovered criteria are not gaps owed, and a criterion of theirs that
gains a tag counts as covered at once. The board shows new work's coverage and legacy's
apart, and marks a legacy item's uncovered criterion `legacy` instead of `gap`. In a
shallow clone, where that commit's parent is missing, it says legacy cannot be told
until `git fetch --unshallow`.

**An item ships only with every criterion covered or explained.** When a criterion is
deliberately not tested, the item says why under `untested`, by criterion number:
`untested:` then `3: Only the release notes say it.`, and the project's checks refuse a
number the item has no criterion for. The board and the testing page mark such a
criterion `untested`, with its reason, and count it neither as covered nor as a gap. The
pipeline refuses a pull request that moves an item to shipped while one of its criteria
has no covers tag, no passed check in `docs/verification/` and no reason, naming each;
`node .tropis/scripts/criteria-covered.mjs check` gives the same answer for your
branch's committed move against `origin/main` before you open it. Legacy items are never refused, so neither is
anything a project ships before its first covers tag.

**The testing page.** `npm --prefix .tropis run testing` builds one more page,
`docs/testing/index.html`, and prints its path to open in a browser: everything about
testing apart from the backlog board, which it links to and which links to it. It shows
every criterion of building and shipped items with the levels and the tests covering it,
filtered by gaps owed, building, shipped and legacy; new work's covered share over time,
one point per day from git history; each code stage's lines and branches per file, as
its test tool reported them, from the newest `tropis-coverage-<stage>` report whose run's
code is the main branch's (only prose and framework files differ), downloaded once with
`gh` into `docs/testing/reports/` (a stage with none reads not measured, and nothing is
added up); your `docs/playbooks/test-coverage.yaml`, your test strategy's levels, and the
latest checks in `docs/verification/`. `-- --offline` asks GitHub nothing. `docs/testing/`
is ignored by git: the page is never committed or published.

`/refresh-board` walks through banding and refreshing it; `/next` shows product work
and framework work as two streams, each with its next step: building the plan that is
waiting, or writing one. The session that writes a plan builds it and has a fresh agent
review it; before it starts, `node .tropis/scripts/dispatch.mjs --check <plan>` says what
is wrong with the plan. With bands written `/next` suggests by band, and by value over
effort points inside one, lists the ideas banded A or B to shape, and says when an epic
under way lost its turn. It names `/flush-upstream` when the upstream queue holds three entries, or
has one waiting and was last flushed more than 14 days ago. Before merging a change to
`.claude/` or `.tropis/`, run the framework's checks:

    npm --prefix .tropis test

They check the backlog's fields and invariants; the rule areas and the generated rules;
the installed files; the entry file; the references in the instruction pages; dated
documents; plans, review records and delivered backlog items; rule claims and temporary
clauses; and the upstream queue after a flush. A release that adds a check can turn this
project's checks red on something that was always wrong; the check's message names it.

`/next` opens with one line on the main branch: whether the last finished run of the
pipeline there passed or failed, naming the commit and, when it failed, the run. The
isolation helper that `/dispatch`'s prompt runs prints the same line before it creates a
worktree, and creates it either way, and the workflow's merge sequence ends with
`node .tropis/scripts/main-status.mjs --wait HEAD`, which waits for the run the merge
started and exits non-zero when it fails. On a gated main branch,
`node .tropis/scripts/main-status.mjs --pull-request <N>` does the same for a pull
request set to merge itself. It waits until it has merged, bringing its branch up to
date when `main` moves, and says why when it did not merge. A pull request set to merge
by rebase is not brought up to date that way: it stops and says to rebase the branch and
run it again. Run
`node .tropis/scripts/main-status.mjs` for the line alone. Each asks GitHub through `gh`, for push runs of
`.github/workflows/pipeline.yml`; where it cannot — no `gh`, not signed in, an origin that
is not on GitHub — it says it could not tell, and why.

`node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>` sets a pull
request to merge itself as a squash, with that subject and body: through
`gh pr merge --auto`, or, in a Claude Code cloud session, which refuses `gh` GitHub's
GraphQL interface, through that session's own route. It prints one line and exits
non-zero, saying why, when the pull request was not set. Before setting anything it
waits up to 3 minutes while the pull request reads clean, as one just marked ready does
until its run starts, and says so.
`node .tropis/scripts/auto-merge.mjs <N> --rebase` sets it to merge by
rebase instead, keeping each of its commits on `main`, and refuses unless the pull
request is prose by the pipeline's own plan: the paperwork queue lands this
way (`.claude/framework/workflow.md`, *Branching*).

`node .tropis/scripts/paperwork.mjs add` puts a session's paperwork steps, each a
commit of prose by the pipeline's own plan, on one queue on `origin`, the branch
`tropis/paperwork`; `paperwork.mjs land` rebases the queue on `main`, opens its pull
request and sets it to merge itself by rebase; `paperwork.mjs` alone says how many
steps wait and whether the oldest is a day old, when the queue is due to land
(`.claude/framework/workflow.md`, *Branching*). The queue is for a gated main branch:
where yours is not, a session pushes such a step straight to `main` when
`pipeline.mjs to-main` allows every file in it, and merges it like any change otherwise.

`node .tropis/scripts/ci-minutes.mjs <from> <to>` says what the pipeline cost per
merged pull request between two dates: the billed minutes of every run created in
those days, each job rounded up to a whole minute as GitHub bills it, divided by the
pull requests merged into the main branch in the same days, split by workflow and by
job. Add `--compare <from> <to>` to see a second window beside the first, for
example the month before and after a change. Minutes are counted as on a Linux
runner. On a public repository nothing is billed, and it says the figures are what
the runs would cost. It asks GitHub through `gh`, page by page, and tries each call
three times before it says it could not tell.

`.github/workflow-triggers.yaml` records every automatic trigger of your own
workflows (every event but `workflow_dispatch` and `workflow_call`): how often it
starts, what it bills for each merged pull request, and why. The framework checks
fail, naming the workflow and the event, on a trigger it does not record, an entry
for a trigger that is gone, any `workflow_run`, and a `push` or pull request trigger
with no branch, path or tag filter outside `pipeline.yml`; an entry's `exception`
lets one of the last two through, saying why. `.tropis/templates/workflow-triggers.yaml`
holds the entries for the pipeline's own triggers. Setup and an update write the entry for
`tropis-saved-secrets.yml` (*The pipeline*), the one shipped workflow that starts by itself.

When two plans are built at once, `node .tropis/scripts/plan-overlap.mjs --claim <plan>`
runs as a backlog item moves to `building`: where the plan shares a file with a plan
already in `building` it writes `Merges after` into the plan's header, and `node
.tropis/scripts/plan-overlap.mjs --wait <plan>` before the merge waits until those backlog
items have shipped. It stops, naming the plans, when those it waits for merge after it in
turn, and the claim never writes such a loop. The backlog, the bands file, the board's
page, the release notes and the decision record do not count as shared.

Pull requests open one at a time, under a merge token on `origin`, the branch
`tropis/merge-token`:
`node .tropis/scripts/merge-token.mjs take` before a session opens one, waiting while
another holds it, and `release` once `main-status.mjs` has reported. Sessions waiting
for it form a line, and a free token goes to the one that has waited longest. To make every
session wait — while you run something by hand, say — run
`node .tropis/scripts/merge-token.mjs take --hold`, and `release --hold` after; `/release`
does this itself. `node .tropis/scripts/merge-token.mjs` alone says who holds the token
and for how long, as the second line of `/next` does. A project that took an earlier
release has the old token at `refs/tropis/merge-token`; once every checkout runs this
release, delete it with `git push origin :refs/tropis/merge-token`.

`/sprint` plans a sprint with you and runs it: it proposes about 20 effort points from
the top of the ranking, you agree the backlog items and their order, and when you say to
start it starts the whole team at once, one session per backlog item or bundle, each of
which delivers its backlog item through the workflow, waits by itself for what it depends
on, and merges its own work under the merge token. Each team member started as a session
starts on the model the sprint names for it, a Claude Code model alias: `opus` unless you
agreed another for it, and never `fable` unless you name it for that backlog item. Ask
it where the sprint stands at any time; team members that need you come
first, then any that has not moved for an hour. `node .tropis/scripts/sprint.mjs status` prints the same from the shell; the
agreed sprint's record is the branch `tropis/sprint` on `origin`, which nothing deletes (a
project with no `origin` keeps it in a file under `.git/`).

## The product's user documentation

The documentation your product's users read lives in `docs/user/`, as Markdown: setup
wrote one page per section, overview, getting started, install and licence, a guide per
role in `guides/`, reference, troubleshooting, data and security, and release notes, each
with a comment saying what it carries. Add pages and folders as you need; the sidebar
lists the skeleton's sections first, then yours, and a folder is a group whose `index.md`
is its own page. The release notes page is made from your release notes file, so write
the notes there. A plan that changes what your users can do, or what they are told,
updates the page that carries it, as the workflow's doc closeout says.

    npm --prefix .tropis run docs

opens it on your own machine, as the next version, and reloads as you edit. The first
run installs the site generator, VitePress, into `.tropis/docs-site/node_modules/`; no
other command or job installs it.

    node .tropis/scripts/user-docs.mjs build --out <folder>

builds the version tagged on `HEAD`, `vX.Y.Z` as `X.Y` (or the one `--version` names),
into `<folder>/X.Y/`, and, when it is the newest, again into `<folder>/latest/` with an
`index.html` that opens it. It always writes `<folder>/versions.json`, which every page
reads to fill its version picker and, on an older version, to link the newest; a version
counts as published when its release tag holds `docs/user/index.md`, so the build needs
the repository's tags. Search finds pages of the version being read. Upload the folder to
the host of your choice, adding to what is there: each earlier version's folder stays as
it was. Tropis names no host.

A site served under a path rather than at its domain's root, such as a GitHub Pages
project site at `https://<owner>.github.io/<repository>/`, sets
`"userDocs": { "root": "/<repository>/" }` in `.tropis/project.json`, so every link, the
version picker and the `index.html` redirect stay inside it. The default is `/`.

A link to the documentation previews with what the project says about it. Set
`"userDocs": { "description", "image", "address" }` in `.tropis/project.json`:
`description` is one sentence on what the product does; `image` is a picture, either an
`http://` or `https://` address or a path under `docs/user/public/` such as
`preview.png`; `address` is the full address the site's root is published at, such as
`https://<owner>.github.io/<repository>/`, whose path must equal `root`. Every page then
carries the description as its meta description and Open Graph and Twitter card tags
with the site title, the description and the picture, whose address is made absolute
from `address` and the version's own folder (a path picture without `address` writes no
picture tag). While one is not set, or the picture's file is missing, `build` and
`preview` print a warning saying how to set it, and the release run shows it as an
annotation; the build still succeeds. Setup asks for them, and `/update` while you have
neither set nor declined them.

The project can add its own styles. A file `docs/user/theme.css`, beside the pages, is
loaded after the shipped theme's styles when it exists, in the build and the preview. It
is yours: an update replaces `.tropis/docs-site/` and never touches it. It suits framing
screenshots, or dimming them in dark mode:

    .vp-doc img { border: 1px solid var(--vp-c-divider); }
    .dark .vp-doc img { filter: brightness(0.85); }

**How it should read.** An agent that touches a page of `docs/user/` is handed a short
rule with Tropis's baseline for writing to a product's users: one task per short page, in
the words of the platform your product lives in, with nothing on it addressed to the
people who build the product. Your own style goes in `.claude/rule-additions/user-docs.md`,
as plain text with no header. It is handed over with the baseline, and wins where the two
differ. Write there what you agree about tone, wording and spelling, and each correction
you do not want to make twice.

Text for your users that lives elsewhere, such as email templates or a video's narration,
gets the same rule once its path is in the rule's area. Add it in
`.claude/rule-areas.json`, keeping what is there:

    "user-docs": ["docs/user/**", "emails/**", "video/narration/**"]

After changing either file run `npm --prefix .tropis run rules`, and commit the rule it
writes. Once the project uses this documentation, setup and `/update` offer to write the
style with you, while you have neither written nor declined one.

**Being found by search.** The same rule ends with guidance on titles, descriptions, file
names, headings, link text, alt text and translations. Give each page its own description,
which search results and link previews show, at the top of the file; a page without one has
the project's:

    ---
    description: Save a report as a PDF and send it. Needs an administrator account.
    ---

The release notes page keeps the one you write in its file. The rest is done for you. Every
page names the same page of the newest version as the one to show, so that old versions do
not compete with it, and names its other languages. A version you published
before Tropis did this does neither, until you build and upload it again. When you rename
or remove a page, older versions still name its old address: have your host redirect it. Once
`userDocs.address` is set, `latest/sitemap.xml` lists the newest version's pages in every
language; `build` prints its address. Give that address once to each search engine, in its
webmaster tools or in the `robots.txt` at the root of your domain. The language links need
the address too.

    node .tropis/scripts/user-docs.mjs check

names each page without a title or a description of its own, each picture without alt
text, and each link whose text is a bare address or the word "here". `build` and `preview`
print the same, and still work. It exits 1 only for what `build` refuses. What no check
can judge, such as whether a title is clear, the reviewer of a plan that changes a page
reads for, and the plan's review record has a `Search guidance:` line saying what was
found.

The documentation can be in several languages, on one site. Give each language beside
the default one a folder directly under `docs/user/`, named for its code, `nl`, `nl-NL`
or `zh-Hans`, that holds every page again at the same relative path, translated:

    docs/user/index.md            docs/user/nl-NL/index.md
    docs/user/guides/export.md    docs/user/nl-NL/guides/export.md

The folders are the only list of languages. Three letters alone, such as `fil`, need a
region, `fil-PH`, because ordinary names such as `src` are also language codes. The pages
outside those folders are the default language; set its code, `en-US` unless you say
otherwise, as `"userDocs": { "language": "<code>" }` in `.tropis/project.json`. Every page
then has a switcher that opens it in another language, and each language has its own
sidebar, search and page language. While one language has a page another lacks, `build`
fails, and so do the framework's checks on a pull request, each naming the page; `preview`
only warns, so you can look at a translation under way.

A page that changed after its translation did is named by `check`, `build` and `preview`,
with the `git diff` command that shows what changed. It is a warning: git cannot tell
whether the change needs translating. Any later change to the translation clears it. Where
nothing needs translating, that change is one line in the translation's front matter, which
readers never see:

    translationChecked: "2026-12-23, spelling only"

Translations are compared with the default language's page only, so a correction made in one
translation asks nothing of the others. `/release` runs `check` before it drafts anything,
stops while a page is missing, and asks you about translations out of date.

- **Words of the site itself.** The sidebar's labels are your pages' titles. The rest,
  such as *On this page*, *Search* and the page for a wrong address, Tropis has in English,
  Dutch, French, German, Italian, Portuguese and Spanish, for any region of them. For
  another language, to replace a word, and for the link preview, write
  `docs/user/<code>/language.json`:

      {
        "description": "<the description, in this language>",
        "labels": { "search": "<…>", "onThisPage": "<…>" }
      }

  Both keys are optional. Without a description the language uses the project's; in a
  language Tropis has no words for, a label you leave out stays English, and the build
  names it in a warning. The keys are listed under `LABELS` in
  `.tropis/scripts/user-docs-words.mjs`. For the default language put `labels` in
  `docs/user/language.json`.
- **A few words are the same in every language.** VitePress, which builds the site, has one
  setting for the whole site for the headings of `:::` boxes, such as *TIP*, and for *Copy
  code*: they are in the default language, and a further language's `language.json` that
  names one fails the build. A `> [!NOTE]` box is headed in English. Give a box its own
  title to have it in the page's language, `::: tip Conseil` or `> [!NOTE] Remarque`. Some
  labels only a screen reader speaks, such as *Sidebar Navigation*, are always English.
- **Pictures, videos and other files are shared.** A translated page keeps the relative
  address of the page it translates, such as `images/export.png`. To replace a file for one
  language, put yours at the same path in its folder: `docs/user/nl-NL/images/export.png`.
  An address starting with `/`, such as `/export.png` for a file in `docs/user/public/`, is
  the same file in every language: for a language's own, put it in
  `docs/user/nl-NL/public/` and write `/nl-NL/export.png` in that language's pages.
- **Links.** Link pages by relative address, `../install.md`, and a translated page's links
  stay in its language as they are. One starting with `/` opens the default language's page:
  in a translated page write the language first, `/nl-NL/install`. Name no folder inside
  another for one of your languages, such as `docs/user/guides/fr/` on a site in French: the
  build refuses it.
- **The release notes page is in every language**, from the one notes file, untranslated,
  under the title the label `releaseNotes` gives.
- **Versions.** Choosing another version stays in the reader's language where that version
  has it, and opens the default language where it does not.

A release publishes the documentation. Your promote pipeline calls
`.github/workflows/tropis-docs.yml` after it pushes the tag, with a job such as

      docs:
        needs: <the job that pushes the tag>
        uses: ./.github/workflows/tropis-docs.yml
        secrets: inherit
        with:
          commit: <the tagged commit>

That workflow has two jobs, so that a compromised package of the site generator cannot use
what your upload was given:

- The first, `build`, installs the site generator's packages and builds the pages. Its token
  can only read the repository, and it gets none of your secrets.
- The second, `publish`, has the permissions your job grants and the secrets
  `pipeline/secrets.txt` lists for `docs`, as environment variables (*The pipeline*). It
  installs and builds nothing. It takes the folder the first one built, and runs
  `pipeline/docs/publish.sh <folder>`.

A package your script installs itself still runs with those rights, so name its exact version
there, or use a tool the runner already has. On a runner of your own, both jobs may run on one
machine, where what the first leaves running could reach the second. What the build made is
published as it is: the split protects your repository and your secrets, not the pages.

Your job needs no `permissions:` for this. Where the job lists some, because your script
pushes a branch say, or its workflow does at the top, include `contents: read` or
`contents: write`: otherwise GitHub does not start the run, and none of the promote
pipeline's jobs run.

When only the upload failed, re-run the failed job within a week. Later, or once a newer
major.minor is released, re-run the job `build` of the same run, for as long as GitHub lets you,
and publishing follows it. Publishing refuses pages built before that newer version, which would
replace its pages in `latest/`. Once a newer patch of the same version is released, such as
1.4.1 after 1.4.0, re-run neither: both have one folder, and the older pages would replace the
newer ones.

Your script uploads the folder to the host you chose, adding to what is there. Without the
script, the run says the documentation was built but not published. Nothing builds it on a
pull request or a push, so it costs two short jobs per release.

To turn any of it off, list it in `.tropis/project.json`:

    { "userDocs": { "off": ["publishing"] } }

`all` turns the whole of it off; `publishing`, `migration` and `closeout` turn off a
part; a section's name, such as `troubleshooting` or `release-notes`, tells Tropis to
leave that page to you. The section names are `overview`, `install`, `getting-started`,
`guides`, `reference`, `troubleshooting`, `data-and-security` and `release-notes`.

A project that took the release bringing this, rather than being set up with it, got the
skeleton where it had no `docs/user/`, and backlog items, filed once by `/update`, to
move the user documentation it already had into `docs/user/` and to retire each other
way it built or published documentation. One that already had `docs/user/` when it took the
release bringing the guidance on search got one more, to review every page against it.
`migration` turns those items off; `all` turns off the skeleton as well. A later update
files none of them again.

## Your test strategy

`docs/playbooks/test-strategy.md` says what your project tests where: its principles,
each test level with what it proves, when it runs, whether it blocks a merge and where
its tests live, which levels each kind of change needs, and what is deliberately not
covered. Setup drafted it from your pipeline's stages and you confirmed it; where your
project has none, copy `.tropis/templates/test-strategy.md` there and fill it in. Every
plan names the test levels its change needs from this page, so change it in the same
plan that adds, fills or empties a stage. Keep its level names: `sanity`, `unit`,
`integration`, `end-to-end` and `by hand` are the ones the backlog board's coverage
counts.

**Keeping new work on the strategy.** To have the framework checks say when an
endpoint, a screen or a source file has no test watching it, copy
`.tropis/templates/test-coverage.yaml` to `docs/playbooks/test-coverage.yaml` and
list them there. Each endpoint, each journey through a screen, and each source path
is marked `automated` with the test that watches it, `manual` with why it is checked
by hand, or `planned` with the backlog item that will test it, which must not have
shipped; a source path that cannot change what the product does, such as prose, is
marked `none` with why. Source paths are patterns over the files git tracks, and
each file belongs to the first entry that matches it. The checks fail on a tracked
file no entry matches, an entry that matches nothing, and an endpoint or screen the
code has and the file does not list, or the other way round, naming the entry to add
or remove. So a plan that adds an endpoint, a screen or a source file adds its entry
in the same plan.

Tropis lists the tracked files itself. Endpoints and screens it cannot find for you:
write a command that prints them, one id per line, run from the repository root —
for instance a script that reads your router's table — and name it in
`.tropis/project.json`, as `"testCoverage": { "endpoints": "<command>", "screens":
"<command>" }`. The ids in the file are what the command prints. Until a command is
named, that list is not compared, and the checks say so once.
`node .tropis/scripts/test-coverage.mjs` lists the differences.

**A check by hand that goes stale.** A screen in `docs/playbooks/test-coverage.yaml` may
list its `sources`, patterns naming the tracked files behind it, and each entry
`/manual-check` writes names the screens its steps look at on a `- **Screens:**` line.
A passed check goes stale once one of those files changes after the newest passed check
of that screen: the board and the testing page stop counting it as covering its
criterion, and the testing page marks it stale with the files that changed. A later
passed check naming the screen makes it current again. `/release` runs
`node .tropis/scripts/stale-checks.mjs`, which lists the stale checks (`--all` lists
every one), puts their steps into the check on staging, and names each step that asks
more than how a screen looks as one to turn into an end-to-end test. A screen without
`sources`, a check that names no screen, and an entry in a verification log an update
has not yet moved into `docs/verification/` never go stale. Your test strategy page
says whether the project tunes this.

**Data kept between versions.** The page's section of that name says whether your product
keeps data an installation still has after it upgrades: records, settings, saved files, a
database's rows. Where it does, each released version leaves a sample of what it stored in
the folder the section names, and a unit test of yours reads every sample there with the
current code, so an installation that skipped versions is covered too. `/release` makes
the new version's sample, the way the section says, and commits it with the notes. The
framework checks fail while a released version has no sample, a released version being a
`vX.Y.Z` tag or a version heading in `RELEASES.md`. A version whose sample can no longer
be made is named there with why, and a product that keeps nothing says no.
`node .tropis/scripts/stored-data.mjs` lists what is missing. Make samples from made-up
data, never from a real installation.

## Your architecture page

`docs/architecture.md` shows how your project is built: hand-written prose for what
lasts (its layers, main flows, who it calls the platform as, the path from a commit to a
running site, pointers into your decision record), and lists of what exists, written
from your code between generated markers. Your own `pipeline/architecture.mjs` reads the
code and renders those lists; after changing anything it reads, run
`npm --prefix .tropis run architecture` and commit the page. The framework checks fail
on a list that differs from a fresh render, on a path or decision the prose names that
does not exist, and on a diagram off the shared palette. The page stays in the
repository: it is never published with the user documentation. Setup drafted it; where
your project has none, copy `.tropis/templates/architecture.md` there and
`.tropis/templates/architecture-generator.mjs` to `pipeline/architecture.mjs`, and fill
them in.

## Your dependencies' licences

To have the framework checks hold your product's dependencies to the licences you
allow, copy `.tropis/templates/allowed-licences.yaml` to the root of the repository
and list the SPDX identifiers your product may ship. The checks then read every npm
lock file in the repository and fail on a production dependency whose licence the list
does not allow, or that declares none, naming the package and its licence. An
exception lets one package through, with the reason. Give it the licence the package
declares, as `licence`, and it stops covering the package when that licence changes.
Which licences to allow is your decision; an agent never adds one. Development-only
dependencies are not checked.

With the dependencies installed, `npm --prefix .tropis run notices` writes
`THIRD-PARTY-NOTICES.md`, crediting each production dependency with its licence and
the licence text it ships. Commit it; the checks fail while it credits other packages
than the lock files hold, so run it again after each change to a lock file.
`node .tropis/scripts/dependency-licences.mjs check` runs the check alone.

## Your choice of optional features

Some of Tropis is optional: the pipeline and its gate, the test strategy page, the
architecture page, versioned user documentation, the licence check and more. An update
offers each one you neither use nor have decided on, whichever release brought it. It first
looks at what your project already does for the same job, then you choose: take the feature
as it ships (`adopted`), bring your own practice into it (`moved`), keep part of each
(`hybrid`), leave it (`declined`), or keep your practice and propose it to Tropis
(`proposed`). The choice is recorded under `optionalFeatures` in `.tropis/project.json`, and
no later update asks about it.

When you keep something of your own because it is better than Tropis's, in whole or in
part, the agent says what is better about it and, where that would help any project,
recommends proposing it to Tropis. Nothing goes in the queue, `docs/BLUEPRINT-UPSTREAM.md`,
without your yes, and nothing leaves the project until `/flush-upstream`. An update also asks
this once about each feature you declined or took in part before. Your choice stays as it
was, and how this was settled is kept beside it.

    node .tropis/scripts/optional-features.mjs

lists what is still open. With `show <id>` it says what one feature offers and what you
chose, a declined one included. `forget <id>` drops the choice, so the next update offers
it again, and says when a setting or a file must go too, such as `ungated`.

## Keeping this guide up to date

This guide, `.tropis/README.md`, is the project's own: change it as you like, and no
update rewrites it. Setup wrote it from `.tropis/templates/operator-guide.md`, which each
update replaces. `/update` compares the two and offers each section where the current
guide says something yours does not. A section you take is written into yours; text of
your own in it is kept, and the update looks with you at where it stands. When your own
text is better, the agent asks whether to propose it to Tropis. One you leave is
offered again when Tropis changes it, or never, if you say the project writes that section
itself. Both are recorded under `operatorGuide` in `.tropis/project.json`; delete a
section's entry there to be offered it again.

    node .tropis/scripts/operator-guide.mjs

lists what is open now. `--releases <clone>`, with the path of a Tropis clone, lets it tell
your own text from what an earlier release wrote; without it, `write` keeps both.

## Where the framework lives

This project was set up from the framework at `{{BLUEPRINT_URL}}`. General adoption,
the development cycle, and maintenance after setup are documented there — start at
its README, not by copying those pages into this repository.

Before taking a release, `node scripts/check-version.mjs <project>` from your Tropis clone at that tag says whether it is safe, safe with these steps, or not now — not now means do not take it yet and look at the checks it names as failing because of the release; checks already failing before the release are listed apart and do not count against it, and a check failing only on lines of your documents that name what the release removed makes each such line a step instead — and it changes nothing in the project.

To take a newer release, check out its tag in your Tropis clone and run
`node scripts/take-version.mjs <project>` from it. The project must have no uncommitted
changes, and the command never commits. A `<path>.new` file means you had changed that
file: merge it into the file beside it and delete it; until you do, the installed-files
check fails. The report also lists, under *Needs a decision*, each line of your entry
files, README, this guide and `docs/` that still names a file, command or script option
the release removed; `/update` proposes a correction for each. Under `docs/`, plans,
specs, recorded checks and documents marked generated or historical are not searched. A
command's fill-ins are carried by name, and the report's *Fill-ins* list names any that
is new, renamed, asks for something different or is gone, with the text of one that is
gone. Your own hook entries and other settings in `.claude/settings.json` are kept.
When a release stops shipping a rule you had edited or added to, your text is
kept as your own rule in .claude/rules/, with the area it had; delete it if you no longer
want it. Lines in `.gitignore` and `.gitattributes` are added only when missing, whether you
wrote yours with a leading slash or without one. To keep one of the framework's paths in
exported copies, such as `docs/readme/`, add a line such as
`/docs/readme/ -export-ignore` to `.gitattributes`, and no update excludes it again. A
breaking release asks for `--accept-breaking` after you read its notes. A
project set up before versions were recorded passes `--from` and the version it holds.
The framework's README has the details.

## The files you own

These are the files this project owns to tailor Tropis. No update replaces any of them;
where an update merges one or moves it, its report says so.

| File | What reads it | Format |
|---|---|---|
| `.tropis/project.json` | `name` the backlog board; `public` the commit and push hook, review records and `/release`; `ungated` the commit hook and the pipeline's `host` step; `timeZone` the plan date check; `testPatterns` the plan checks and the test replay; `tagFolders` the board, the testing page and the check on shipping; `allowedKeys` the framework stage's search for keys and the commit hook's search for secrets; `allowedUploads` the check on uploads in your own workflows; `userDocs` `user-docs.mjs`; `testCoverage` `test-coverage.mjs`; `optionalFeatures` `optional-features.mjs`, which `/update` runs; `operatorGuide` `operator-guide.mjs`, which `/update` runs; `evidence` the search of test evidence, which pictures stay and, for `notPasswords`, the check for saved secrets | JSON object, each key optional: *Setting up a working copy*, *What to type*, *The pipeline*, *The product's user documentation*, *Your test strategy*, *Your choice of optional features*, *Keeping this guide up to date* |
| `.tropis/README.md`, this guide | the people who work on the project; `operator-guide.mjs` | Markdown: *Keeping this guide up to date* |
| `.tropis/worktree-setup.txt` | the prompt `/dispatch` prints, for each worktree a plan creates | one command per line, `#` for comments: *Setting up a working copy* |
| `AGENTS.md` | every agent session, through `CLAUDE.md`; the entry-file check; `generate-rules.mjs` for the files it imports | Markdown, starting with the workflow's `@` import |
| `.claude/settings.json` | Claude Code; an update merges it, keeping your keys and hook entries | Claude Code's settings JSON |
| `.claude/rule-areas.json` | `generate-rules.mjs` (`npm --prefix .tropis run rules`) | JSON: each rule's name and the path globs it loads for |
| `.claude/rule-additions/` | `generate-rules.mjs`, which appends each to the shipped rule of its name | plain Markdown, one file per shipped rule, no header |
| your own rules in `.claude/rules/` | Claude Code, by each file's `paths:` header | Markdown with a `paths:` header |
| the fill-ins of `.claude/commands/` | the command they sit in; an update carries them by name | the text between a command's project-owned markers |
| `pipeline/prose.txt` | the pipeline's plan, its branch environments and the paperwork queue; the commit hook, through `pipeline.mjs to-main` | one pattern per line: *The pipeline* |
| `pipeline/<stage>.sh` | `pipeline.mjs run <stage>` | a bash script run from the project root: *The pipeline* |
| `pipeline/secrets.txt` | the shipped workflows, which `stage-secrets.mjs write` fills from it, and `pipeline.mjs` | `<job>: NAME, NAME` a line: *The pipeline* |
| `pipeline/install.sh`, `pipeline/keep.txt` | `pipeline.mjs`, before the first script a job runs, and `pipeline.mjs keep` | a bash script; a path and a version file per line: *The pipeline* |
| `pipeline/clean.txt` | `pipeline.mjs clean`, the last step of each job on a runner of your own | a path outside the project's folder per line: *The pipeline* |
| `pipeline/framework.sh` | the framework stage, after the framework's own checks | a bash script |
| `pipeline/branch/` | `pipeline.mjs branch`, `plan` and `branch sweep` | `create.sh`, `deploy.sh`, `remove.sh`, and `list.sh` and `permanent.txt` where used: *The pipeline* |
| `pipeline/staging/` | `.github/workflows/tropis-staging.yml`, through `pipeline.mjs staging` | `reset.sh` and `deploy.sh`: `/release` |
| `pipeline/docs/publish.sh` | `.github/workflows/tropis-docs.yml` | a bash script given the built folder: *The product's user documentation* |
| `pipeline/architecture.mjs` | `npm --prefix .tropis run architecture`, and the architecture page check | a Node module: *Your architecture page* |
| the workflow that calls the pipeline, `.github/workflows/pipeline.yml` | GitHub; `pipeline.mjs permissions` and `branch check` | GitHub Actions YAML, from `.tropis/templates/pipeline-caller.yml` |
| `.github/workflow-triggers.yaml` | the workflow triggers check | YAML, an entry per workflow event, from `.tropis/templates/workflow-triggers.yaml` |
| `allowed-licences.yaml` | `dependency-licences.mjs` and the licences check | YAML list of SPDX identifiers and exceptions: *Your dependencies' licences* |
| `docs/playbooks/test-strategy.md` | every plan, which names its test levels from it | Markdown: *Your test strategy* |
| `docs/playbooks/test-coverage.yaml` | `test-coverage.mjs` and the coverage check | YAML: *Your test strategy* |
| `docs/architecture.md` | the architecture page check | Markdown with generated lists: *Your architecture page* |
| `docs/backlog-board/bands.yaml` | the backlog board, `/next`, `/refresh-board` and the sprint | YAML: each backlog item's band |
| `docs/readme/readme.yaml` | `/refresh-readme` and the README freshness line of `/next` | YAML: the README's level |
| `docs/user/` | `user-docs.mjs` and `.github/workflows/tropis-docs.yml`; `theme.css` there by the site | Markdown pages, and a folder for each further language with its optional `language.json`: *The product's user documentation* |

## The pipeline

Checks and deploys run through one pipeline. The stages, in order, are framework
checks, sanity checks, unit and seam tests, integration tests, end-to-end tests,
and deploy. Unit and seam tests run in-process with no outside service.
Integration tests talk to something real outside the code.

You own `pipeline/` at the project root. `pipeline/<stage>.sh` fills a stage, and
`pipeline/prose.txt` lists the files you count as prose, one pattern per line. A
stage with no script is empty and passes. Run one locally with
`node .tropis/scripts/pipeline.mjs run <stage>`. The run summary says what each
stage did, including why a deploy was held or skipped.

`pipeline/prose.txt` takes three kinds of line, and blank and `#` lines are ignored. A
pattern is prose: a line ending in `/` is a directory and everything under it, `*` stays
inside one folder and `**` crosses folders. A line starting with `!` takes a path back
out, and the last matching prose line wins. A line `to-main: <pattern>` names a file
that is not prose yet may go straight to a main branch that is not gated. It exists
because a file a check reads cannot be prose, or a change to it would skip the stage
that checks it; yet `/release` commits the release notes and `/refresh-readme` the
README on the main branch where it is not gated. So the list names such a file apart:
the pipeline runs for it as for code, and the commit hook lets it through. `!` lines
never take a path out of the `to-main:` lines. It is the list the commit hook reads, with
the pipeline's framework paths outside `.claude/`, so the hook and the pipeline read one
list and cannot disagree. `node .tropis/scripts/pipeline.mjs to-main` answers for each
path given on standard input. `.tropis/templates/prose.txt` is a list to start from.

If the integration stage fails on GitHub, whatever `pipeline/integration.sh` wrote to
`integration-evidence/` at the project root is kept as an artifact named
`integration-evidence` for 7 days: a log, a response, a dump of the service it talked
to. A run that writes no such folder uploads nothing, and fails nothing for it.

Whatever `pipeline/end-to-end.sh` wrote to `end-to-end-evidence/` at the project
root is kept as an artifact named `end-to-end-evidence` for 7 days on every run that
was not cancelled, passed or failed, and the run's summary page links it. An absent
or empty folder uploads nothing. Write there what a person will look at: a log, the
errors and a screenshot for a failure, or a screenshot of each screen a pull request
changed beside the main branch's, for a check of how it looks. To say on the summary
page what each file is, have the script append Markdown to the file
`$GITHUB_STEP_SUMMARY` names, which is set only on GitHub, as in
`` [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo '- `login.png`: the sign-in page' >> "$GITHUB_STEP_SUMMARY" ``.
Evidence kept from passing runs counts against the repository's storage for GitHub
Actions, which a private repository pays for beyond its plan's allowance, so write
there only what someone will look at.

**A stage's evidence and coverage are searched for secrets before they are uploaded.**
Anyone who can read the run can download them, and GitHub hides the secrets it knows in a
job's log but not in a file. The rule: apart from pictures, videos and PDFs, upload only
files that a check in the same job has read and found free of passwords, codes, tokens,
cookies and sign-in headers. Clean a recording before that check. A compressed file counts
as read only when everything in it was read. Leave out a file that should be readable and
isn't. Pictures, videos and PDFs can't be read by a check: keep them only if they show no
readable password, key, token or QR code of a key, and no code that still works.

`pipeline.mjs run <stage>` makes that check when the stage's script has ended, passed or
failed, on `end-to-end-evidence/`, `integration-evidence/` and `coverage/<stage>/`, the
one-test run included. So a script may still hand over its whole folder.

- **It searches** every text file and what is packed inside archives and inside
  Playwright's HTML report, for the value of each secret the stage's step is given, as it is and as a
  URL, base64 or JSON would write it; for cookies, sign-in headers and tokens that have a
  value; and for what a test typed into a password or code field, where a recording, a page
  report or a log shows the field. Coverage is searched for secrets' values and tokens
  only. A made-up key allowed under `allowedKeys` is no hit in either.
- **When it finds one, or cannot finish,** nothing the stage left is uploaded, coverage
  included, and the stage fails. The message names the file and the kind of secret, never
  the value. Keep the secret out of the file, or have your script replace it with a word in
  brackets such as `[removed]` before it ends.
- **What Playwright writes shows what a test typed into a password field,** in two places,
  and either stops the stage. Its HTML report names each step, also of a test that passed:
  `Fill "<the value>"`. Set an `<input>` in a way that puts no value in the step's name:

  ```js
  const typeSecret = (field, value) => field.evaluate((input, text) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await typeSecret(page.getByLabel('Password'), process.env.APP_PASSWORD);
  ```

  And when a test fails while the field is still filled, its report of the page
  (`error-context.md`, and a copy in the HTML report) holds the value. Have the stage's script
  replace it, after a failure too, naming your own fields where `Password` and `Code` stand:

  ```bash
  status=0
  npx playwright test || status=$?
  [ ! -d end-to-end-evidence ] || find end-to-end-evidence -name '*.md' -exec perl -0777 -pi -e \
    's/(textbox "[^"\n]*(?:Password|Code)[^"\n]*"[^:\n]*:(?:\n\s+- \/[^\n]*)*(?:\n\s+- text:)?) .+/$1 [removed]/gi' {} +
  exit "$status"
  ```

  A failed check of such a field's value, with `toHaveValue` or `inputValue`, prints it in the
  errors too, which that command does not clean: check something else on the page.

  Or keep only the screenshots and a list of results. A made-up password that says so, such
  as `wrong-password-1` or `invalid`, is no hit, nor is a code of one repeated digit.
- **What it cannot read** — a program, a font, an encrypted or damaged archive — is left out
  and named, and the stage does not fail for it. A font or program written into a text file
  as base64 is not looked into.
- **Pictures, videos and PDFs** it cannot read either. The run names those it kept as not
  searched, and with the setting below it keeps only those known to show no secret.

Recordings are left out and named too: a trace, a network recording (HAR), saved sign-ins,
and an HTML report with a trace inside. A trace holds every value a test typed and every
cookie the browser sent, one started after the sign-in included. The HTML report without a
trace, its screenshots, and the errors and logs are kept once searched. For a report on
every run, set Playwright's `trace` to `'off'` where the pipeline runs it.

Two settings in `.tropis/project.json` change what is searched, as
`"evidence": { "recordings": true, "notPasswords": ["*_EMAIL", "*_USER", "*_HOST"] }`:

- `recordings`, `false` unless you set it: `true` keeps recordings, searched inside like any
  other file. Set it only once your end-to-end script cleans them: takes out of each file
  inside a trace the typed values, the cookies and the sign-in headers, and drops the fonts
  and other files that are not text or pictures, since an archive with one the check cannot
  read is left out.
- `notPasswords`: secrets whose value is no password and may stand in a report, each by its
  name or by how the name ends. Setup and the update start the list with the three above.
  Take an ending out if a password of yours has it. Every other secret is searched for; one
  with a value shorter than six characters cannot be, and the run names it.

**A test's picture is uploaded only when secrets were covered as it was taken.** Nothing can
find a password in a picture afterwards, so a helper in your tests covers it first and lists
the picture, and the check keeps only what is listed. `"onlyListedPictures": true` under
`evidence` in `.tropis/project.json` turns this on. It is meant to be on in every project, and
setup turns it on in a new one. While it is not set, a picture no list names is kept, and the
run warns. Before you turn it on, check the names under `notPasswords`: every secret not
marked there is covered in every picture, a user name or a site's address too.

Tropis ships no helper. Write one, or use one you already have; until there is one, a project
with the setting on keeps no picture. What it must do:

- **Before each picture**, search the page, its embedded frames and its input fields for the
  values of the secrets named in `TROPIS_SECRET_NAMES` and for tokens, and cover what it
  finds. Always cover password, code and key fields.
- **After the picture**, look again. On an error, or when a value appeared meanwhile, keep no
  picture.
- **On a page for signing in, making a token or setting up two-step codes**, take none. Decide
  that by the page's address.
- **When a named value is shorter than six characters**, take no picture in the whole run: it
  cannot be covered safely. With the setting on the check keeps none then either, and the run
  names the variable.

`pipeline.mjs run` gives each stage's script `TROPIS_SECRET_NAMES`: the exact names of the
environment variables that hold its secrets and are not marked under `notPasswords`,
separated by commas, without spaces and without their values. Empty means none, and a name
without a value is ignored.

The helper writes what it took to `safe-pictures-<id>.json` at the top of the evidence
folder, one file for each worker, retry and job, with an id of its own. Tropis joins them:

```json
{
  "version": 1,
  "helper": "my-picture-helper 1.0",
  "pictures": [
    { "path": "end-to-end-evidence/basket.png", "sha256": "0f343b0931126a20f133d67c2b018a3b1f1d3c0b5e2a9c7d4e6f8091a2b3c4d5" }
  ],
  "refused": [
    { "path": "end-to-end-evidence/sign-in.png", "reason": "a page for signing in" }
  ]
}
```

`sha256` is that of the picture file's content, in hexadecimal. The run names each `refused`
picture with its reason, so put no secret in one. Each file must be whole after every picture:
write it under another name and rename it. One that cannot be read, or has another version, is
named in the run, and its pictures count as not listed.

With the setting on:

- **A PNG, JPEG or WebP file** stays when the SHA-256 of its content is listed, whatever its
  name, since a report renames its copies. Any other kind of picture goes. An SVG is text and
  is searched as text.
- **A file with a picture inside that is not listed** goes whole: an archive, or a page or a
  report that holds the picture as base64. Playwright's HTML report keeps its pictures as files
  beside it, so it stays, with those that are listed. From a recording you clean, drop the
  images the page loaded as well as Playwright's own pictures, those written into its page or
  style sheets, and the pictures, videos and PDFs under `attachments/`. A GIF or PNG of a
  single pixel, under 200 bytes, counts as none: many pages have one.
- **A video** goes. To keep that of one test, one that opens no page for signing in and none
  that shows a key or token, name its folder in the evidence:
  `"videos": [{ "test": "shop-shows-the-basket-chromium", "reason": "opens no page with a secret" }]`.
  Its retries count with it. Name only a folder that holds the videos of that one
  test. A video counts when it is right in that folder or in its `attachments/`.
- **A PDF** goes, unless it is in a folder you name for files a test makes from its own made-up
  data: `"pdfs": [{ "folder": "end-to-end-evidence/invoices", "reason": "made from made-up orders" }]`.
- **The run names what was left out**, and your tests pass or fail as they would have.

A coverage report keeps its pictures, which are its tool's icons: write no picture of a test to
`coverage/`.

In Playwright, set `screenshot` to `'off'`: its automatic screenshot of a failure covers
nothing. Let the helper take that picture. The three pictures of a failed `toHaveScreenshot` go
too, unless your helper covers secrets in the comparison and lists them. In a recording you
clean, switch its pictures off too, with `screenshots: false` under `trace`; the recorded page
stays in it as text.

Two things no helper can cover: a secret drawn as an image on any other page, such as a QR code,
and a password the job does not know that a page shows as ordinary text. Take no picture of a
page with either. The check finds a picture packed in a text file as base64, whole or in lines
of 60 characters or more, and not one written as hexadecimal, as a list of numbers or as raw
bytes in an address.

The check cannot know a password or code when nothing shows that it was typed into such a
field, or when the field's name does not say that it takes one; a value your script changed
in a way of its own; one part of a secret that holds several, unless the secret is JSON and
the part's name says it is a password, key, token or the like; or what a process still
running writes after the stage has ended. Keep those out yourself. It takes the values of
secrets from `TROPIS_SECRETS`, a JSON object of names and values, as the workflows Tropis
ships give it: with a `pipeline/secrets.txt`, those of the step that runs the stage, not one
that only `install` or another step received. A workflow of your own must give that step the
variable; without it the run warns that values were not searched for. Where `CI` is not set,
as on your own computer, it moves and removes nothing and only says what a run would do. In a
workflow you own, or on another host, upload the folders only when the step that ran the
stage wrote `evidence=checked` to the file `$GITHUB_OUTPUT` names: give the step an `id`,
such as `stage`, and each upload
`if: ${{ !cancelled() && steps.stage.outputs.evidence == 'checked' }}`.

**What your scripts print is cleaned of secrets on its way to the log.** GitHub hides only the
values you saved as secrets, as they are written. Where `CI` is set, `pipeline.mjs` runs each
of your scripts through a filter that removes what the search above looks for: the secrets'
values in every written form, cookies, sign-in headers, tokens, and what a test typed into a
password or code field, where the lines around it name the field. The word `[removed]` stands
in its place, and a last line says what was removed and from how many lines. You turn nothing
on, and it changes no result: a failed test still fails the stage.

- **Each line is still printed as it comes.** Only a line such as `value: '…'`, or an
  `<input` printed an attribute a line, waits, for a second at most, for the lines that say
  what it is. Test counts, errors and names stay as they are; what follows a cookie on its
  own line may go with it.
- **Annotations and the run's summary are cleaned too.** What a script writes to
  `$GITHUB_STEP_SUMMARY` reaches the summary once the script has ended.
- **`::add-mask::<value>` works as before**, and the filter removes that value from then on, also
  as a URL or base64 writes it.
- **A line that still holds something is left out whole**, and so is one longer than a megabyte;
  a notice says so. If a value that is no password is removed, mark its secret under
  `notPasswords`, as above.
- **The log ends with your script.** A process it leaves running can print nothing more, and one
  that tries is ended by the system: give it a file of its own for its output.

It cannot know what the search above cannot know: the secrets' values come from
`TROPIS_SECRETS`, less those under six characters and those marked under `notPasswords`. A value
printed before anything shows that it is secret stays where it was printed, and so does a private
key whose every line starts with a name, as some container logs print it. An older command that
hands a value to another step, such as `::set-output`, is cleaned like any line: write to the file
`$GITHUB_OUTPUT` names instead. It does not clean what your script keeps in files, what
another step of a workflow prints, or what `pipeline.mjs` reads from a script instead of passing
on: the answers of `pipeline/branch/list.sh`, `pipeline/branch/deployed.sh` and
`pipeline/end-to-end-list.sh`.

**Tests in a workflow of your own get the same protection with one command.** Tests that run
outside the pipeline, such as after a merge or on a pull request from outside, are not a stage,
so nothing above happens by itself. `pipeline.mjs run-own` runs their command with its log
cleaned, and searches the folders the workflow uploads, by the same rules and with the same
settings in `.tropis/project.json`. A whole job, whose workflow needs its entry in
`.github/workflow-triggers.yaml` like any that starts by itself, and whose upload needs your
approval (below). It names actions by their version, because nobody but you would bring a commit
written here up to date:

```yaml
name: after-merge
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      # In steps of their own: what installs packages needs none of the secrets.
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - id: tests
        env:
          APP_EMAIL: ${{ secrets.APP_EMAIL }}
          APP_PASSWORD: ${{ secrets.APP_PASSWORD }}
        run: >-
          node .tropis/scripts/pipeline.mjs run-own
          --secrets APP_EMAIL,APP_PASSWORD
          --upload end-to-end-evidence
          -- npx playwright test
      - if: ${{ !cancelled() && steps.tests.outputs.evidence == 'checked' }}
        uses: actions/upload-artifact@v7
        with:
          name: after-merge-evidence
          path: end-to-end-evidence/
          retention-days: 7
          if-no-files-found: ignore
      # Only a runner of your own keeps its disk after the job.
      - if: ${{ always() && runner.environment == 'self-hosted' }}
        run: node .tropis/scripts/pipeline.mjs clean
```

- **`--secrets`** names the variables of the step that hold a secret, as they are called under
  `env`, separated by commas, and never a value. Write `--secrets none` for a step that has
  none. A name the step does not have stops it before the tests start. One without a value,
  as on a pull request from a fork, is ignored. The command sets `TROPIS_SECRET_NAMES` from
  these names for your picture helper, without those marked under `notPasswords`.
- **`--upload`** names a folder the workflow uploads, from the project's folder, the same as the
  upload step's `path`. Give it once for each. One that was not there fails nothing, since a run
  may leave none, and the log names it: beside a folder that was there, a wrong name is not
  caught. The search may empty or delete a folder, so name only what your tests write. PDFs can be
  allowed only in `end-to-end-evidence/` and `integration-evidence/`; `coverage/` and what is in
  it is searched as a coverage report.
- **After `--` comes your command**, which runs in the project's folder. If it needs a shell, as
  with `&&` or a variable, put it in a script or in `bash -c '…'`.
- **The step fails when the command fails**, with the command's own status, and when the
  search finds a secret or cannot finish. It writes `evidence=checked` to `$GITHUB_OUTPUT` only when
  the search finished and found none, after a failed test too, so let each upload wait for that,
  as above. It does not write it when none of the folders was there. Give each such command
  a step of its own.

It needs Node.js and git, and no installed package. What stays yours:

- **Name every secret of the workflow.** The command cannot see one you left out, so it is
  neither searched for nor removed from the log. It covers its own step only, not what another
  step prints or uploads.
- **Delete what the job leaves** on a runner of your own. The last step above empties the
  project's folder; name a file your tests write elsewhere in `pipeline/clean.txt`.

A workflow that does not use the command names its secrets to the picture helper itself: it sets
`TROPIS_SECRET_NAMES` for the step that runs the tests, to the names separated by commas,
without spaces. Nothing then cleans its log or searches what it uploads. On another host than
GitHub, set `CI`, and `GITHUB_OUTPUT` to a file of the job, and upload only when that file says
`evidence=checked`.

**An upload in a workflow of your own is approved once.** A file a workflow uploads can be read by
everyone who can read the upload. So the framework checks fail on each step of a workflow you
wrote that uploads files and that `.tropis/project.json` does not approve. The message names the
workflow, the step and what it uploads, and prints the entry to add to the list
`allowedUploads`. Look at what those files can hold, then write why it is right:

```json
{ "allowedUploads": [{
  "file": ".github/workflows/after-merge.yml",
  "step": "tests / actions/upload-artifact",
  "uploads": "actions/upload-artifact with path: end-to-end-evidence/",
  "reason": "searched by run-own first"
}] }
```

- **An entry approves that step for what it uploads.** A new version of the action asks nothing.
  Another path or another command line does, since you approved the first one, and so does any other
  input or variable of the step, except a setting such as an input called `name` or how long to keep
  the files, and a value whose name says it is a secret. An `actions/github-script` that uploads asks
  at any change to its script. A step is known by its `name`, else by its `id`, so give each upload a
  name.
- **A step that passes values to an action or a workflow kept in your repository** is asked about too,
  when that one uploads files: the values may say which.
- **The update that brought the check recorded what you had**, with a reason that says nobody has
  looked at it yet. Look at each, and write your own reason or take the step out. An entry whose
  step is gone fails nothing; remove it.
- **`node .tropis/scripts/workflow-uploads.mjs list`** prints each such step, approved or not.
- **What it counts as an upload:** an action whose name says `upload`, and well-known ones that
  publish files, such as those for GitHub releases, GitHub Pages and Codecov; an
  `actions/github-script` whose script says `upload`; in a command, `gh
  release create` and `upload`, `gh gist create`, `curl` and `wget` sending a file, copies with
  `aws s3`, `gsutil`, `gcloud storage`, `az storage`, `azcopy` and `rclone`, and `scp`, `sftp` and
  `rsync`. It also reads the steps of an action kept in your repository that a workflow uses. A
  download with one of those commands is asked about too, and so is a line that only names one, such
  as its installation.
- **What it does not see:** any other command that sends files; an upload inside a script that a step
  starts, inside an action of yours written in JavaScript, or inside somebody else's action or
  workflow under another name; a container image or a package; a cache. Tropis's own workflows are
  not listed, because their uploads are searched first. A copy of the pipeline that you own is listed.
- **It sees what the step itself says, not what stands elsewhere.** `$FILES` in a command, or
  `${{ matrix.folder }}` in an action's `path`, is approved as it is written. Where its value is set
  by a matrix, the workflow's or the job's `env`, an input's default or another line of the script,
  it can change with nobody asked. So can what `sftp` is told on the lines after it, and the folder,
  by a `cd` before the command or the job's `defaults`. Write the path in the upload step.
- **It holds the merge, not the run.** A workflow that a pull request itself starts, or that
  someone starts by hand on a branch, runs with its new step before anyone has approved it.

A failure can be read without the job's log, which some readers may not open: an
agent session in the cloud, for one, may read a run's checks and annotations but not
its logs. On GitHub, whatever `pipeline.mjs` says when it fails — which stage script
exited and with what status, which stages held the deploy — also becomes an error
annotation on the run. Your stage script's own output stays in the log, so have it
report its findings as annotations too: one line per finding,
`::error title=<what failed>::<the finding>`, on standard output or standard error,
with each newline in the finding written as `%0A`, each `%` as `%25` and each carriage
return as `%0D`. A test runner does this through its reporter for GitHub Actions:
name Jest's `github-actions` reporter in its `reporters`, beside the default one.

On GitHub, a push to a pull request skips the four filled stages when only prose and
framework files changed since that pull request's last green run, and so does the push
to the main branch when its tree is what the merged pull request's green run tested;
that push still deploys. Framework checks run in the job that plans, before the
stages, every time except on that push to the main branch when its files are exactly
the ones the green run checked; deploy to staging runs every stage. When the plan starts no stage job and deploys nothing, as for a pull request of prose and framework files, the plan job also decides the gate and the run is one job: the gate job is skipped, which the required check `pipeline / gate` counts as passing, and it runs as before whenever the plan job did not pass its gate. This reads the
repository's runs and pull requests, so the workflow that calls the pipeline grants
`actions: read`, `contents: read` and `pull-requests: write`, as
`.tropis/templates/pipeline-caller.yml` does (the write is for the label described
below; read is enough for a project without `pipeline/branch/`);
`node .tropis/scripts/pipeline.mjs permissions` says what yours withholds. Where the check cannot ask, nothing is skipped
and the plan job's summary warns, naming the permission.

A backlog item raised from an issue records its number in `issues: [<n>]` in
`feature-catalog.yaml`, and the pull request that ships it closes the issue: its
description says `Closes #<n>` for each, as `node .tropis/scripts/closing-issues.mjs
lines <id>` prints them. On every pull request run the plan job checks this after the
framework checks, and refuses a pull request that moves such an item to `shipped`
without those lines, naming the issue. Editing a description starts no run, so after
fixing it re-run the failed run with `gh run rerun <run id> --failed`. An item without
`issues` is not checked.

**A pull request says which backlog item it is for.** On every pull request run the plan
job refuses one that changes more than prose and names no item, whoever opened it. It reads
the `## Delivers` of a plan the pull request adds or changes, then the description, for a
line `Implements: <id>`. The backlog at the pull request's head must hold the item with
acceptance criteria, and the pull request may add the item itself. A pull request that has
no item says why on a line of its description, `No backlog item: <why>`, and the run's
summary repeats it. Taking a framework release needs no line, and `/release` writes its own. A
pull request opened by a bot such as Dependabot, or by GitHub's *Revert* button, comes
without one: add the line, or an item, when you take it, then re-run the failed run as
above. `node .tropis/scripts/backlog-item-named.mjs check --body-file <file>` gives the
same answer for your branch's commits and a description you have written to a file.

**A key or token in a new commit holds the merge.** On GitHub the framework stage searches
the commits a pull request adds, and those a push brings to the main branch, for keys whose
issuer gives them a recognisable form: access keys and tokens of AWS, GitHub, GitLab,
Atlassian, Slack, Google, Stripe, npm and others, and private keys. It reads every commit's added
lines and its message, so a key that a later commit took out again still counts. It names
the file, the line, the commit and the kind of key, never the value. It is part of the
framework checks, so the check your main branch already requires holds the merge, and there
is nothing to turn on.

When it stops a real key, replace the key first, where it was issued. It was pushed, so
treat it as known to others: taking it out of the file does not take it out of the history.
Then either take the commit out of the branch, or allow the finding with "replaced" as the
reason. When it stops a made-up key, as in a test, allow that finding. The message ends with
the entry to add to `.tropis/project.json`, in the pull request itself, and you write the reason:
`{ "allowedKeys": [{ "file": "tests/sign-in.test.js", "kind": "GitHub token", "sha256":
"<64 characters>", "reason": "made up for the test" }] }`. An entry allows one value in one
file, wherever it moves in it. Nothing switches off a kind of key or a folder. A test that
builds its made-up key from parts when it runs needs no entry, and a host that scans what is
pushed lets it through too. A Google API key made for a web page, as Firebase gives out, is
public by design and has the same form as a secret one: limit what it may be used for, then
allow it.

What it does not do:

- **It does not search old commits.** A key already in your history does not hold a merge,
  and still has to be replaced: whoever can read the repository can read it.
- **It does not find an ordinary password**, or a key with no recognisable form, such as a
  random text in a variable named `secret`. The check for saved secrets, below, finds
  those your project saved on GitHub.
- **It runs on GitHub Actions only.** Before a push, or on another host's CI, run
  `node .tropis/scripts/known-keys.mjs check --base origin/<the main branch>`, which exits 1
  on a finding.
- **It needs the whole history.** Tropis's own workflows fetch it. A workflow of yours that
  runs `pipeline.mjs run framework` checks out with `fetch-depth: 0`; if it does not, the
  stage fetches the rest itself, and fails when it cannot.

**A commit that adds a secret is refused while it is still on your computer.** In a session
with Tropis's hooks, one reads what a `git commit` would add before the commit is made. It
refuses the commit when that, or its message, holds a value from one of the project's
`.env` files that git ignores, or a key of a kind listed above. Taking it out of the file
is enough then, because nothing has left the computer. When the commit gives a text to
something whose name ends in password, secret or token, as in `dbPassword = "…"` or
`AWS_SECRET_ACCESS_KEY=…`, Claude Code asks you whether to go on. Each message names the
file and the line, never the value.

- **It works only in a session with Tropis's hooks.** A commit you make yourself in a
  terminal, or one that a script, a git alias or `bash -c` makes, is not read. A recognisable key in
  it is stopped only at the pull request, as above, and an ordinary password is not stopped
  there by this search.
- **It reads the `.env` files on this computer**: those of the folder the commit is made in
  and of the main checkout, whose file a worktree does not have. Without them it still finds
  recognisable keys. An `.env` file that git does not ignore is a file like any other: its
  values are not looked for, and `git add -A` puts it in the commit. Keep `.env*` in
  `.gitignore`.
- **It leaves out what is hardly a secret** in an `.env` file: values under 8 characters, a
  plain word such as `postgres`, paths, addresses with neither a password nor a long mix of
  letters and digits, a token or key without a digit and, under any other name, what is not
  a long mix of letters and digits. It leaves out a value your last commit already holds,
  too: this commit does not add it.
- **It lets through what stands for a value or says it is made up**, here and in an `.env`
  file: a reference such as `${X}` or `process.env.X`, and a text that holds the word
  `test`, `example` or `your`. A name such as `apiKey` is not one of the three it asks about.
- **It reads the files as they are before the command runs.** A file that the same command
  writes and then commits is not seen, and one the same command takes off the stage still
  counts. An ignored file that a loop, `xargs` or `sh -c` adds by force is not seen either,
  and neither is a new file added by a script, by another language or by a command held in
  a variable.
  Where the command does not make plain which folder it commits in, or the folder is
  no repository yet, the agent is told to read the diff itself.
- **When nobody can answer the question**, as in a run without a person, the commit is not
  made, and the agent is told why.

To allow one finding that is no secret, run `node .tropis/scripts/commit-secrets.mjs entries`.
It prints an entry for each finding in the checkout's changes. Put the one you mean in
`allowedKeys` with your reason: the hook and the pull request's search for
keys read the same list. The check for saved secrets, below, does not.
Do it only for a value that may be public, because the entry holds its SHA-256, from which a
short password can be guessed.

**A saved secret in a pull request is found by a check of its own.** On GitHub, in a private
repository, `.github/workflows/tropis-saved-secrets.yml` compares every line and message that
a pull request's commits add with the values of the repository's and organisation's secrets,
as they are and as a URL, base64 or JSON would write them. It starts when a pull request
opens, a draft included, and at each push to it. A value that a later commit took out again
still counts. Its result is the status `saved secrets` on the pull request, and its run names
the file and the secret, never the value or the line.

When it finds one, replace that secret first, where it was issued, and save the new value on
GitHub: it was pushed, so treat it as known to others. Then run the check again. It compares
with the new value, so the old one no longer holds the merge. A secret that is no password,
such as an address, goes under `notPasswords` in `.tropis/project.json` (above), on the main
branch.

**Let it hold the merge.** Until you require it, the status only shows. Make `saved secrets`
required only after it has reported on one pull request opened since the workflow reached your
main branch: required earlier, it holds every open pull request that has had no push since. On
GitHub, open the ruleset of the main branch, and under *Require status checks to pass* add
`saved secrets` beside `pipeline / gate`. Don't require it where the main branch has a merge
queue: the status is set on the pull request's commit and never on the queue's.

What to know about it:

- **It costs about one billed minute for each push to a pull request.** Every other job can
  run on a machine of your own; this one always runs on a new machine of GitHub's, because it
  is given every secret. If you don't want it, take `saved secrets` out of the ruleset if you
  required it, then run `node .tropis/scripts/saved-secrets.mjs remove`, which deletes the
  workflow and its entry in `.github/workflow-triggers.yaml`, and commit. An update doesn't
  bring the workflow back.
- **A public repository does without it.** GitHub blocks the event that starts it there, so each
  run would fail before it has a job and the status would never appear. If you required the
  status, every merge would wait for it. Where an owner allows the event, the check still
  compares nothing: the answer would tell anyone which guess at a secret was right. So setup and
  updates take the workflow and its entry out of a project whose `.tropis/project.json` says
  `"public": true`, and keep a workflow you edited, saying so. If the repository becomes private
  later, take that key out, copy `templates/github/tropis-saved-secrets.yml` from the Tropis
  release you hold into `.github/workflows/`, and run
  `node .tropis/scripts/saved-secrets.mjs record`, which adds the entry.
- **A password that is not one of the project's saved secrets is not found**, such as one
  somebody uses to sign in or one that only stands in a file on their computer.
- **It names what it leaves out**: a secret listed under `notPasswords`, one with a value
  shorter than six characters, and one that `pipeline/secrets.txt` names but GitHub doesn't
  give it, because only a GitHub environment holds it or nobody has set it.
- **It compares nothing for a pull request from a fork**, and says so: the answer would tell an
  outsider which guess at a secret was right. The status passes. It also says so when GitHub
  gives it no secrets, as for some of Dependabot's pull requests.
- **A pull request cannot change it.** It runs from the main branch, checks out nothing else,
  installs nothing, and reads the pull request's commits as text. So a change to the workflow,
  to its script or to `notPasswords` counts only once it is on the main branch. Add no step to
  it: a step there could reach every secret.
- **It sees a pull request's own commits.** Those of another branch it is stacked on are
  compared in that branch's pull request, if it has one. After you point a pull request at
  another branch, push to it: the change alone starts no check, and a re-run still compares with
  the old branch.

A plan that has a handover report and no review record does not stop the code stages.
The framework checks leave that finding to the gate: the stages run, and the gate holds
the run, naming the plan, until the review record is committed.

Each stage starts from a shallow checkout of the commit, with no submodules and no ref
for the base branch. The framework stage has `.tropis/` installed. A stage script that
reads git history, such as a file as it stands on the main branch, fetches that history
first; one that needs submodules fetches them first.

Put the commands that install the product's dependencies in `pipeline/install.sh`, not
in each stage's script. It runs once in a job, before the first of your scripts that job
runs — a stage, `pipeline/branch/` or `pipeline/staging/` — and locally before the stage
you run. On GitHub it runs in a step of its own, before any of your scripts' secrets is
there, so a package's own install script sees only what the list of secrets below names
for `install`. On GitHub a job keeps what it installed: the `node_modules` beside each
committed `package-lock.json` or `npm-shrinkwrap.json` outside `.tropis/`. A later job
restores it when those lock files, `pipeline/install.sh`, the runner and the Node
version are all unchanged, and then `pipeline/install.sh` does not run; a changed lock
file installs from scratch. To keep another installed tool the same way, such as the
browsers a test runner downloads, add a line to `pipeline/keep.txt`: its path, a space,
and the file its version is read from, as in `~/.cache/ms-playwright package-lock.json`.
A change to that file installs it again. `node .tropis/scripts/pipeline.mjs keep` prints
what a job keeps and its key. Without `pipeline/install.sh` nothing is kept, and each
stage installs what it needs itself, as before, beside that stage's secrets: the run warns
and names the script, so move the install when you can.

**Each script gets only the secrets you list for it.** `pipeline/secrets.txt` names them, a
line for each job, and a job with no line gets none:

```
install:
unit:
end-to-end: TEST_ACCOUNT_KEY
branch-deploy: DEVELOPMENT_KEY
deploy: PRODUCTION_KEY, github_token
production-only: PRODUCTION_KEY
```

| Name | What receives its secrets |
|---|---|
| `install` | `pipeline/install.sh`, wherever it runs: list the key of a private registry here |
| `sanity`, `unit`, `integration`, `deploy` | `pipeline/<name>.sh`, the first three before staging too |
| `end-to-end` | `pipeline/end-to-end.sh` on a pull request, on a push where the project has no environments, and before staging |
| `end-to-end-main` | `pipeline/end-to-end.sh` in the main branch's own environment |
| `one-test` | `pipeline/end-to-end.sh` and `pipeline/end-to-end-list.sh` in the one-test run |
| `branch-create`, `branch-deploy`, `branch-list`, `branch-remove` | that script of `pipeline/branch/`; `deployed.sh` receives those of `branch-deploy` |
| `staging` | the scripts of `pipeline/staging/` |
| `docs` | `pipeline/docs/publish.sh` |

`github_token` is GitHub's own token for the run. A script that calls `gh` needs it on its
line, and then has it as `GH_TOKEN` too, where `gh` reads it. After a change to the list run
`node .tropis/scripts/stage-secrets.mjs write`, which writes the names into the workflows,
your own `project-` copies included, and commit both. The framework checks fail while they
differ, and when a job of any workflow runs one of your scripts and takes every secret at
once. In a workflow that is all your own, a step that runs a stage carries the marked
block around `TROPIS_SECRETS`, which `write` fills; in any other step, one that runs
`pipeline.mjs run-own` included, name each secret it needs. Taking a release keeps your
list. A run warns when a listed secret does not exist.

A line `production-only: NAME, NAME` marks secrets no pull request's build may be given:
the checks fail when one is listed for `install`, a stage, `one-test`, or creating,
deploying or removing a pull request's environment. A secret you have not marked that both
a pull request's build and `deploy`, `staging` or `docs` receive is named on the run, and
nothing fails.

Without `pipeline/secrets.txt` every script receives every secret, as in releases before
the list, and each run warns. `node .tropis/scripts/stage-secrets.mjs propose --secrets
<NAME,NAME>` drafts the list from what your scripts use and says what to ask; give it the
names of your repository's secrets.

The list has limits:

- The checkout keeps the run's token where git finds it, so a script not listed for
  `github_token` can still use git as the workflow may.
- It stops a script receiving a secret by mistake, not one written to look for it: a script
  can read what the step that starts it holds, which in the sweep and the one-test run is more
  than its own line, and in the steps that create environments includes the run's token.
- The job that deploys names the secrets of `deploy` in a step a pull request skips, in the
  same job as the step that deploys the pull request's environment.
- A secret that a workflow all your own names by itself is not compared with the list, so
  keep one marked `production-only` out of a workflow a pull request starts.
- It applies in GitHub's workflows. On another host, give each job its own secrets in that
  host's settings.

**Keep the deploy's secrets where only the main branch reaches them.** A workflow on any
branch can read a secret of the repository. On GitHub, one kept in a GitHub environment that is
limited to the main branch is out of its reach. The job that deploys the main branch and the one
that deploys to staging can each run in an environment you name; without a name nothing changes.
A pull request's build never runs in either, whatever you name. These environments are a
setting of the repository on GitHub, not the ones `pipeline/branch/` creates. On a runner of
your own, jobs of every branch share the machine, so take the same care there as with any other
secret.

Private repositories have them on GitHub Pro, Team and Enterprise, and not on the free plan. Move
a secret that only `deploy` or `staging` receives in `pipeline/secrets.txt`; being marked
`production-only` too makes no difference. One that both receive goes into the environment of
each. One that another script or another workflow needs would be missing there: leave it, or give
the deploy a key of its own under another name. Take the steps in this order, so that no deploy
goes without its secret:

1. **Create the environment and limit it.** Under Settings → Environments, choose *New
   environment* and give it a name, such as `main-deploy`. Under *Deployment branches and tags*
   choose *Selected branches and tags* and add your main branch, such as `main`, as a branch.
   Don't choose *Protected branches only*: it does not count rulesets, and where the repository
   has only those it lets every branch in. Do this before you name the environment anywhere,
   because a run that names one GitHub doesn't know creates it, open to every branch.
2. **Add the secret to the environment**, under the same name as in the repository. GitHub never
   shows a saved value, so take it from where you keep it, or have a new one issued. Leave the
   repository's copy in place.
3. **Name the environment** in the workflow you own, and merge that. In
   `.github/workflows/pipeline.yml`, in the job that uses `tropis-pipeline.yml`:

   ```yaml
       with:
         deploy-environment: main-deploy
   ```

   In `.github/workflows/staging.yml`, beside `commit` and `version`, where staging has one:

   ```yaml
         staging-environment: staging-deploy
   ```

4. **Wait for a run on the main branch that deploys and works.** For staging, that is the next
   deploy to staging. A run that passes is not enough by itself, because the deploy still finds
   the repository's copy when the environment has none. So check two things: the repository's
   *Deployments* page shows that run under the environment you limited, and
   `gh secret list --env main-deploy` names the secret.
5. **Only then delete the repository's copy**, with `gh secret delete <NAME>`, and keep the value
   until the next deploy has worked too. If that deploy misses the secret, add it to the
   repository again and look at steps 2 and 3. A copy held by your organisation is out of reach
   only once the organisation no longer gives it to this repository.

What changes once a job runs in an environment:

- **A run from another branch is refused.** Start the deploy to staging on the main branch, as
  the command `/release` prints does.
- **A run from before step 3 no longer finds the secret** when you start it again: start the
  newest one instead.
- **A cloud that trusts the run itself must trust the environment.** If your deploy signs in with
  `id-token: write` and no saved key, the subject GitHub sends ends in
  `environment:<environment>` instead of `ref:refs/heads/<branch>`, and starts as before. Allow
  that one before step 3.
- **A required reviewer or a wait timer holds the deploy**, and the run waits with it.
- **The check for saved secrets no longer compares it**, because that check is given the
  secrets of the repository and its organisation only.
- **A copy of the pipeline that you own** needs the input and the `environment` line of the
  `deploy` job, copied from the shipped workflow, before step 3.

To give each open pull request an environment of its own, fill
`pipeline/branch/` with `create.sh`, `deploy.sh` and `remove.sh`. Each receives
`TROPIS_ENVIRONMENT`, the environment's name, and `TROPIS_BRANCH`, the branch.
`create.sh` and `remove.sh` must succeed when run again, because the environment
may already exist or may already be gone. The name is the branch in lower case,
with anything that is not a letter or digit turned into hyphens, a `b-` prefix
when it would not start with a letter, and a short hash of the original name
when it would be longer than 24 characters. Work the name out with
`node .tropis/scripts/pipeline.mjs environment <branch>`, and deploy the branch
you are on by creating its environment, then deploying to it:
`node .tropis/scripts/pipeline.mjs branch create "$(git branch --show-current)"`,
then the same with `branch deploy`. Create is safe to run again.
Removing the environment when the pull request closes needs `closed` listed in
the `pull_request` types of `.github/workflows/pipeline.yml`. A removal is tried three
times, 30 seconds apart, by the job a closing pull request starts and by the sweep
alike; one that still fails is named on the run's summary, to be removed by hand.

GitHub starts no run for a pull request closed while in merge conflict, so its
environment would stay, as would one whose removal failed. To have such environments
removed, copy `.tropis/templates/branch-list.sh` to `pipeline/branch/list.sh` and fill
it: the template states its contract, and fails until filled. It prints the name of
each environment that exists, one per line on stdout and nothing else there, sends
everything else to stderr, and never prints a permanent name; it runs after
`pipeline/install.sh` and receives the secrets listed for `branch-list`. The
pipeline then sweeps on every push to the main branch, and daily and by hand when
`.github/workflows/pipeline.yml` lists `schedule` and `workflow_dispatch`, as the
caller template does. Without `list.sh`, a push starts no sweep job, and while the slot
is filled every run's summary says that no environment was swept. The sweep
removes, through `remove.sh`, each listed environment that a closed pull request of
the repository names and no open one does. It never
removes a permanent one, one no pull request names, or one whose pull request closed
less than an hour ago, which that pull request's own run removes.
`node .tropis/scripts/pipeline.mjs branch sweep --dry-run` shows what it would remove;
it needs `GITHUB_REPOSITORY` and a signed-in `gh`. A failed sweep on a push does not
turn the main branch red, and shows on the run.
`node .tropis/scripts/pipeline.mjs branch check` says what a filled slot still lacks
for the sweep: `list.sh`, and the `schedule` and `workflow_dispatch` triggers in each
workflow that calls the pipeline. Setup and update run it.

Creating a pull request's environment first labels the pull request
`tropis-environment`, and only a closing pull request with that label starts the
job that removes an environment, so a pull request that never had one costs nothing
when it closes. Labelling needs `pull-requests: write` in the workflow that calls
the pipeline, as `.tropis/templates/pipeline-caller.yml` grants; without it, the
environment is not created and the job says why. An environment whose pull request
lost the label, because someone removed it or it was created before the label
existed, is left to the sweep, so a project with `pipeline/branch/` wants
`list.sh`.

A pull request whose files are all prose or framework, counting every commit on it
and not only its net diff, gets no environment: no job creates one, and closing it
starts no job. The first push that gives it other changes creates the environment,
once GitHub says the pull request is still open; that reads the pull request with the
`pull-requests: read` the calling workflow grants. Where the pipeline cannot tell,
because a commit it needs cannot be fetched, it creates and removes as before, which
is why `create.sh` and `remove.sh` must succeed when run again.

A push to an open pull request cancels that pull request's run still in progress for
an earlier push, through the `concurrency` block in `.github/workflows/pipeline.yml`.
Opening, reopening and closing a pull request, a push to the main branch and the
scheduled and by-hand sweeps are never cancelled. The pull request's required check
comes from the newest run; a cancelled run's gate fails on a commit that is no longer
the pull request's head, and holds nothing. When the cancel cut short the creation
of the environment, the next push creates it. A stage cancelled mid-run gets no
teardown: if one of yours writes to a shared service, keep its record of what it
wrote off the runner, as the tests rule says, or delete the block to turn the cancel
off.

A pull request that is a draft starts no job: the pipeline runs once it is marked
ready, so the pushes made while the work is unfinished cost nothing. To have one run
while still working, mark it ready and convert it back to a draft once the run has
started; converting starts nothing, and the run goes on. Let the push's own run show
before marking a draft ready: a mark a few seconds after a push can start no run on
the pushed commit, and `main-status.mjs --pull-request` then says so after three
minutes. A push run that starts after the mark creates the environment when no earlier
run of the pull request did. The run that marking it ready starts creates the pull
request's environment unless a green run of that pull request already had code, and
skips sanity, unit, integration, the end-to-end stage and the deploy when the code is
the code such a run passed on. To prove a test on a draft's environment, run the
one-test workflow below: it creates the environment where there is none, and closing the
pull request removes it. While it is a draft it holds no merge token: it takes the token
when it is marked ready, as `.claude/framework/workflow.md` says.

A stage that uses something every run shares, such as one test account or one site,
fails at random when two pull requests run at once. Give it the stage lock: in its
script, run the commands that use the shared thing as
`node .tropis/scripts/stage-lock.mjs run <name> -- <command>`, with one name per shared
thing, such as `test-account`. Runs then take turns. A stage that uses only its own
environment, or nothing shared, needs no lock. A `concurrency` group does not do it:
GitHub keeps one running and one pending job per group, and a third run's job cancels
the pending one instead of queueing behind it.

The lock is the branch `tropis/stage-lock/<name>` on `origin`, so the workflow that calls
the pipeline must grant `contents: write`, and `actions: write` for the re-runs below:
add them to the permissions in `.github/workflows/pipeline.yml`. While the command runs,
the lock records a heartbeat every minute. A job that is cancelled stops without a word
to its scripts, so a run that finds the heartbeat five minutes old breaks the lock and
takes it. A run that cannot have the lock within two minutes (`--wait <minutes>` changes
it) does not hold a billed runner waiting: it fails, listed on the lock, and whoever
releases the lock re-runs that run's failed jobs. A re-run GitHub refuses stays listed
for the next release. `node .tropis/scripts/stage-lock.mjs status <name>` says who holds
the lock and which runs wait for a re-run.

When the branch slot is filled and `pipeline/end-to-end.sh` exists, a pull request's
end-to-end stage tests that pull request's own code in its environment. It starts once
sanity, unit and integration have passed or were empty and the environment exists,
deploys the head commit with `deploy.sh`, and runs `end-to-end.sh` with
`TROPIS_ENVIRONMENT` and `TROPIS_BRANCH` set, while no other run can deploy to that
environment. The run then does not deploy the same commit again. Run it locally against
an environment with `node .tropis/scripts/pipeline.mjs run end-to-end --branch
<branch>`. On a push to the main branch, and where either is missing, the end-to-end
stage runs beside the others as before, unless the project keeps the list below.

A pull request can run only the end-to-end tests its change can reach. Copy
`.tropis/templates/end-to-end-reach.txt` to `pipeline/end-to-end-reach.txt`, and list your
end-to-end tests in `pipeline/end-to-end-tests.txt` (below), which says which files are
tests. An entry is one line, and for each changed file the first entry that matches it
decides:

```text
src/shared/ e2e/helpers/ -> all
src/billing/ -> e2e/billing.spec.ts e2e/invoice-*.spec.ts
tools/ -> none
```

On the left are patterns as in `pipeline/prose.txt`, separated by spaces, with `*` for a
space in a name. On the right are tests, by path or pattern, or `none` or `all`. A changed
test always runs. A changed file no entry matches runs every test, and so does a helper
your tests share when an entry says so: a list that keeps helpers beside the tests needs
one. Prose and framework files are left out. The run's summary names the tests chosen and
the files no entry matches.

The stage receives the chosen tests in `TROPIS_TEST_FILES`, one path a line. The variable
is unset when every test is to run, and a stage that ignores it runs its whole suite. Have
the stage also append each test that fails, one a line, to the file `TROPIS_FAILED_TESTS`
names: a failed pipeline run then lists them in its annotation and its summary, and `/next` and the
wait after a merge name them when the main branch is red. With Playwright and `jq`:

```bash
files=()
if [ -n "${TROPIS_TEST_FILES:-}" ]; then mapfile -t files <<< "$TROPIS_TEST_FILES"; fi
status=0
PLAYWRIGHT_JSON_OUTPUT_NAME=results.json npx playwright test "${files[@]}" --reporter=github,json || status=$?
if [ "$status" -ne 0 ]; then
  jq -r '.. | objects | select(.ok == false) | "\(.file): \(.title)"' results.json >> "$TROPIS_FAILED_TESTS"
fi
exit "$status"
```

A change that reaches no test starts no end-to-end job and deploys nothing to the pull
request's environment, which keeps the commit it had, or none. To look at such a change
there, start the one-test run below, or run
`node .tropis/scripts/pipeline.mjs branch deploy <branch>`.

After a merge the main branch runs the tests the pull request did not, and a failure turns
it red and holds the deploy. Every push after a failed run, prose included, then runs
every test, until a run passes, so a red main branch turns green only when they all pass.
When the push that turns it green is prose, nothing deploys: code a red run held back is
deployed by the next merge of code, or by re-running that red run's failed jobs. Each
merge is judged by its own change and by the list as it stood then, from the commits and
GitHub's record of runs. When that cannot tell what is owed, for example after a push of
code that came from no pull request, every test runs. The first push after you add the
list runs them all too. A pull request of code into another branch than the main one runs
every test, because it can reach the main branch later with no new run. The run's summary
names the tests, or says why it is every one.

Where the branch slot is filled the main branch's run has an environment of its own,
`end-to-end-main`: `create.sh`, `deploy.sh` and `end-to-end.sh` receive that name as
`TROPIS_ENVIRONMENT` and `TROPIS_BRANCH`, and it stays between runs, so it is one more
environment to pay for. No branch is called that, so a `create.sh` that looks up its
branch must allow for it, and nothing removes the environment when you stop using the
list. The runs after merges take turns, one for each merge, and when the runs before it
left nothing owed a run deploys nothing there and passes. Without the slot, the tests run
on the runner, in turn as well.

`node .tropis/scripts/pipeline.mjs reach` checks the list and names the tests no entry
does; with `--base origin/<the main branch>` it also says which tests your committed change
reaches. A framework check fails on an entry that names a test that does not exist, or whose
pattern matches no file, so a renamed screen cannot drop its tests unnoticed.

To run one end-to-end test file on a pull request's environment without a pipeline run,
copy `.tropis/templates/one-test-caller.yml` to `.github/workflows/one-test.yml` and add
`pipeline/branch/deployed.sh`, which prints the full commit the environment runs, or
nothing when it has no environment; it receives what the other branch scripts receive.
GitHub offers a workflow started by hand only once its file is on the default branch, so
merge the caller first. Then run
`gh workflow run one-test.yml --ref <branch> -f file=<path>`, adding
`-f titles=<pattern>` to run only the tests whose titles match, or start it from the
Actions tab. The branch needs an open pull request that is not prose alone, since an
environment made without one would never be removed. A file that is missing or outside
the project is refused before anything is created or deployed. The run creates the
environment when there is none, first labelling the pull request `tropis-environment` so
that closing it removes the environment; that needs `pull-requests: write` in
`one-test.yml`, as the template grants. It deploys to an environment that runs another
commit, unless every file that differs is prose, framework or a test that
`pipeline/end-to-end-tests.txt` lists (below): then the environment stays as it is, and
the run's summary names the commit it runs. So trying a test again costs no deploy once
the project has that list, and a stage script must not insist that the environment runs
the checked-out commit. A commit the checkout does not hold cannot be compared, so the run
deploys: one a force push replaced, or the merge commit GitHub makes for a pull request's
own run, where `deploy.sh` records that one. It then runs
`end-to-end.sh` with `TROPIS_TEST_FILE`, the file's path from the project root, and, when
given, `TROPIS_TEST_TITLES`, the pattern. Pass them to your test tool, as in
`npx playwright test "$TROPIS_TEST_FILE" --grep "$TROPIS_TEST_TITLES"`; a stage that reads
neither runs its whole suite.

To have a mistyped title refused before anything is created or deployed, add
`pipeline/end-to-end-list.sh`, which asks your test tool what the selection holds. It gets
what the stage gets, `TROPIS_TEST_FILE`, `TROPIS_TEST_TITLES` when a pattern was given and
the secrets listed for `one-test`, but not `TROPIS_ENVIRONMENT` or `TROPIS_BRANCH`, since there may be no
environment yet: it must need none. It prints the selected tests, one per line, and nothing
else. For Playwright:

```bash
set -euo pipefail
npx playwright test "$TROPIS_TEST_FILE" --grep "${TROPIS_TEST_TITLES:-}" --no-deps --list --reporter=list | grep '›'
```

Without `--reporter=list` the tests are printed by the reporter your configuration names,
which may print none. The `grep` keeps the lines that name a test, because Playwright
prints a heading and a total even when it selects none. When the script prints nothing or
fails, the run stops, naming the file and the pattern and showing what the script said;
otherwise the run's summary lists the tests. Without the script a run with a pattern says
that its titles were not checked before the deploy.

The one-test run runs no other stage and no gate. It joins no concurrency group, so it
never cancels a pull request's pending deploy; a stage that takes the stage lock takes it
here too, and the caller then grants what the lock needs, as `pipeline.yml` does. It saves
no cache, and keeps `end-to-end-evidence/` as a pipeline run does, which counts against
the same storage. Locally, `node .tropis/scripts/pipeline.mjs run end-to-end --file
<path>` runs the same selection.

`node .tropis/scripts/pipeline.mjs run unit --file <path>` gives `pipeline/unit.sh` the
same `TROPIS_TEST_FILE`; pass it to your test tool so one file runs, as a stage that
ignores it runs its whole suite. `node .tropis/scripts/replay-tests.mjs <plan>` uses it
to run the main-branch version of each test a plan marks `**changes**` on the branch's
committed code, each in a throwaway worktree with its packages installed by
`pipeline/install.sh`, and reports whether each old test still passes; a plan's handover
and its review record quote its result lines.

The replay runs a test through the unit stage only when the unit stage runs it. List the
tests of your other stages in `pipeline/sanity-tests.txt`,
`pipeline/integration-tests.txt` and `pipeline/end-to-end-tests.txt`, one pattern per
line as in `pipeline/prose.txt`: for a project whose browser tests live in `e2e/`,
`pipeline/end-to-end-tests.txt` holds the one line `e2e/`. A test no list matches is the
unit stage's. For a changed test of another stage the replay runs nothing and prints
`` replay `<path>`: not replayable here — … ``. Run its main-branch version in its own
stage on the branch's code, for the end-to-end stage with the one-test workflow above on
a branch that carries the old test, and name that run in the review record's Tests
changed, as `` run `<path>`: fails — <address or id> ``. Without the list, a unit runner
that never loads a browser test exits 0 for it, and the replay reports that the old test
passes when nothing ran.

A branch whose environment would be a permanent one is refused: `branch create`,
`branch deploy` and `branch remove` stop before running any script in
`pipeline/branch/`, so a pull request from a branch called `production` can neither
deploy over that environment nor remove it when it closes. List your permanent
environments in `pipeline/branch/permanent.txt`, one name per line; blank lines and
lines starting with `#` are ignored. The list is compared with the environment's
name, not the branch's, so `Production` is refused too. The file replaces the
default list of `production`, `staging` and `development`, so an empty file refuses
nothing.

`deploy.sh` may find no environment to deploy to: `create.sh` failed, or the pull
request was closed while the run was going and its environment was removed. It must
not create one there, because nothing would remove it; it should fail, saying to
close and reopen the pull request, which creates the environment again.

A release is two steps, which `/release` walks you through: deploy to staging, then
promote to production. To deploy to staging first, fill `pipeline/staging/` with
`reset.sh` and `deploy.sh`. `reset.sh` puts staging back on the version production
runs. It receives `TROPIS_PRODUCTION_TAG`, that version's tag, and
`TROPIS_PRODUCTION_DIR`, a temporary directory of that tag's files. Only a tag of the
form `vX.Y.Z`, such as `v1.4.0`, counts as a release; a tag such as `v1.5.0-rc.1` is not
one. The version is the highest release tag. With no such tag there is no release yet,
and `reset.sh` is not run. `deploy.sh` deploys the commit to staging. It receives
`TROPIS_STAGING_COMMIT`, that commit's full hash, `TROPIS_STAGING_VERSION`, the candidate
it is, such as `1.5.0-rc.2`, and `TROPIS_BY_HAND`, the path of an
empty file. Have it show `TROPIS_STAGING_VERSION` wherever the product shows its version:
the commit's own version files already say `1.5.0`, which is what production will show.
Append one line to `TROPIS_BY_HAND` for each thing someone must upgrade or approve by hand;
an empty file means nothing. Copy `.tropis/templates/staging-caller.yml` to
`.github/workflows/staging.yml`; keep its `run-name`, which is how `/release` finds the
run it asked for, and its `contents: write` permission, which lets the run push the
candidate's tag. `/release` then prints the trigger that starts it. A project still
laid out as an earlier release had it is refused, with the command that fixes it.

`/release` puts the version and its notes on the main branch first. The run then tags that
commit `v1.5.0-rc.1`, the next number each time a newer commit goes to staging, and deploys
the candidate. It refuses a version the notes at that commit do not name, one that is not
newer than the last release, and a commit the main branch does not hold. Where you keep
`pipeline/end-to-end-reach.txt`, it also refuses a commit while an end-to-end test the main
branch owes for it, or for an earlier one, has failed or not finished, and names the test or
the run. A failure lets go only once a run of the main branch has passed on that commit or
an earlier one: merge the fix and release a later commit. `/release` asks this before it
drafts the notes, and `node .tropis/scripts/pipeline.mjs release-hold <commit>` asks it at
any time. When GitHub cannot be asked, the commit is refused as well. The run asks with its
own token, so `staging.yml` grants `actions: read` and `pull-requests: read`, and
`checks: read` to name the tests that failed. While a version waits on staging, `/next`
says so.

Promoting is your own pipeline: Tropis does not ship it, because tags, version files
and production differ in every project. Started on the main branch, with the last
candidate's commit and the version, it checks out the main branch with its whole history
and tags, and before it tags runs
`node .tropis/scripts/pipeline.mjs promote check <commit> --version <X.Y.Z> --message <file>`.
That refuses a commit that is not the version's last candidate, and a candidate with no
passed check recorded in `docs/verification/` on the main branch, and writes to `<file>` how
staging was checked. Where `pipeline/staging/` is empty, it asks only that the main branch
hold the commit and that the version is not released, `--version` may be left out, and an
`--allow` from an earlier release is ignored. There it also refuses a commit the main branch
owes end-to-end tests for, as staging does elsewhere: where you keep the list, give its step
`GH_TOKEN: ${{ github.token }}` and its job the same three read permissions, with `contents: write` and any other it uses, since a
job that lists permissions has only those. On a host other than GitHub the runs cannot be
read, so a project that releases there must not keep the list. The
pipeline then checks out that commit, runs the full suite on it, tags it with that text, `git tag -a v<X.Y.Z> <commit> -F <file>`,
pushes only the tag, and deploys the tag to production; it never commits to the main branch. The workflow's
release section says the rest.

Three things the reset meets that nothing here handles for you. A stored-data schema
that may only grow: staging holds every attribute the main branch has had, production's
tag can lack some, and a platform may refuse a deploy that drops one, so deploy the
tag's code with the candidate's schema. Submodules: `TROPIS_PRODUCTION_DIR` holds
the tag's files without them, and an old tag's `.gitmodules` may name an address the
runner cannot reach, so fetch each one over the candidate's address at the commit
the tag pins. A new major version: a non-interactive deploy may need approving, and an
installed site may stay on the old major version until upgraded, so approve and upgrade
the staging install in the scripts, or append a line to `TROPIS_BY_HAND`.

On GitHub the host can refuse a pull request whose checks have not passed. Tropis ships
the settings in `.tropis/templates/main-branch-ruleset.json`: the main branch takes
changes only through a pull request, needs no approval, requires the check
`pipeline / gate` on a branch up to date with it, refuses force pushes and deletion, and
lets nobody bypass it. Apply it with
`gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json`,
and turn on *Allow auto-merge* and *Automatically delete head branches* under Settings →
General → Pull Requests, and under *Allow squash merging* there set the default commit
message to *Pull request title and description*. If you renamed the job in `pipeline.yml`
or the gate, apply a copy with the check's name changed. The `host` step at the end of the pipeline's plan job fails every run until
the main branch requires a pull request and a check and auto-merge is not turned off, or
until `.tropis/project.json` says why not, as `"ungated": "<the reason>"` — a private
repository on GitHub's free plan cannot have rulesets, for one; the run summary then
carries the reason. Only rulesets are read: a classic branch protection rule does not
count. GitHub does not tell the pipeline whether auto-merge is allowed, so the step checks
it only where GitHub says, and turning it on stays your step. A release pipeline that
pushes to the main branch cannot run behind the gate, because nothing bypasses it; such
a project records why it is ungated for now.

A project that ships releases also protects its release tags. Tropis ships
`.tropis/templates/release-tag-ruleset.json`: a tag ruleset on `refs/tags/v*` that
blocks moving a tag, with the repository admin role as the only bypass. Apply it with
`gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`.
It blocks neither creating nor deleting a tag: the promote pipeline creates the tag and
its rollback deletes it with the Actions token, and a bypass for GitHub Actions would
let every workflow run, a pull request's included, move a tag. Once the repository
holds a `vX.Y.Z` tag, the `host` step fails until an active tag ruleset blocks updating
the highest one, as it fails for an ungated main branch; where GitHub will not say, it
reports that it could not tell and does not fail on that account.

Every job of the pipeline, the deploy to staging and the one-test run starts on
GitHub's `ubuntu-latest`. To run them on machines of your own, such as a computer that
is usually on or a small rented server, so that a private repository's jobs stop
counting against GitHub's billed minutes, register those machines as self-hosted
runners of the repository (Settings → Actions → Runners), then set the repository
variable `TROPIS_RUNS_ON` (Settings → Secrets and variables → Actions → Variables) to
the label every job should ask for, such as `self-hosted`, or to a JSON list of labels,
such as `["self-hosted", "linux"]`, or to a runner group, such as `{"group": "mine"}`.
Unset or empty, every job runs on `ubuntu-latest` as before. A public repository
ignores it, and the plan job warns: there a runner of your own would run the code of
any fork's pull request, and GitHub bills a public repository's minutes to nobody.

A runner of your own needs bash, git, curl and tar, which `actions/setup-node` uses to
install Node, and `gh`, which the plan job, the sweep and the stage lock call. Anything
your stage scripts use beyond what `pipeline/install.sh` installs must be on it too,
such as a browser's system libraries for end-to-end tests. When it is off, jobs wait
for it for up to a day: clear the variable, then cancel and re-run the waiting run, and
it runs on GitHub's machines. A variable changes without a pull request, which is why
the choice is a variable and not a line in `.github/workflows/pipeline.yml`: a pull
request putting the jobs back on GitHub's machines would itself wait for the runner
that is off.

`TROPIS_RUNS_ON` moves only the workflows Tropis ships. The workflows the project
wrote itself choose their runner themselves, and stay on GitHub's machines until they
do. Decide for each of their jobs. One started by hand while someone works, such as a
test runner, reads the variable as Tropis's own workflows do: copy the `runs-on` line
of a job in `.github/workflows/tropis-pipeline.yml`, and on each
`actions/setup-node` step its `cache` and `package-manager-cache` conditions, so that
on a runner of your own it installs fresh rather than downloading GitHub's cache. One
that runs unattended or does something irreversible, such as a scheduled check or a
production deploy, stays on GitHub's runners, with the comment
`# Stays on GitHub's runners: <why>` on its `runs-on` line or above it: nobody is
there to notice that your runner is off, and a deploy should not wait for it.
`node .tropis/scripts/workflow-runners.mjs` lists the jobs that do neither, and while
the variable is set the framework checks fail on each of them, naming the job.

On a runner of your own, no job downloads or saves GitHub's caches: neither
`actions/setup-node`'s npm cache, its automatic one included, nor what
`pipeline/install.sh` installed. That download goes over the runner's own internet
connection, and in one project it took longer than installing from scratch, so each
job that runs your scripts runs `pipeline/install.sh` instead; have it install exactly
what your lock files say, as `npm ci` does. A job's log shows this: its keep step
prints `keep: a self-hosted runner (RUNNER_ENVIRONMENT=self-hosted), so GitHub's
caches are skipped` and the reason, and its setup-node step lists
`package-manager-cache: false` among its inputs. `pipeline/keep.txt` is not used
there: what it names outside the project's folder stays on the runner's own disk between
jobs, unless the runner starts clean each time. Jobs on GitHub's machines keep their
caches.

A machine GitHub provides is thrown away after a job, and a runner of your own is not.
So there every job ends, also after a failure, by deleting what it left in the project's
folder: evidence, test results, saved sign-ins, installed packages and any other file
your commit does not hold. A committed file the job changed goes back to the commit, and
a submodule's folder is emptied, for the job that needs it to fetch again. The uploads
come first, so what GitHub keeps is not affected, and the next job's checkout would have
deleted most of the same files. A file your scripts write elsewhere stays, unless you
name it in `pipeline/clean.txt`, one path per line, with `#` for comments:

    # The report our end-to-end tests write.
    $TMPDIR/acme-report-*
    ~/.acme/sign-in.json

A path is absolute, or starts with `~/` for the home folder or `$TMPDIR/` for the
system's temporary folder, and `*` may stand for any part of its last name. A path that
is already gone is fine. One that cannot be deleted fails the job, and so does a line
that would take in the project's folder, the home folder or a temporary folder whole, or
whose last name holds no letter or digit, such as `~/.*`. If two runners share a
machine, name only files that a job of the other cannot be using. The command is
`node .tropis/scripts/pipeline.mjs clean`, and it deletes nothing anywhere but in a job
on a self-hosted runner. A workflow of your own that runs there can end with the same step:
copy the last step of a job in `.github/workflows/tropis-pipeline.yml`. A job on a commit
from before the release that brought the step skips it, and one that is killed never
reaches it. The next job then cleans the project's folder: its checkout does, and its own
last step does the submodules.

Tropis ships the pipeline and replaces its copy on update. To own the pipeline,
copy `.github/workflows/tropis-pipeline.yml` to
`.github/workflows/project-pipeline.yml` and point
`.github/workflows/pipeline.yml` at that copy. Tropis keeps installing its own
file, and an update tells you when that file changed. The workflows Tropis ships name
each outside action, such as `actions/checkout`, by an exact commit, and an update brings
the newer ones. Your copy keeps the commits it was made with until you change them, so
take over the new ones when an update says the file changed.
The upload steps of the copy are your own too: approve each (*An upload in a workflow of your own is
approved once*, above).

Commands you will type here: `/idea`, `/feature`, `/next`, `/refresh-board`,
`/refresh-readme`, `/dispatch`, `/sprint`, `/capture-learning`.
