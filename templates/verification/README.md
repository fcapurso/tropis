# Manual verification

Outcomes of checks only a person can perform. Every entry names its kind; the kinds this
project uses are listed in `.claude/commands/manual-check.md`.

A check that is not recorded did not happen — including the ones that passed and the ones
that were skipped. Each entry is written **before** anyone runs it, with the result
`pending`, so a check nobody came back to is visible rather than forgotten. Drafted and
recorded through `/manual-check`.

## Entry template

```markdown
### YYYY-MM-DD — <what was checked> (<kind> | <kind> + <kind>)

- **Change:** `plan/<branch>` at `<short sha>`, <where it runs>
- **Pre-conditions:** <what must exist before step 1>
- **Screens:** `<screen id>`, … · or none

| # | Step | Expected |
|---|---|---|
| 1 | <action> | <what the person should see> |

- **Result:** pending · pass · fail — step N: <what was seen instead> · skipped — <why>
- **Notes:** observed by <who>; anything unexpected
- **Closes:** `<catalog id>` — "<criterion text>" · or none

#### Round 2 — YYYY-MM-DD — <what changed since round 1>

<same fields; earlier rounds are never edited>
```

## Where entries go

Each entry is a file of its own in this folder, so two plans built at the same time never
write the same lines. It is named `<YYYY-MM-DD>-<slug>.md`: the entry's date, then its
subject (the heading after `— `, without the kinds in brackets) in lower case, each run
of characters other than `a-z` and `0-9` made one `-`, cut to 60 characters. A name
already taken gets `-2`, `-3` before `.md`. A later round is added to the same file.
This file is never an entry.

## Screens, and a check that goes stale

The *Screens* line names, in backticks, the screens the steps look at, by their ids in
`docs/playbooks/test-coverage.yaml`. A passed check that names a screen goes stale once
a file behind it (the screen's `sources` there) changes after the newest passed check
of that screen: it no longer counts as covering its criterion, and `/release` repeats
its steps in the check on staging, whose pass makes it current again. A check that
names no screen never goes stale.
