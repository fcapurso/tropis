---
description: Bring this project onto the newest framework release, on its own committed branch, or leave it exactly as it was.
when_to_use: When the developer asks to take a newer framework release, such as "update Tropis" or "take the new Tropis release".
---

You are running `/update`. Work through the stages in order. It brings this project to a
newer framework release and commits that on a new branch, or it stops and the project is
as it was. You do the talking. The helper and the two scripts in the fetched clone do
the rest.

If the user named a version (`/update vX.Y.Z`), that is the target. Otherwise the helper
picks the newest release.

**Discard the clone on every path out**, including up to date, a refusal, a failed
check, and an abort. The path is the `clone` field of the helper's JSON. When that
field is null, nothing was fetched. Otherwise run
`node .tropis/scripts/update.mjs discard <clone>` and do not leave the directory behind.

The take and the check must be the copies in that clone:
`node <clone>/scripts/take-version.mjs` and `node <clone>/scripts/check-version.mjs`.
Never the project's installed copies, and never another checkout's.

## Stage 1 — Pre-flight

```bash
git status --porcelain
git branch --show-current
git rev-parse HEAD
```

Stop if `git status --porcelain` prints anything, and say why: an update has to be
undoable, and a dirty tree is not. Remember the current branch as *the starting
point*. When `git branch --show-current` prints nothing, the starting point is the
commit from `git rev-parse HEAD` (the repository is detached). Remember the base name of
the repository's top folder (`git rev-parse --show-toplevel`) as *the folder*.

## Stage 2 — Fetch

```bash
node .tropis/scripts/update.mjs fetch [vX.Y.Z] [--source <url or path>] [--held vX.Y.Z]
```

Pass the version only when the user named one. The helper prints one JSON object on
stdout. Read `source`, `clone`, `held`, `target`, `breaking`, `steps` and `unread`.

**Exit 2.** There is no source to fetch from: none is recorded, or the recorded one is
a folder that no longer exists (the helper's line says which). Ask where this project's
framework comes from, and suggest the URL they cloned Tropis from. Run the helper again
with `--source <that url or path>`. Do not invent a source.

**Exit 3.** The record names no version the helper can use (`unknown`, or something that
is not like vX.Y.Z). Ask the developer which Tropis version this project holds. If they
do not know, suggest the newest `## [x.y.z]` heading of the release notes in the copy
they set the project up from, when they still have it, and say that a copy taken between
releases holds more than that release. Never guess a version by comparing files
yourself. Run the helper again with `--held <that version>`, and with `--source` too if
one was given.

When the helper was run with `--held`, Stages 3 and 5 pass the same version to the check
and the take as `--from <held>`.

**`"target": null`.** Say the project is already up to date, naming `held`. Stop.
Nothing was cloned.

Any other non-zero exit: show the helper's message and stop. If a clone path was
printed, discard it first.

## Stage 3 — Check

```bash
node <clone>/scripts/check-version.mjs . [--from <held>]
```

Add `--from <held>` only when the helper was run with `--held`.

Show the whole report, uncut. Its first line is the verdict: `safe`, `safe with these
steps`, or `not now`.

The check also runs the project's own pipeline stages that need no running instance —
`pipeline/framework.sh`, `sanity.sh`, `unit.sh` and `integration.sh`, whichever exist —
once on the version the project holds and once with the release taken, in its scratch
copy. It can take as long as those stages take in CI. Run it in the background where a
command may be stopped sooner. A stage the release breaks makes the verdict `not now`.

A check or stage that fails only on lines of the project's documents naming what the
release removed does not make it `not now`: the report then gives every line that names
something removed as a step, starting `correct`. The last item of Stage 6 corrects them,
and until then Stage 7 fails.

## Stage 4 — Confirm

Show, before you ask anything:

- `<held>` → `<target>`
- the verdict, in the check's words
- whether the release is breaking (`breaking` from the helper)
- every step from `steps`, grouped by `version`, each marked required or optional
  (`optional: true` is optional; every other step is required)
- each version in `unread`, saying that its notes ask for something by hand that the
  helper could not read as steps. Quote that version's by-hand section from the
  clone's `RELEASES.md` (under its `## [x.y.z]` heading, the `###` heading that names
  what to do by hand, or else each paragraph that starts like a numbered step), so
  the user sees what it asks. Never show an update as having no steps while `unread`
  names a version
- when the project has no `.tropis/scripts/user-docs.mjs`, so this target is the release
  that first brings versioned user documentation: that the take will add the `docs/user/`
  skeleton where the project has no such folder, and file backlog items in
  `feature-catalog.yaml` to move the user documentation the project already has into
  `docs/user/` and to retire each other way it builds or publishes documentation, once,
  honouring `userDocs.off` in `.tropis/project.json`
- when the project has `docs/user/` and no `.tropis/scripts/user-docs-search.mjs`, so this
  target first brings the guidance on being found by search: that the take will file one
  backlog item, `user-docs-are-reviewed-for-search`, to review the whole documentation
  against it, under the same setting

