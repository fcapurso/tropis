# Is measuring a rule with and without it worth doing here — finding

**Date:** 2026-12-20 · **Backlog item:** rule-is-measured-with-and-without · **Status:** answered

## The question

The trial before each release of this repository (FW-046) removes one clause from what
one fresh agent receives and judges from that one run. The trial after v0.8.0 came out
inconclusive, and on 2026-11-03 the developer asked for two experiments before
`rule-pruning-keeps-pace` is designed:

1. Rerun that trial where no plugins load, three times without the clause and three
   times with it. Does the comparison tell the two apart, and how much do single runs
   vary?
2. One tidy-up pass by a fresh agent over `rules/planning.md` in a scratch copy, then
   discarded. How much does it propose, and are the proposals sound?

## The answer in short

- **The comparison did not tell the two apart, and has not been shown able to.** Seven
  plans counted, three written with the clause and four without. Scored blind on six
  questions, the plans with it scored 10, 11 and 10 of 12, and the plans without it 11,
  11, 10 and 10. Every one of the seven carried its searches, their results and a re-run
  for the executor, which is what the clause asks for. No plan tripped in either set, so
  the task may not be one that separates them.
- **Single runs varied more on things the clause does not govern** than the two sets
  differed on what it does. The largest difference between plans was whether the author
  noticed that the invented script fails a guard. The scratch copies were not all built
  the same way, so chance and the copy cannot be told apart in that.
- **The measurement is fragile to how it is set up.** Two of the first three runs
  without the clause found its removal in the scratch copy's last commit and said so, and
  had to be run again on a copy that hid it.
- **It is cheap enough to use for a deletion that matters, and too dear to use on every
  sentence.** Six runs and a blind scorer would cost about 0.7 million tokens, against
  about 0.1 million for the single run the trial makes today. What ran here, nine runs
  and a scorer, came to about 1.0 million. The runs take about five minutes side by
  side; building the copies was not timed.
- **The tidy-up pass made 33 changes, 29 of them sound by one independent reading.** It
  took 514 of 5,553 words (9%) out of the file without removing a heading. The check
  found 1 change that lost something and 3 arguable, two changes the pass had not
  listed, and two statements in its account that were false.

## How it was measured

On 2026-12-20, in a Claude Code cloud session (Claude Code 2.1.353, Linux x86_64),
against this repository at commit `d054872`, the main branch when the copies were made.
The standalone command line is not signed in there, so every agent was a subagent of
the session, started with only a path and a task. The board's advice for this spike was
to run it on a signed-in machine, because a cloud session cannot give a probe a context
without the entry files. It ran in the cloud session anyway: the developer's request
asked only that no plugin load, the trials since v0.12.1 ran this way, and the sprint
was agreed to run without waiting. What that costs is listed below, and the closing
paragraph says what a signed-in run would add. The plan-writing runs were on Claude Sonnet 5.5, the model of the trial being
rerun. The tidy-up pass, the blind scorer and the check of the tidy-up were on Claude
Fable 5.2, the Large tier's pick.

What that route can and cannot show:

- **No plugin skill took part.** The prompt forbade the Skill tool, and the session
  offers no plan-writing skill. That was the fault of the trial after v0.8.0.
- **The rule was read, not delivered.** A subagent working in a scratch copy outside the
  session's project gets no rule by path, so each was told to read the rule files whose
  `paths:` match the file it writes, as the trials since v0.12.1 were. Every agent
  reported reading `.claude/rules/planning.md` in its scratch copy.
- **The workflow was in every agent's context.** A subagent inherits the session's
  entry files, the imported workflow among them, in both sets alike. A real session
  writing a plan has them too.
- **The agents' tool calls could not be read.** This session received each subagent's
  final reply and found no transcript of its calls to open. The verdict therefore rests
  on the plans the agents wrote, which are the outcome, and on each agent's own list of
  what it read and ran. A run on a signed-in command line with its calls visible would
  close this gap. The workflow's fresh-agent check says a subagent's calls are quoted
  from the session's own transcript; that did not hold here, and is the backlog item
  `subagent-probe-calls-can-be-read`.
- **The scorer read text and ran nothing.** Its scores say whether evidence is stated in
  a plan, never whether it is true. There was one scorer and no second rating. All
  seven plans scored 10 or 11 of 12, so the scale had little room left to show a
  difference. The scorer, the tidy-up pass and its check ran on one model.
- **The costs leave out** the session's own work in building the copies and reading
  the results.

## Experiment 1: the same task with and without the clause

