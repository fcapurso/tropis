---
description: Draft a check only a person can perform, write it down, wait, and record the outcome
---

Some things only a person can confirm: output looked at, a screen clicked through, a
flow followed end to end. This command drafts such a check, writes it as a file of its
own in `docs/verification/` **before** anyone runs it, waits, and records what they
found. Run it at handover 3 of the workflow — when the branch is runnable and the
reviewing session tells the developer what to look at — or after a fix, when it adds the
next round to the same entry.

**Delete this command and `docs/verification/` if nothing the project produces needs a
person to look at it.** A ceremony with no subject reads as though someone decided it applied.

## 1. Decide the kind

From the diff, state which kinds apply and why. Do not ask.

<!-- project-owned: begin kinds — this project's kinds of check: what each is, what in a change triggers it, and where its procedure lives. -->
<!-- Replace the two examples
     with your own: what each kind is, what in a change triggers it, and where its full
     procedure lives. -->
- **Output** — anything that can change what the project produces for a person to look
  at: a rendered document, a generated file, printed or played output. Where it is
  produced more than one way — two engines, two devices, two formats — and the change
  touches what they share, **every one of them is required**; say so rather than asking.
  Procedure: `docs/playbooks/<kind>-verification.md`.
- **Screen** — anything a person sees and clicks through in the running application.
<!-- project-owned: end -->

- **Both** — one entry, both kinds, one steps table.
- **Neither** — say so and stop. No entry is written; the review record states that the
  change has nothing a person needs to check.

## 2. Draft the steps

Numbered steps, each an action and the result the person should see — specific enough
that someone who did not write the code can follow it without guessing. Not "check it
looks right" but "on page 2 the footer's third line is present, on both engines". Derive
each step from what the change could plausibly break, and for a change to something
shared, include what the procedure lists as fragile.

A step asks only how a screen looks or reads, done signed in as the developer and at
most one other plain account, with a screenshot. A step that needs anything else —
another account, a log, developer tools, an email, a timer — is an end-to-end test the
plan's executor writes, not a step here (the workflow, *The handovers*).

State the pre-conditions: where it runs, which commit must be there, what data must
already exist. Offer the cheapest route that is faithful enough — a local harness instead
of a paid service, a simulator instead of a device — and say when it is not.

## 3. Write the entry before anything is run

Read the entries; do not infer from context:

```bash
grep -l "plan/<branch>" docs/verification/*.md docs/verification-log.md 2>/dev/null || echo NEW
```

- **`NEW`** — write a new file in `docs/verification/`, from the entry template in
  `docs/verification/README.md`, with the kind in the heading and `Result: pending`. Name
  it as that README says: `<YYYY-MM-DD>-<slug>.md`, the entry's date and its subject in
  lower case with each run of other characters made one `-`, cut to 60 characters, and
  `-2`, `-3` before `.md` when the name is taken. One entry to a file, so a plan built at
  the same time never writes the same lines.

  Fill its `- **Screens:**` line, after *Pre-conditions*, with the ids, each in
  backticks, of the screens the steps look at, taken from the `screens` of
  `docs/playbooks/test-coverage.yaml` where the project keeps that file, and `none`
  otherwise. A passed check that names a screen goes stale once a file behind it (the
  screen's `sources`) changes, stops counting as covering its criterion, and `/release`
  repeats its steps on staging; a check that names none never goes stale.
- **Found** — this is a re-check after a fix. Add `#### Round N` under the existing
  entry, in the file that holds it, N one more than the last round there, saying what
  changed since the previous round, with its own `- **Screens:**` line where it looks
  at other screens. Do not edit earlier rounds. An entry found in a
  verification log an update has not yet moved into `docs/verification/` gets its round
  there.

Show the entry, then stop.

## 4. Wait

Ask the developer to run it. Do not assume, do not proceed on silence, and do not run the
steps yourself — the developer's observation is the deliverable, and a result written
without it is the false record these entries exist to prevent.

## 5. Record

Replace `pending` with one of:

- `pass`
- `fail — step N: <what was seen instead>`. Note whatever the procedure says to keep — a
  debug file, a screenshot — before anyone fixes anything. A fail is not yours to fix
  from here: return to the developer, and when the fix has landed run this command
  again.
- `skipped — <why>`, if the developer declines. A missing entry is indistinguishable
  from a forgotten one; a skipped one is a decision.

## 6. Say what it closes

If a step verified an acceptance criterion of a backlog item, name the backlog item and
quote the criterion on the `Closes` line. `/feature` needs that to promote the backlog
item to `shipped`, and the backlog rule names these entries as the evidence a backlog item
ships on.
