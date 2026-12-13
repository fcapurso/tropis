# Topic map: Tropis's user documentation

Backlog item `user-docs-move-into-docs-user`. Approved by the developer on 2026-12-13. One owner for each topic `README.md` and the
operator guide (`templates/README.md`, installed in every project as `.tropis/README.md`)
carry today. Nothing moves until this map is approved, and nothing leaves either file that
the map does not move.

## Who reads what

- **README.md** is the front door on GitHub: what Tropis is, how to start, where the
  documentation is.
- **docs/user/** is the documentation for one version of Tropis, read by someone adopting
  it or running a project on it. It explains and walks through; for command-level detail
  of one project's working copy it links to the operator guide.
- **The operator guide** stays the reference each project carries for itself: every
  command, setting and pipeline slot as that project's installed release has it. It keeps
  every paragraph it has today. Its claims are pinned by about a dozen guards, and it is
  what an agent in an adopter's project reads; moving it out would leave adopters with a
  link to a site that may not match their installed version.

Roles: the **developer** runs a project day to day; the **maintainer** sets the project up
and keeps it running (host settings, pipeline, releases, updates); the **contributor**
sends what a project learnt back to Tropis.

## README.md

| Section today | Owner after | Note |
|---|---|---|
| Opening paragraph | README | stays |
| What is Tropis? (fixed text) | README | stays, pinned by readme-usable |
| What it does for you | README | stays: the pitch belongs on the front door |
| Who it is for | docs/user `index.md` | moves |
| What it needs | docs/user `install.md` | moves; the requirements depend on the version, so they belong in the versioned pages |
| Getting started | README | stays as three short steps; `getting-started.md` walks the same path in full, in its own words |
| How it works | docs/user `index.md` | moves |
| Using it day to day | docs/user `guides/developer.md` | moves |
| Where it stands | docs/user `index.md` | moves |
| Where to go next | README | stays, gains a **Documentation** line linking `docs/user/` (the publishing item replaces it with the published address) |

This changes this repository's own README outline (`docs/readme/skeleton.md`) to the
sections that stay, and `guards/readme-usable.test.js` with it: its "requirements under
What it needs" and "Using it day to day shows /sprint first" checks then hold for the
default outline only, and a new check pins that this repository's outline sends them to
the docs. The default outline adopters get is unchanged.

## Operator guide (templates/README.md)

| Section | Owner after | Linked from |
|---|---|---|
| Setting up a working copy, `project.json` settings | operator guide | install, reference |
| What to type (`/next`, board, coverage tags, main-status, auto-merge, paperwork, ci-minutes, workflow triggers, plan overlap, merge token, `/sprint`) | operator guide | developer guide, reference, troubleshooting |
| The product's user documentation | operator guide | maintainer guide |
| Your dependencies' licences | operator guide | data and security, maintainer guide |
| Where the framework lives (check-version, take-version) | operator guide | install |
| The pipeline (stages, evidence, branch environments, staging, promote, rulesets, runners) | operator guide | maintainer guide, data and security, reference |

Nothing is removed from it.

## docs/user pages

| Page | Carries |
|---|---|
| `index.md` Overview | what Tropis is in two sentences, Who it is for, How it works, Where it stands (moved from README), and which page to read for what |
| `getting-started.md` | the first hour: clone at a release tag, `/bootstrap` and what it asks and writes, the working copy, first `/idea`, first `/sprint`, what the first item looks like when it stops for you |
| `install.md` Install and update | What it needs (moved), installing with `/bootstrap` or `bootstrap.md` by hand, turning on the host's gate, taking a release with `/update` (what it checks, safe / safe with steps / not now, `.new` files, breaking releases), linking the operator guide for the commands by hand |
| `guides/index.md` | the three roles and which guide is whose |
| `guides/developer.md` | Using it day to day (moved), then: answering a decision, a check by hand, reading `/next` and the board, one item without a sprint |
| `guides/maintainer.md` | gating the main branch and tags, filling `pipeline/`, staging and promoting a release with `/release`, runners and CI minutes, updates, the product's user docs, licences, the README and model tiers; each links the operator guide section that has the detail |
| `guides/contributor.md` | the upstream queue and `/flush-upstream`, what travels and what does not, links `CONTRIBUTING.md` on GitHub |
| `reference.md` | tables: every command (who runs it, what it does), the `npm --prefix .tropis` scripts, the one-line status scripts, what lives where in a project (`.claude/`, `.tropis/`, `pipeline/`, backlog, plans, logs), and a pointer to the operator guide for settings |
| `troubleshooting.md` | every `STOPPED` line the merge token, overlap and sprint waits print (token held, stale, owed to another, could not take; waiting on an item; `PARKED: depends on`; a run that ended without a result), every reason `main-status` gives for a pull request that did not merge (closed, auto-merge off, a check failed, conflict, behind under rebase, could not be updated, pipeline finished without the required check), "could not tell", a red main branch, a `.new` file, a red installed-files check; each with what the reader does |
| `data-and-security.md` | everything lives in the repository; what Tropis sends where (GitHub through `gh`, npm installs, the model-tier refresh's web reads; nothing else, no telemetry), secrets reaching stage scripts, workflow permissions, public repositories (private-material check, runners of your own ignored), protected tags, dependency licences |
| `release-notes.md` | built from `RELEASES.md`, unchanged |

No skeleton page is removed: each has something to carry.

## Off the site

`CONTRIBUTING.md`, `framework/`, the decision records, plans, specs and `docs/history/`.
Pages link to them on GitHub where a reader needs them; the contributor guide links
`CONTRIBUTING.md`.

## The no-repeat check

A new guard, `guards/user-docs-repeats.test.js`, run on this repository only: it splits
`README.md`, `templates/README.md` and every page under `docs/user/` into paragraphs and
list items, ignores short ones (under 12 words) and tables, and fails naming the page and
the paragraph when one under `docs/user/` matches one of the other two, whitespace and
line breaks aside. It also fails on a `<!-- Carries:` placeholder left in a page.
