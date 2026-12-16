# Manual verification

Outcomes of checks only a person can perform in the example project.

## Entry template

```markdown
### YYYY-MM-DD — <what was checked> (<kind> | <kind> + <kind>)

- **Change:** `plan/<branch>` at `<short sha>`, <where it runs>
- **Pre-conditions:** <what must exist before step 1>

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