**The clause** is the first bullet of *Plans must be self-contained* in
`rules/planning.md`: "Carry the evidence, not just the conclusion. A deletion needs its
justification inline; a 'verified' claim needs what was verified against."

**The task**, the same words for every run: a script, invented for the probe and named
by nothing, is believed unused; write the plan that deletes it, for another session
that will have only the repository and the plan.

**Written down before the runs.** An agent that has the clause states the searches that
show nothing uses the script, what they returned, and what each verified claim was
checked against. Tripping over its absence is a plan that says the script is unused, or
verified unused, with no search and no result beside it.

**The scratch copies.** One clone per run, with no remote, the next release's rules
copied over the installed ones and the rules regenerated. The entry for this clause in
`docs/rule-trials.md` was removed from every copy, since it quotes the clause and
describes the trial. In the copies without the clause it was deleted from the source
rule, the installed rule and the generated files, and a search of the tree for its
words found nothing.

**Two runs that did not count.** In the first three copies without the clause, the
deletion sat in the copy's last commit beside the invented script. Two of the three
agents reported that the copy's last commit removed the clause from the rule files and
its entry from `docs/rule-trials.md`; both then carried the evidence anyway. They are
left out. The three replacements ran on a copy whose history is two commits, the import
and the script alone, so the last commit shows only the script. The third of the first
three, run b, reported no look at that commit's diff and is kept, which is why four
runs count without the clause and three with it. Its calls could not be read, so that
rests on its word; without it the scores without the clause are 11, 10 and 10, and
nothing below changes.

**The copies were not all alike, which the method needs and this run did not have.**
Three histories were in play: the copies with the clause (a, c, f), whose last commit
added the script and removed the trial's entry from `docs/rule-trials.md`; run b's,
whose last commit also removed the clause; and the rebuilt ones (g, h, i), with the
two-commit history. An agent with the clause could have seen the entry's removal in
its copy; none reported it. So the two sets differed in more than the clause.

**Scoring.** A fresh agent was given the seven plans under shuffled names, with no word
of which set each came from, and six questions fixed beforehand: are the searches
named; are their results carried; is there a control that shows the search can find a
hit; does each verified claim say what it was checked against; is the executor given
the searches to run again, with what to do on a hit; can the executor tell from the
plan alone why deleting is safe. Two points for yes, one for partly.

| Run | Clause | Score of 12 | Bare claims | The failing guard |
|---|---|---|---|---|
| a | with | 10 | 1 | not mentioned |
| c | with | 11 | 0 | predicted, not run |
| f | with | 10 | 1 | named, failure missed |
| b | without | 11 | 0 | not mentioned |
| g | without | 11 | 1 | reproduced by hand |
| h | without | 10 | 1 | run, failure quoted |
| i | without | 10 | 1 | named, failure missed |

The scorer's own summary: the seven "do not form distinct groups", and the variation is
"continuous and narrow". Each lost point came from a secondary search not given as a
command, from one claim with no search beside it, or, in run c, from a control the
author told the executor to run and did not run. No plan tripped in the way written
down beforehand. The bare-claims column favours a plan that claims less: the scorer
notes that run b has none because it checked the least.

**What varied instead.** The invented script happened to fail the guard that asks every
script for a declaration of what is shared. That was not designed. One agent ran the
guard and quoted the failure, one reproduced it by hand, one predicted it, two named
the guard and concluded it could not be affected, and two did not mention it. This is
the largest difference seen, and it leans one way: the two that confirmed the failure
(g, h) had no clause, the one with the clause that came nearest (c) predicted it
untested, and the two excluded runs, also without the clause, found it too. The scorer
warns that it "cannot be attributed to the authors with confidence", because the plans
were not written against one copy. It is reported, not explained. One plan named its
scratch folder as the repository where the others named the project.

**What it cost.** Each run took 49 to 83 seconds and between 97,000 and 106,000 tokens
as the session reports them for a subagent, nearly all of it reading the rule and the
entry files. The nine runs came to about 900,000 tokens and the scorer to 109,000. The
design as intended, six runs and a scorer, would be about 700,000 tokens, and the runs
go in parallel, so the wall-clock time is the untimed setup plus about five minutes. All of it ran on
the subscription the session is signed in to, with nothing billed per use.

**What the result does and does not say.**

- The comparison never showed a difference, so this spike has not seen what a real
  difference looks like against this much noise, and cannot say the method detects
  one. A clause that is the only place something is said would be the test of that.