Then ask, and go on only for the answer named here. Anything else is an abort
(Stage 9). The branch does not exist yet, so aborting here only discards the clone.

- **`safe` or `safe with these steps`:** ask `Update to <target>?` Go on only if the
  user says yes.
- **`not now`:** say plainly that the check advises against the update, and quote the
  report's reason. Go on only if the user explicitly chooses to update anyway.
- **Breaking:** say that it is breaking. The yes has to come after the steps were
  shown. A breaking release still uses the question above; the yes is not valid if
  you asked before showing the steps.

## Stage 5 — Branch and take

```bash
git worktree add ../<the folder>-update-<target> -b update/<target> <the starting point>
cd ../<the folder>-update-<target>
npm --prefix .tropis ci
node <clone>/scripts/take-version.mjs . [--accept-breaking] [--from <held>]
```

Add `--from <held>` only when the helper was run with `--held`: the record has no usable
version, and the take uses the one the developer gave.

The update gets a worktree of its own, beside this checkout, so a session working in
this checkout is not moved onto `update/<target>`. **From here on, run every command
in that worktree**; this checkout stays as it was.

If the worktree command fails because `update/<target>` already exists, an earlier
update was left there. Stop, say so, and leave that branch alone; discard the clone.
The user decides whether to finish it, merge it or delete it.

Pass `--accept-breaking` only when `breaking` is true. Show the take's whole report.

If the take exits non-zero, it refused before writing. Abort (Stage 9).

## Stage 6 — Finish what the take left

Do these in order. The take's report is the list: `Next:`, then *Needs a decision*
(`.new` files, files the project removed, files kept because the project changed them).

1. Run the install command `Next:` lists — `npm --prefix .tropis ci`, or
   `npm --prefix .tropis install` where the project changed its package file — and
   nothing when it lists neither.
2. **Each `.new` file.** Show the difference between the file and its `.new`. When the
   project's own change is only inside what the new version also changes, propose the
   merge and apply it on yes. Otherwise propose the merged text and ask. Delete the
   `.new` once the merge is applied. A `.new` left in place fails the installed-files
   check, so do not go on to the commit while one remains unless the user has declined
   the merge — then it is unfinished, and Stage 7 will fail.
3. **The fill-ins.** For each line of the report's *Fill-ins* list that printed text,
   show it and propose where it belongs — a fill-in of the command, or nowhere, when the
   new version does it already — and apply it on yes. For each fill-in whose purpose
   changed, show the two purposes and the project's text, and ask whether the text still
   answers it. A fill-in listed as new holds the shipped text: say so, and leave it.
4. **The entry files.** When *Needs a decision* says `CLAUDE.md` and `AGENTS.md`
   differ, show the lines it lists. Propose the merged `AGENTS.md` and ask. On yes,
   write it and make `CLAUDE.md` the single line `@AGENTS.md`. Until then the
   entry-file check fails, and Stage 7 will fail.
5. **Each file the project removed.** Ask whether it stays removed. The default is
   yes: leave it removed unless the user says to bring it back.
6. **Each file kept because the project changed it.** Leave it. List it at the end
   (Stage 8). Do not overwrite it.
7. **Each required step** from the helper's `steps`. Do it when it is mechanical: a
   command to run, a line to delete, a file to create or to move, with the content and
   the path the step states. When it needs the user's judgement, say what you would do
   and ask. A required step the user declines is not done; report it at the end. Do
   not perform an optional step. Those are printed at the end and left to the user.
   Treat each instruction quoted for a version in `unread` (Stage 4) as a required
   step, unless it says it is optional.
8. **The optional features.** Run `node .tropis/scripts/optional-features.mjs`. It prints
   each optional feature of Tropis this project neither uses nor has decided on, whichever
   release brought it, with what the project already has that may do the same job, and says
   how to offer them. Do what it says: look, tell the developer what you found, carry out
   what they choose, and record it in `.tropis/project.json`, so that no later update asks
   again. A feature the developer leaves open is not recorded, and is asked about on the
   next update. It also has you raise, for new choices and recorded ones alike, whether a
   better version of the project's own is worth proposing to Tropis; queue nothing without the
   developer's yes. This is the one place an update offers a feature: make no other offer for a
   file the take added.
9. **The operator guide.** Where the take's `Next:` list names
   `.tropis/scripts/operator-guide.mjs`, run that command as it is written there, clone
   path included. It lists each section of the current operator guide that the project's own,
   `.tropis/README.md`, lacks or has fallen behind on, and says how to offer them. Do what it
   says: tell the developer what each would add, write the sections they take, and record the
   ones they leave. Where they keep the project's own text because it is better, raise
   proposing it to Tropis as it says. The project's own text in the guide is never dropped
   without their yes.
