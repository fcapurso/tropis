# Test strategy

What is tested where in Tropis, when each level runs, and what blocks a merge. A session
writing a plan reads it to name the test levels the change needs, and an agent reads it
before writing a test. Keep it true of today: a plan that adds, fills or empties a stage
changes this page too. The level names are the ones the backlog board's coverage and the
`covers` tags in tests use.

## Principles

- **Each boundary is tested once, in the cheapest place that can see it.** A rule a
  script applies by itself is a unit test; what a script does to a real git repository
  or a real project is an integration test; a release taken by a real project is the
  end-to-end test. A level above repeats nothing a level below already proves.
- **Outside services are checked on a schedule, never blocking a merge.** A test that
  blocks a merge talks to a local repository or a fixture, never to GitHub or another
  real service.
- **Nothing is retried.** A failing test is read and fixed: no runner, script or agent
  runs it again to get green. A test that passes on a rerun with nothing changed is a
  defect, filed with both runs. A test that cannot be made deterministic is not written.
- **No test makes a paid call.**
- **A fixed defect gets a test at the lowest level that would have caught it**, written
  before the fix and seen to fail without it.
- **A rule, framework document or command is checked by a fresh agent before it
  merges**, as the workflow's doc closeout says, because no automated level can tell
  whether an agent follows it. The check's outcome goes in the commit body.
- **An item ships only with every acceptance criterion covered or explained.** Each
  criterion has a test whose `covers` tag names it, a passed check by hand in
  `docs/verification/`, or a reason under the item's `untested` saying why no level
  tests it. The pipeline refuses a pull request that ships an item otherwise. Items
  shipped before the first `covers` tag are legacy and are not refused.
- **A new release reads what every earlier one left in a project.** An update moves each
  file whose shape changed, however many releases it skips, and each such move has a
  test in `guards/take-version.test.js` that starts from the old shape.

## Test levels

| Level | What it proves | When it runs | Blocks a merge | Where its tests live |
|---|---|---|---|---|
| `sanity` | Not used yet. Tropis has no linter or type checker: the guards check what would hurt, such as a file that does not parse or a document naming a file that does not exist. | Not used yet. | Not used yet. | Not used yet. |
| `unit` | Each guard's own claims about the source, run by the self-check against the export of HEAD (the framework repository's own guards) or against a clean project it composes (every other guard). | The unit stage, `pipeline/unit.sh`, on each pull request that changes code. | Yes | `guards/`, one file per script or concern |
| `integration` | That a script does the right thing to a real git repository or a real project: taking a version, updating, the merge token, the sprint, the board hooks. Tagged for what they prove, not where they run. | Inside the unit stage, in the same run as the unit guards. | Yes | `guards/`, beside the unit guards |
| `end-to-end` | That a release candidate installs into this repository and passes its own checks there, as an adopter's update will. | Once per release candidate, through `/release`, in `.github/workflows/try-candidate.yml`. | Blocks a release, not a merge | `.github/workflows/try-candidate.yml` |
| `by hand` | How a page looks and reads (the backlog board, the user docs), which only a person can judge. | Once for each change with a screen, through `/manual-check`. | Yes: a change with a screen merges only on a recorded pass | `docs/verification/` |

The unit stage's line and branch report, `coverage/unit/lcov.info`, covers `scripts/` and
counts the scripts the guards start as child processes, as well as the ones they load
(FW-134). A low figure there points at a script no guard runs.

## Which levels a change needs

| Change | Levels |
|---|---|
| A rule or calculation a script applies by itself | `unit` |
| A script that writes to a git repository or a project | `unit` for its own logic, `integration` for what it does to the repository |
| What an update or a version take does to a project | `integration`, and the candidate try (`end-to-end`) before the release |
| A rule, framework document or command | the fresh-agent check, recorded in the commit body; `unit` only where a guard checks its text |
| A generated page (the backlog board, the user docs) | `unit` for its data, `by hand` for how it looks |
| A change to a shipped workflow | `unit` for its text; it runs for real only on GitHub (below) |
| A fixed defect | the lowest of `unit`, `integration` or `end-to-end` that would have caught it |
| Prose only | none |

## Where tests and test data live

Guards are in `guards/`, named after the script or concern each checks, and say their
level on their first line. Fixtures are in `fixtures/`: a clean base project, and one
folder per defect a guard must catch. A guard that needs a repository makes one in a
temporary folder, with a bare repository standing in for `origin`. No test needs a
secret or an account.

## Data kept between versions

- **Keeps data between versions:** no. Tropis runs nowhere and holds no data of its own.
  What it leaves in a project is files in that project's own repository, which an update
  brings to the new shape.

## What is deliberately not covered

- **Whether an agent follows a rule.** Only the fresh-agent check, and the rule trials
  before a release, try it. Nothing automated would catch a rule an agent ignores.
- **Whether a plain-English request reaches the right command.** The trigger probe tries
  it before a release, on the developer's own signed-in Claude Code; nothing runs it on
  a pull request.
- **An update from every earlier release.** The candidate try takes the release over the
  one installed here only. A project that skips several is covered by the tests of each
  move, and would otherwise find a fault in its own update, on a branch, before merging.
- **Hosts other than GitHub.** Nothing runs against GitLab or another host. A project on
  one finds a fault by using it.
- **Adopters' own pipelines.** Tropis tests only a clean project it composes; each
  adopter's checks cover its own.
- **The shipped GitHub workflows as they run.** Guards check their text; how they
  behave on GitHub's runners shows only on this repository's own pull requests and
  releases.