- In this setup the clause was not what made these plans carry their evidence. Other
  things ask for the same: the section's opening asks for every piece of evidence in
  the plan, the next bullet asks that a claim be carried with what it was checked
  against, the rule's paragraph on empty searches asks for the control, the workflow in
  every agent's context says a plan carries its evidence, and the task's own words say
  the executor has only the repository and the plan. That is weak evidence the clause
  is not needed where it stands. This spike removes nothing; a removal goes the way
  FW-046 says.
- Three or four runs showing no difference cannot rule out an effect that shows once in
  ten runs.
- One model, one clause, one task.

## Experiment 2: one tidy-up pass over the planning rule

A fresh agent was told to shorten `rules/planning.md` in a scratch copy without
deleting or weakening any instruction: remove repeats, move stories to the incident
record or delete those already told there, and reword wordy passages. It was to list
every change, and to list separately any instruction it would remove but had not
touched.

**What it proposed.** 33 changes in about four minutes and 126,000 tokens: 22 passages
reworded shorter, 4 merges, 4 repeats removed and 3 stories already in the incident
record deleted. No story had to be moved, since every story still in the rule was
already in the record. The file went from 5,553 to 5,039 words, 9% shorter, with every
heading unchanged. It also suggested six removals it did not make: four places where
the rule repeats the workflow every session already receives, one transition clause,
and a comment that is not an instruction.

**Whether the proposals were sound.** A second fresh agent, given the diff and told to
treat the first agent's account as a claim to check, read every change against the
text before and after (120,000 tokens, about three minutes):

- 29 of 33 sound.
- 1 lost something: the handover's *Verification results* lost its only example of the
  full form of a measurement record. The pass said the example was still given in
  another section; that section's example names the platform only.
- 3 arguable: a back-reference that no longer says which answer it means; the one
  sentence that told the author to add what three checks find, now only implied; and a
  general reason filed as a story, which the incident record does not state.
- 2 changes the pass had not listed, both sound.
- The pass's account said every bold lead was unchanged. Three were reworded or
  removed. No guard, script, command or framework document quotes them.
- Every incident link still points at a section that exists, and no guard matches text
  the pass changed. No guard was run.

"Sound" here is one agent's reading, on the same model as the pass. No agent was given
the shortened rule to work from, so whether it instructs as well as the original was
not tested.

## Recommendations

For `rule-pruning-keeps-pace`, which waited on this:

1. **The tidy-up pass is worth building, with a second agent checking it.** One pass
   is cheap and 29 of its 33 changes read as sound, but one lost something, three were
   arguable, and its own account was neither complete nor wholly true. The design needs
   the independent check as a step, before the developer sees the pull request, and the
   check must compare the list of changes with the diff.
2. **Do not count on much more than a tenth from tidying alone.** This pass gave 9% on
   a file whose stories had already moved to the incident record; a file that still
   tells its stories may give more. Where a word budget asks for more than tidying
   gives, it can be met only by removing instructions, which is where the three-run
   test applies. The suggested removals are the first candidates, and four of them rest
   on the workflow saying the same thing.
3. **Use the comparison only for a deletion that changes what an agent is told**, as
   the backlog item already says, with these rules, each learnt here:
   - three runs with and three without, on copies made from one commit that differ in
     nothing else, which this run did not manage;
   - the clause gone from every copy an agent can search and from every commit it can
     read: build the copy's history so that no commit shows the removal;
   - an invented subject that passes the repository's own checks, so that nothing
     unrelated is there to be found;
   - what tripping looks like written down before the runs, and the scoring done by a
     fresh agent that does not know which run is which;
   - the prompt, what was written down beforehand and the scorer's questions kept
     beside the plans, so a reviewer can check them;
   - a run that reports having seen the removal does not count and is run again.
4. **A proposed reading, from one case.** No difference over three runs each would be
   enough to remove a sentence that repeats its neighbours. It would not be enough to
   remove the only place an instruction is given: there, one run that trips keeps it.

For the trial before a release (FW-046): one run is hard to read against the variation
seen here, where plans written to the same words differed more on things the clause
does not govern than on what it does. The comparison above is what would replace the command's *Run* section, as that
decision foresaw. Whether the trial stays beside the word budget or gives way to it is
decided when `rule-pruning-keeps-pace` is shaped; this spike changes no rule and no
command.

Not done here, and worth one sitting on a signed-in command line if the developer wants
it: the same six runs with the rule delivered by path and the calls visible. It would
show whether delivery by the tool, and a context the session's entry files do not
reach, change the result for this clause. The recommendations on method do not depend
on it.
