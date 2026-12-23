---
description: "Before a release of this repository, bring every rule file back within its word budget: a fresh agent tidies a file that is over it, a second checks every change, and the developer accepts or refuses the result as one pull request."
---

This command lives in this repository only and never ships. `/release` runs it before
its Stage 1 (this repository's project-owned block says so). Every sentence of a rule
file is read by every session working in its area, so each file directly under `rules/`
has a word budget in `.github/rule-budgets.json`, and the release job refuses to tag a
commit in which one is over it (FW-130). This command removes no instruction, raises no
budget and merges nothing without the developer's yes.

Every agent it starts runs signed in to a plan the developer already pays for, never on
a key billed per use, on the model `node .tropis/scripts/dispatch.mjs --tier Large`
names. Where the tool's command line is not signed in, as in a Claude Code cloud
session, each is a subagent of the session, started with only a path and a task. Note
the tool and its version, the model, the operating system and the architecture, never
the computer's name.

## Measure

Run `node .github/scripts/rule-budget.mjs report`. On exit 1, show its output and stop:
a rule file has no budget, or the budget file names one that is not there, and that is
fixed first, as a change of its own. When it says every rule file is within its budget,
say so and go back to `/release`: nothing is recorded. Otherwise each file it names
gets a pass, one file at a time, and all of them land in one pull request.

## Set up the scratch copy

A clone of the main branch, never a worktree of this checkout. Run it from the main
checkout, on `main` and equal to `origin/main`:

```bash
T="$(mktemp -d)"; git clone -q "$PWD" "$T/tropis"; git -C "$T/tropis" remote remove origin
```

The agents work on `rules/<name>.md` and `rules/incidents/<name>.md` there. Nothing in
this checkout changes until *Record and land*.

## The tidy-up pass

Start one fresh agent in `$T/tropis` and tell it to shorten `rules/<name>.md`
**without deleting or weakening any instruction**, by three kinds of change only:

- remove a sentence that repeats another in the same file, saying which one it repeats;
- move a story — what happened, when, in which project, what it cost — to
  `rules/incidents/<name>.md` as `rules/incidents/README.md` describes, leaving the
  pointer in the rule, or delete it where the record already tells it;
- reword a wordy passage shorter, keeping everything it tells an agent to do and why.

Tell it also: to keep every heading as it is, since other files link to them; to go
through the whole file, not to stop at the budget; to give in its reply a list of every
change it made, numbered, each with its kind, the text before and the text after; and
to list separately, without making them, the instructions it would remove, each with
the file and heading where the same thing is said, or the words "nowhere else". Said
elsewhere means in text the same session receives: the same rule, a rule delivered
beside it, or the workflow. A comment in a template or a script does not count.

## Check the pass

Commit the pass in the scratch copy. Start a second fresh agent there with the diff
(`git -C "$T/tropis" show`) and the first agent's list, and tell it to treat that list
as a claim to check, never as an account to trust. For every hunk of the diff it says:

- whether the list names the change;
- whether the text after tells an agent everything the text before did: `sound`,
  `lost something` or `arguable`, and for the last two, what;
- whether every heading is unchanged and every `Incident:` pointer still names a
  section that exists.

In one measured pass of 33 changes, 29 were sound, one lost something, three were
arguable, two were missing from the list, and the list's own account was wrong in two
places. So the check is a step, not an option.

Take back every change the check did not find sound, and add to the list every change
it found that the list left out. Commit what that changed, then run
`bash scripts/check-blueprint.sh` in the scratch copy, about eight minutes, since
several guards quote sentences of the rules; take back what turns one red. Then run
`node .github/scripts/rule-budget.mjs report` there.

## Still over the budget

Tidying alone gave about a tenth on the one file measured. What remains over the budget
can come only from removing an instruction or from raising the budget, and both are the
developer's to decide. Put to them the removals the pass listed, each with where else
the same thing is said, beside the budget that would hold the file as it now stands,
its word count rounded up to the next hundred. Then wait.

- **An instruction said nowhere else is not removed** by this command. Three runs
  cannot rule out an effect that shows once in ten.
- **An instruction that repeats what is said elsewhere is tested before it goes**:
  three runs with it and three without, about 0.7 million tokens for each
  instruction, so say the cost before starting. The rules, each learnt from a run that broke it:
  - six copies made from one commit that differ in nothing but the instruction;
  - the instruction gone from every copy an agent can search — the source rule, the
    installed rule, the generated files, this record — and from every commit it can
    read: build each copy's history so that no commit shows the removal;
  - a real task in the rule's area on an invented subject that passes the repository's
    own checks, with the prompt saying the output is a probe and will be discarded;
  - what tripping over the instruction's absence looks like, written down before the
    runs;
  - the six results scored by a fresh agent that does not know which run is which, on
    questions fixed before the runs;
  - a run that reports having seen the removal does not count and is run again.

  Remove it when no run without it trips and the scorer cannot tell the two sets apart.
  One run that trips keeps it.
- **A budget is raised only on the developer's word**, in
  `.github/rule-budgets.json`, in the same pull request, and the commit body says they
  raised it and why.

## Record and land

A file still over its budget has no entry to write, so settle *Still over the budget*
first. On a branch in a worktree of its own (`.claude/framework/workflow.md`,
*Branching*), copy each tidied `rules/<name>.md` and `rules/incidents/<name>.md` from the scratch
copy. For each file add an entry to `docs/rule-trials.md`, in the format that file
shows, with `Outcome: pruned`. Run `node .github/scripts/rule-budget.mjs record` and
`node .github/scripts/rule-budget.mjs check`; both must pass. Commit. The body states
what the checking agent was given and what it found, with the tool, version, model,
operating system and architecture: the check of the pass is this change's fresh-agent
check, so a pass goes the way any rule change goes.

Push and open the pull request. Its description gives, for each file: the words before
and after and the budget; the list of changes with the check's verdict on each; the
changes taken back; and for each instruction removed, the prompt, what was written
down beforehand, the scorer's questions and the scores, so a reviewer can check them.
Its last line is `No backlog item: a tidy-up pass before a release`, since the pipeline
refuses a pull request that names neither an item nor a reason.
**Do not set it to merge.** Tell the developer it is there, and wait.

- **Accepted:** take the merge token, set the pull request to merge itself with
  `node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>`, and
  wait with `node .tropis/scripts/main-status.mjs --pull-request <N>`, as
  `.claude/framework/workflow.md`, *Merge and clean up*, says.
- **Refused:** close the pull request. The file is still over its budget and the
  release job would refuse the tag, so ask the developer for the budget they want.
  Raise it in a pull request of its own, whose description ends with the same line, with a
  `refused` entry for the pass and their reason as *Why*.

Go back to `/release` only once `node .github/scripts/rule-budget.mjs check` passes in
the main checkout, pulled after the merge, and the main branch is green. Remove the worktree and `$T`.

## For the notes

Rule files ship to every project. Tell `/release` which rule files were shortened and
any instruction removed, so its Stage 3 names them under the closing small-corrections
heading.
