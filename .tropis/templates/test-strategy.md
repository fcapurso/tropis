<!-- The project's test strategy: what is tested where, when each level runs, and what
     blocks a merge. A session writing a plan reads it to name the test levels the
     change needs, and an agent reads it before writing a test. Setup drafted it from
     the pipeline stages the project fills, from `.tropis/templates/test-strategy.md`,
     and the developer confirmed it.

     Keep it true of today: a plan that adds, fills or empties a stage changes this page
     too. The level names are the ones the backlog board's coverage and the `covers`
     tags in tests use: keep them as they are, and say "Not used yet" in a level's row
     rather than deleting it. Replace every <placeholder>, and delete this comment once
     the page is filled. -->

# Test strategy

## Principles

- **Each boundary is tested once, in the cheapest place that can see it.** A rule the
  code applies by itself is a unit test; what the code sends to a service and how it
  reads the answer, compared with approved results, is an integration test; that a
  person can get through a journey on the deployed product is an end-to-end test. A
  level above repeats nothing a level below already proves.
- **Outside services are checked on a schedule, never blocking a merge.** Whether a
  service the product depends on still answers as the tests assume is watched by a
  scheduled workflow of the project's own, outside the pipeline, which alerts. A merge
  waits only on the project's own code: a test that blocks a merge talks to recorded
  answers or a local stand-in that costs nothing, never to the real service.
- **Nothing is retried.** A failing test is read and fixed: no runner, script or agent
  runs it again to get green, because a retry that passes hides the failure a person
  needed to see. A test that passes on a rerun with nothing changed is a defect, filed
  with both runs. A test that cannot be made deterministic is not written.
- **No test makes a paid call.**
- **A fixed defect gets a test at the lowest level that would have caught it**, written
  before the fix and seen to fail without it.
- **An item ships only with every acceptance criterion covered or explained.** Each
  criterion has a test whose `covers` tag names it, a passed check by hand in
  `docs/verification/`, or a reason under the item's `untested` saying why no level
  tests it. The pipeline refuses a pull request that ships an item otherwise. Items
  shipped before the first `covers` tag are legacy and are not refused.
- **A check by hand goes stale when its screen changes, and the release repeats it.**
  A passed check names the screens it looked at; once a file behind one of them (the
  screen's `sources` in `docs/playbooks/test-coverage.yaml`) changes, the check no
  longer covers its criterion, and `/release` puts its steps into the check on
  staging. <Say here if this project tunes that: every screen re-checked at each
  release, or screenshots compared in the end-to-end stage instead of by hand.
  `/release` reads this line.>

## Test levels

| Level | What it proves | When it runs | Blocks a merge | Where its tests live |
|---|---|---|---|---|
| `sanity` | <The code builds and passes its static checks: lint, types, formatting.> | <The pipeline's sanity stage, `pipeline/sanity.sh`, on each pull request that changes code.> | Yes | <The linter's and compiler's configuration.> |
| `unit` | <Each module's own behaviour, in-process, with no outside service.> | <The unit stage, `pipeline/unit.sh`, on each pull request that changes code.> | Yes | <Beside the module each tests.> |
| `integration` | <That what the code sends to each outside service, and makes of its answers, matches approved results, against recorded answers or a local stand-in such as a database in a container.> | <The integration stage, `pipeline/integration.sh`.> | Yes | <One top-level folder named for the kind.> |
| `end-to-end` | <That a person's journey works on the deployed product.> | <The end-to-end stage, `pipeline/end-to-end.sh`, against the environment it deploys to.> | Yes | <One top-level folder.> |
| `by hand` | How a screen looks and reads, which only a person can judge. | Once for each change with a screen, through `/manual-check`, and again at release once its screen has changed. | Yes: a change with a screen merges only on a recorded pass | `docs/verification/` |

A level with no stage script says "Not used yet" in each cell, and why.

## Which levels a change needs

| Change | Levels |
|---|---|
| A rule or calculation the code applies by itself | `unit` |
| Code that talks to a service outside it: an API, a database, a queue | `unit` for the code's own side, `integration` for what it sends and makes of the answers, against recorded answers or a local stand-in; the real service is watched on a schedule, outside these levels |
| A screen, or a journey a person takes through the product | `unit` for the logic behind it, `end-to-end` for the journey, `by hand` for how it looks |
| A change to how the code is built, linted or typed | `sanity` |
| A fixed defect | the lowest of `sanity`, `unit`, `integration` or `end-to-end` that would have caught it |
| Prose only | none |

<Add a row for each kind of change this project makes often, such as a database
migration or a new report, and the levels it needs.>

## Where tests and test data live

<Where each level's tests are, how a test's file is named, where fixtures and other test
data live, and how a test gets the accounts or services it needs without a secret in the
repository.>

## What is deliberately not covered

<What no level tests, and why: a platform behaviour the project cannot reproduce, a
service with no test account, a path too costly to run on every change. Each entry says
what would catch a failure there instead, or that nothing would.>