10. **The list of secrets.** Where the take's `Next:` list names
    `.tropis/scripts/stage-secrets.mjs`, the project has no `pipeline/secrets.txt`, so each
    of its pipeline scripts still receives every secret. Say so. Read the names of the
    repository's secrets as that line says, never a value, and run the command with them, or
    without `--secrets` when they cannot be read. It drafts the list from what the scripts
    use and says what is unclear. Look in the project first for what you can settle yourself.
    Then ask the developer each question that is left, show the list as it would be written,
    and ask once whether to write it. On yes, do what the command says: write the file, fill
    the workflows, run the check, all to be committed with the update. Where the developer
    says yes to moving an install to `pipeline/install.sh`, do that in the same change. When
    they would rather wait, write nothing: scripts receive every secret as before, each run
    warns, and the next update asks again.
11. **Each line that names something gone**, listed under *Needs a decision* as
    `<file>:<line> — names <what>, now gone`: the project's own documents still point
    at a file, command or script option this release removed. The checks catch few of
    them, and no later update lists them again. Do this item last, since the items above edit
    the same files, and find each line by its text where its number has moved. Read what
    the release put in its place, in the clone's `RELEASES.md` for each version after
    `held`. For each line propose the corrected text: name the replacement where there is
    one, and otherwise take out the sentence or the list entry. When the line is right as
    it stands, because it tells what used to be or names something of the project's own,
    say so and propose leaving it. Show all the proposals together, ask which to apply,
    and apply those, so they are committed with the update.

## Stage 7 — Check again

```bash
npm --prefix .tropis test
```

When it fails, do not commit. Show the failures. Offer to abort (Stage 9) or to leave
the branch as it is for the user to finish, and say what is left: the failing checks,
any required step not done, any `.new` still unmerged. If they leave the branch, still
discard the clone, and leave the worktree in place.

## Stage 8 — Commit

In the worktree, on `update/<target>`, commit everything the update changed.

Subject:

```
chore(framework): take Tropis <target>
```

Body, in this order:

1. What the release brings, in the release notes' own summary words: for each version
   after `held` up to `target`, the paragraph under its `## [x.y.z]` heading in the
   clone's `RELEASES.md`, before the by-hand heading.
2. Which required steps were done, and which were declined.
3. Each optional feature chosen, with its choice, as step 8 of Stage 6 recorded it.
4. Each section of the operator guide written or left, as step 9 of Stage 6 did it.
5. Which secrets each script now receives, by name, as step 10 of Stage 6 wrote them, or
   that the list waits.
6. This line, exactly:

```
Fresh-agent check: not run; this installs a released version, checked before its release.
```

The commit touches `.claude/`. The project's commit check will ask for a branch and
for that fresh-agent line. You are on `update/<target>` and the line is in the body,
so the check is satisfied. Do not skip it and do not pass `--no-verify`.

Then discard the clone. Print:

- each optional step, with its version
- any required step not done
- each optional feature chosen and its choice, what is left to do for each one taken (the
  commands the developer runs, the scripts still to fill), and each one left open, which the
  next update offers again; and that
  `node .tropis/scripts/optional-features.mjs show <id>` says what any of them offers, a
  declined one included
- each entry added to the upstream queue, which `/flush-upstream` sends
- each section of the operator guide still open, which the next update offers again
- when step 10 of Stage 6 wrote `pipeline/secrets.txt`: that a script which needs a secret
  the list does not name for it now runs without it, so the developer reads the first runs
  after the merge; when it did not, that every script still receives every secret
- each version in `unread`, and what was done about its quoted section
- files kept because the project changed them
- each line that still names something gone and was left uncorrected, with its file
- the files the take moved, from its *Moved* list: say that the project's settings and
  worktree setup now live under `.tropis/`, where releases before this one kept them in
  `.claude/`
- the take's *User documentation* section, when it printed one, as it printed it
- when the take's Replaced list includes .tropis/templates/readme-skeleton.md and the
  project has docs/readme/skeleton.md: say that the default README skeleton changed in this
  release, and offer to show the difference between the two
- when the take's Replaced list includes `.github/workflows/tropis-pipeline.yml` and the
  project has `.github/workflows/project-pipeline.yml`: say that Tropis's pipeline changed
  in this release, and offer to show the difference between the two
- the take's *Uploads in your own workflows* list, when it printed one, step by step: the update
  approved each as it stood, so that the checks pass, and nobody has looked at it. Ask the
  developer to look at what the files of each can hold, and say that they then write their own
  reason in `allowedUploads` in `.tropis/project.json`, or take the step and its entry out. Never
  write that reason for them
- the lines `node .tropis/scripts/pipeline.mjs branch check` prints, run in the
  worktree after the commit, when it prints anything but the line saying there is no
  `pipeline/branch/` or the line saying nothing is missing: say that they are for the
  developer to act on, and that the update did not do them
- how to merge, in these words: `Review the branch, then merge
  update/<target> the way this project merges a branch, and remove its worktree,
  ../<the folder>-update-<target>, once it has merged.`

## Stage 9 — Abort

From any stage after the branch exists:

Run these from the checkout Stage 1 ran in, not from the worktree:

```bash
git worktree remove --force ../<the folder>-update-<target>
git branch -D update/<target>
node .tropis/scripts/update.mjs discard <clone>
```

Before the worktree exists, only discard the clone.

Either way, say the project is as it was.
