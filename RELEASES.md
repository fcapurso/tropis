# Releases

What changed in each release, for the people who set up and run projects with this
framework — not for whoever wrote it. `/release` drafts the next section and moves it
under its version heading; the release job tags the commit that carries it.

A release is breaking when a project taking it must act by hand: a file in `.claude/`
or `.framework/` moved, renamed or removed; a command removed or renamed; a hook entry
in `settings.json` changed; a block the project fills in changed shape; a rule's
`paths:` header changed so the project's own paths need revisiting; the
pipeline's stages changed order or the deploy gate decides differently; or a new check
fails until the project changes something only a person can change.

For the full development history, see the git log.

---

## [Unreleased]

### What to do by hand

- **In a public repository, stop requiring the status `saved secrets`.** Skip this if your
  repository is private or you never required it. GitHub blocks the check there, so the status
  never appears and holds every merge. The update takes the workflow out if
  `.tropis/project.json` says `"public": true`. If your repository is public and that file does
  not say so, add it and run `node .tropis/scripts/saved-secrets.mjs remove`.
- **Let the job that publishes your documentation read the repository.** Skip this step if no
  workflow of yours calls `tropis-docs.yml`, or if neither the job that does nor the top of its
  workflow lists `permissions:`. Otherwise make sure the job's list, or the workflow's where the
  job has none, includes `contents: read` or `contents: write`. Without either, GitHub does not
  start your promote pipeline at all: nothing is tagged or deployed.

### What you can now do

- **Open a pull request in a public repository without a failed run.** The check for saved secrets
  works only in a private repository, so a public project no longer gets its workflow. To do
  without the check in a private one, or when you go public, run
  `node .tropis/scripts/saved-secrets.mjs remove`.
- **Publish your documentation without giving its packages your upload's rights.** The workflow now
  builds the pages in a job that can only read your repository and has none of your secrets, and a
  second job runs your `pipeline/docs/publish.sh` on the result. Your script stays as it is. The new
  form ran on GitHub in a trial that uploaded nothing, so read your first release's run.

### Smaller corrections

- **The check before an update gives the same answer on a busy machine.** With git 2.47 or later,
  it could say not now for a safe release, when a document of yours names something the release
  removes. When it cannot tell such a line from a fault of the release, its report now says why.
- The test tools Tropis installs in `.tropis/` are updated. Taking this release clears the
  security alerts, one of them high, that the versions before raised on your repository for
  `.tropis/package-lock.json`. You have nothing to do by hand.
- **Merging no longer repeats the tests that just passed.** Right after a merge, the main branch
  could run tests of every kind again, and every end-to-end test even for a change of
  documentation alone, because GitHub could not yet say what became of the run that closing the
  pull request starts. It now finds the run that passed before that one. When it finds none, every
  test still runs, and the run's summary names the run that could not be read.

## [0.23.0] — 2027-01-01

This release gives you more say over what your pipeline runs, what your workflows upload and
which branches can reach your deploy's secrets. Most projects have nothing to do by hand: the
one step below is for a project whose own tests read the workflow files Tropis ships.

### What to do by hand

**1. Correct a test of your own that names an action's version.** Skip this step if no test or
script of yours reads the workflow files Tropis ships. Those files now say, for example,
`actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` where they said
`actions/checkout@v7`, so a test that looks for `@v7` there fails after the update. Have it look
for the action's name only, since the commit changes with releases of Tropis.

### What you can now do

- **Know that the pipeline's actions change only when you take a release.** The workflows Tropis
  ships name each outside action by an exact commit, because whoever owns an action can move a
  version tag such as `v7` to other code; we look for newer versions before each release.
- **Approve each upload in your own workflows once.** A new step that uploads files, in a
  workflow you wrote, holds the merge until you approve it with a reason in
  `.tropis/project.json`; the update records the uploads you have today, so nothing fails, and
  lists them for you to look at.
- **Keep your deploy's secrets where only the main branch reaches them.** On GitHub, you can name
  a GitHub environment for the job that deploys the main branch, the one that deploys to staging,
  or both; without a name nothing changes.

The section *The pipeline* in the current operator guide,
`.tropis/templates/operator-guide.md`, says how to approve an upload, what that check cannot
see, and how to move a deploy's secrets without any deploy losing one. A private repository
needs a paid GitHub plan for those environments, and no project's deploy has run in one yet, so
read your first one.

Your own workflows are not changed. If you keep a copy of the pipeline in
`.github/workflows/project-pipeline.yml`, it still names versions: to get the same, take the
commit and version of each action from `.github/workflows/tropis-pipeline.yml`.

Tried on this repository: v0.23.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.22.0] — 2026-12-31

This release keeps passwords, keys and sign-ins out of the places a project shares: its
commits, its pipeline's logs, and the test evidence it uploads. Most of it works as soon as
you update, and the steps below are for projects whose tests sign in, whose tests take
pictures, or that have workflows of their own. The new checks have automated tests but have
not yet run in a real project's pipeline on GitHub, so read the first runs after you update.

### What to do by hand

**1. Keep what your tests type into password fields out of what they leave.** Skip this step
if your end-to-end and integration stages leave nothing in `end-to-end-evidence/` or
`integration-evidence/`, or no test of theirs types a password or a code. From this release a
stage fails, and uploads nothing, when a file it leaves there shows such a value. Playwright's
HTML report does, also for a test that passed, and so does the page report it writes when a
test fails.

- Do this in the change that takes this release. *The pipeline* in
  `.tropis/templates/operator-guide.md` has a short function for your tests and a command for
  your stage's script.
- Or leave only screenshots and a list of results in those folders.
- A made-up password that says so, such as `wrong-password-1`, does not fail the stage.

**2. Decide whether to keep browser traces.** Skip this step if those stages leave no trace,
network recording (HAR), saved sign-ins, or HTML report with a trace inside. From this release
these are left out of what a run uploads, and the run names them, because they hold what your
tests typed and the cookies the browser sent.

- To go without them, do nothing.
- To still get the HTML report, set Playwright's `trace` to `'off'` where the pipeline runs it.
- To keep them, have your end-to-end script clean them first, and add
  `"evidence": { "recordings": true }` to `.tropis/project.json`. They are then searched like
  any other file, and a secret left in one fails the stage. *The pipeline* in
  `.tropis/templates/operator-guide.md` says what to clean.

**3. Check which of your secrets are not passwords.** The value of every secret is now searched
for in test evidence and removed from logs, apart from those marked as not a password. The
update marks the names that end in `_EMAIL`, `_USER` and `_HOST`, as `notPasswords` under
`evidence` in `.tropis/project.json`.

- Take an ending out if a password of yours has it.
- Add the name of any other secret whose value is normal in a report, such as a site's
  address. Otherwise a report that holds the value fails its stage.

**4. Have your tests' pictures cover secrets, then turn the picture rule on.** Skip this step
if no stage leaves pictures, videos or PDFs in `end-to-end-evidence/` or
`integration-evidence/`. No search can read a picture, so until you do this each run warns when
it keeps one. The rule is meant to be on in every project, and a new one starts with it on.

- First do step 3: every secret not marked there is covered in every picture, and one shorter
  than six characters stops all pictures.
- Have a helper in your tests take the pictures, covering secrets and listing each picture, and
  set Playwright's `screenshot` to `'off'`. Tropis ships no helper: *The pipeline* in
  `.tropis/templates/operator-guide.md` says what it must do and what it writes.
- Then add `"onlyListedPictures": true` under `evidence` in `.tropis/project.json`. From then on
  a picture the helper did not list is left out, and so are videos and PDFs, apart from those
  you name there.

**5. Bring your own copy of the pipeline up to date.** Skip this step if your
`.github/workflows/pipeline.yml` calls `tropis-pipeline.yml` and you keep no `project-` copy of
another Tropis workflow. Your copy searches the evidence too, but its uploads do not wait for
the answer. Copy each of these from the same job of the `tropis-` workflow:

- `id: stage` on the step that runs each stage, and the marked block around `TROPIS_SECRETS`,
  its two marker lines included. Without `TROPIS_SECRETS` no secret's value is searched for,
  and the run warns.
- The condition `steps.stage.outputs.evidence == 'checked'` on each upload of `coverage/`,
  `integration-evidence/` and `end-to-end-evidence/`, beside the one it has.
- The step that runs `pipeline.mjs install`.
- The step called `clean` that ends each job, if you run jobs on a machine of your own.

**6. Name the secrets in workflows that are all your own.** Skip this step if none of them
passes `toJSON(secrets)` to a job that runs a script under `pipeline/`. Do it when you add the
list of secrets, `pipeline/secrets.txt`, which the update offers to draft with you: once the
list exists, the checks fail for such a job, naming it.

- In each step that runs `pipeline.mjs run`, copy the marked block around `TROPIS_SECRETS` from
  the same step of the `tropis-` workflow. Then run
  `node .tropis/scripts/stage-secrets.mjs write`, which fills the blocks from your list, those
  in step 5's copies included.
- In any other step, such as a deploy, replace `toJSON(secrets)` with each secret it needs, as
  in `DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}`. Name what `pipeline/install.sh` needs in the
  first step that runs one of your scripts.

**7. Let the check for saved secrets hold your merges.** Skip this step in a public repository,
where the check compares nothing, and where your main branch has a merge queue. The update adds
the workflow `.github/workflows/tropis-saved-secrets.yml`, which starts by itself and costs
about one billed minute for each push to a pull request. It also records what starts it in
`.github/workflow-triggers.yaml`, or prints the entry for you to add if it could not.

- Merge the update. Then open a pull request, or push to one, and wait until it shows the status
  `saved secrets`.
- Only then add `saved secrets` to the required checks of your main branch, in its ruleset on
  GitHub. Required sooner, it holds every open pull request that has had no push since the
  update.
- To do without the check, delete the workflow and its entry. Later updates leave it out.

### What you can now do

- **Catch a password before it leaves your computer.** In a session with Tropis's hooks, a
  commit that adds a value from one of your ignored `.env` files, or a recognisable key, is
  refused, and one that gives a text to something named password, secret or token asks you first.
- **Stop a pasted key before it reaches your main branch.** On GitHub, a pull request whose
  commits add a recognisable key or token, such as an AWS or GitHub one, can no longer merge,
  and you allow a made-up one in a test with a reason.
- **Stop one of your saved passwords too.** In a private repository on GitHub, each pull request
  is compared with the secrets you saved there, so an ordinary password is found as well.
- **Share test evidence without giving away a password.** What a stage leaves for you to look at,
  and its coverage report, is searched for secrets, cookies, sign-in headers and typed passwords
  before it is uploaded.
- **Keep only pictures in which secrets were covered.** With the picture rule on, a run uploads a
  picture only when the helper that took it listed it, and names what it left out.
- **Share a failed run's log.** Your secrets, cookies, sign-in headers, tokens and typed
  passwords are replaced with `[removed]` in what your pipeline's scripts print, in annotations
  and in the run's summary.
- **Give each pipeline script only the secrets it needs.** The update drafts the list
  `pipeline/secrets.txt` from your scripts and writes it with your yes; until you have it your
  pipeline works as before, and each run warns.
- **Keep production's secrets out of a pull request's build.** Mark a secret `production-only` in
  that list, and the checks fail if the list would give it to one.
- **Install packages without your scripts' secrets.** `pipeline/install.sh` now runs in a step of
  its own, which receives only what the list names for `install`.
- **Protect the tests in your own workflows the same way.** Start them with
  `pipeline.mjs run-own`, and their log is cleaned and their evidence searched before the upload.
- **Leave nothing on a runner of your own.** Each job now ends by deleting what it left in the
  project's folder, and what you name in `pipeline/clean.txt` elsewhere on that machine.
- **Keep test output and `.env` files out of commits.** Your `.gitignore` gains the evidence
  folders, `test-results/`, `.auth/` and `.env` files, apart from `.env.example`; to keep another
  one in git, add a line such as `!.env.sample` at the end.

The section *The pipeline* in the current operator guide,
`.tropis/templates/operator-guide.md`, says how each of these works and what it cannot find.

### Smaller corrections

- The hooks that read a commit now also see one that follows a blank line or a command in
  brackets.
- A process that a pipeline script leaves running can no longer print to the log: give it a file
  for its output.

Tried on this repository: v0.22.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.21.0] — 2026-12-24

This release makes end-to-end testing faster: a pull request can run only the tests its
change can reach, your main branch runs the rest, and a release waits for them. Fixing a
single test also takes less waiting. The new end-to-end features have automated tests but
have not yet run in a real project's pipeline on GitHub, so watch the first runs after you
turn them on.

### What to do by hand

**1. Let the one-test run label a pull request.** Skip this step if you have no
`.github/workflows/one-test.yml`. The run now labels the pull request, so that closing it
removes the environment the run created.

- In that file, under `permissions`, change `pull-requests: read` to `pull-requests: write`.
- Until you do, a run on a pull request that has no environment yet fails, naming the
  permission. Runs on an environment that already exists go on as before.

**2. Stop your end-to-end stage insisting on the latest commit.** Skip this step unless you
use the one-test run, have a `pipeline/end-to-end-tests.txt`, and `pipeline/end-to-end.sh`
checks that the environment runs the branch's latest commit.

- Take that check out. The one-test run now leaves the environment a commit behind when only
  tests, prose or framework files changed, and the check would fail it.

**3. Let your release read the main branch's test runs.** Skip this step unless you release
versions and keep, or are about to add, `pipeline/end-to-end-reach.txt`, the new list
described below. A release then waits for the end-to-end tests your main branch still has to
run, and is refused when it cannot ask.

- If you deploy to staging, open `.github/workflows/staging.yml` and add `actions: read`,
  `checks: read` and `pull-requests: read` under `permissions`, beside `contents: write`.
- If you do not, open your own promote workflow. Give the job that runs
  `pipeline.mjs promote check` those three permissions, beside the ones it has, and give
  that step `GH_TOKEN: ${{ github.token }}` under `env`. If the job lists no permissions
  yet, also add `contents: write` and any other it uses: once a job lists one, it has only
  those it lists.
- If your repository is not on GitHub, do not add the list: the main branch's runs cannot be
  read there, so every release would be refused.

### What you can now do

- **Run only the end-to-end tests a change can reach.** List in
  `pipeline/end-to-end-reach.txt` which tests each part of your project affects, and a pull
  request runs those while your main branch runs the others after the merge; if your pull
  requests have environments, that means paying for one more, `end-to-end-main`.
- **Never release past a failing end-to-end test.** If you keep that list, a release is
  refused while a test your main branch still has to pass has failed or not finished, and
  nothing overrides it: you fix the test or remove it.
- **See which end-to-end tests failed without opening a log.** Once your end-to-end stage
  writes the failed tests to the file `TROPIS_FAILED_TESTS` names, the run's summary and
  `/next` name them.
- **Fix one end-to-end test with less waiting.** The one-test run now works on a draft
  straight away, and skips the deploy when only tests, prose or framework files changed since
  the last one, if your tests are listed in `pipeline/end-to-end-tests.txt`.
- **See what a one-test run saw.** It keeps the screenshots and logs your end-to-end stage
  writes to `end-to-end-evidence/` for 7 days, linked from its summary; they count against
  your Actions storage.
- **Get a mistyped test name back at once.** The one-test run refuses a file that does not
  exist before it deploys anything, and a title that matches no test once you add the short
  script `pipeline/end-to-end-list.sh`.
- **Get your better ideas into Tropis.** When you keep your own version of something because
  it is better, the agent recommends proposing it to Tropis, and does so only on your yes.
  Your next update asks this once about features you declined or took in part before.
- **Count the tests you keep in a hidden folder.** Name a folder that starts with a dot in
  `.tropis/project.json`, as in `"tagFolders": [".checks"]`, and the `covers` tags of its
  tests count, on the board and when an item ships.

The section *The pipeline* in the current operator guide,
`.tropis/templates/operator-guide.md`, shows how to set up each of the end-to-end features.

Tried on this repository: v0.21.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.20.0] — 2026-12-23

This release is mostly about the documentation you publish for your product's users: it can
now be in several languages, be found by search engines, and read the way you want whichever
agent writes it. It also makes sure that everything you ask an agent to build is on your
backlog first, and helps you bring your project's own guide to Tropis up to date.

### What to do by hand

**1. Before updating, rename a rule of your own called `user-docs`.** This release ships a
rule of that name, and the update stops half way when it finds yours. Skip this step if you
have no file `.claude/rules/user-docs.md`.

- Rename the file, to `.claude/rules/docs-style.md` for example, and commit. Then update.
- After updating, move its text, without the header, into a new file
  `.claude/rule-additions/user-docs.md`. Add the paths its header named to `user-docs` in
  `.claude/rule-areas.json`.
- Delete the renamed file and run `npm --prefix .tropis run rules`.

**2. Before updating, check the folder names in `docs/user/`.** A folder directly in it that
is named for a language code, such as `it`, `hr` or `nl-NL`, is now read as a translation of
your whole manual, and the framework checks fail until it holds every page. If it is
something else, such as pages for your IT or HR team, rename it and correct the links to it.
If it is a translation, add the pages it lacks. Skip this step if you have no such folder.

**3. Say what your open pull requests are for.** Once this release is on your main branch,
the pipeline refuses a pull request that changes more than prose and names no backlog item.
The update's own pull request needs nothing.

- For each other pull request still open, add a line to its description: `Implements: <id>`
  with the id of its backlog item, or `No backlog item: <why>` where it has none.
- If its run has already failed on this, start it again with
  `gh run rerun <run id> --failed`.
- From now on, do the same for a pull request that no agent wrote, such as one from
  Dependabot or from GitHub's *Revert* button.

### What you can now do

- **Publish your manual in several languages, on one site.** Put the translated pages in a
  folder such as `docs/user/nl-NL/`, and readers can switch language on any page.
- **Know when a translation is missing or out of date.** A pull request that leaves a page
  out of one language fails its checks, and `/release` lists the translations older than
  their page before it drafts anything.
- **Have your manual found by search.** Search engines are pointed to the newest version of
  each page, and `node .tropis/scripts/user-docs.mjs check` names the pages, pictures and
  links that say too little. If you already have documentation, the update adds one backlog
  item to review it.
- **Say once how your documentation should read.** Every agent that writes it now gets a short
  set of guidelines followed by your own style, which `/update` offers to write with you.
- **Trust that work you ask for is on the backlog.** An agent asked for a fix first writes its
  backlog item, with what must be true when it is done, without asking you again.
- **Bring your guide to Tropis up to date.** `/update` now shows what the current guide says
  that your `.tropis/README.md` does not, and adds the sections you choose while keeping what
  you wrote. Expect a long list the first time.

### Smaller corrections

- The check before an update no longer says "not now" only because one of your documents
  names a file the release removes: it lists the line, and the update proposes a correction.
- The user documentation builds and previews where the computer's temporary folder is reached
  through a link, as on a Mac. Every link between pages could be reported as dead there.
- On an older version of your documentation, the link to the newest version now works when
  clicked, and no longer covers the menu's close button on a phone.
- A documentation description that contains quotes is no longer cut off at the first one.
- Tropis's scripts now work when started through a linked folder, where some did nothing and
  reported success.
- The rule for keeping the backlog is shorter, and asks for the same things.

Tried on this repository: v0.20.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.19.0] — 2026-12-22

This release makes updates land well, also when you skip several versions: `/update` now
offers every optional part of Tropis you have not decided on, and lists your own documents
that a release left out of date. It also makes the version you check on staging the very one
you ship, and has you prove that a new version reads the data older ones stored. Set aside
some time for the first update: it can ask about up to 17 optional features. It keeps each
answer you give and does not ask again.

### What to do by hand

**1. Go on past "not now" when it names only these two checks.** The check `/update` runs
first can advise against this release over something the update itself settles. One is *the
data each released version stored*, which step 2 answers. The other is *framework integrity
references no file that does not exist*, when your entry file names a file a release removed:
the update lists that line and proposes its correction. When nothing else is listed as
failing, choose to update anyway.

**2. Say whether your product keeps data between versions.** If your project has
`docs/playbooks/test-strategy.md` and has released a version, the framework checks fail
until that page answers. Skip this step if you have no such page.

- Copy the section *Data kept between versions* from `.tropis/templates/test-strategy.md`
  into the page, before *What is deliberately not covered*.
- If an upgraded installation starts with nothing from the version before, keep only the
  section's first line, answering no and why. You are done.
- Otherwise answer yes and fill all four lines. For each version already released, commit a
  sample of the data it stored in the folder you named, called after the version, such as
  `v1.2.0.json`, or name the version on the last line with why its sample can no longer be
  made.
- Copy the principle *A new version reads what every released version stored* and the table
  row *A change to what the product stores* from the template too, and write the unit test
  they ask for, which reads every sample with the current code.
- Run `node .tropis/scripts/stored-data.mjs` to see what is still missing.

**3. If you deploy to staging, finish or drop a release that is under way.** You deploy to
staging when `pipeline/staging/` holds your scripts; otherwise skip this step and the next
three. This release changes how a version goes from the check on staging to production, so
take it between two releases of yours. `/release` drafts again one that is caught half way.

**4. If you deploy to staging, let the staging workflow tag what it deploys.** It now takes
the version and pushes a candidate tag such as `v1.5.0-rc.1`, so your caller must pass the
one and allow the other. Copy `.tropis/templates/staging-caller.yml` over
`.github/workflows/staging.yml` and put back what you had changed. Beside `contents: write`,
add any other permission your deploy needs, because naming one takes away the rest. In
`.claude/commands/release.md`, add `-f version=<version>` to the staging trigger.

**5. If you deploy to staging, have your promote pipeline tag the commit you checked.** The
release is now the last candidate's own commit, so the pipeline takes the commit and the
version, and no staged commit. Change it to do this, in order:

- Start on the main branch, checked out with its whole history and tags.
- Run `node .tropis/scripts/pipeline.mjs promote check <commit> --version <X.Y.Z> --message <file>`
  in place of its `promote check` command, whose `--staged` and `--allow` are refused now.
- Check out `<commit>`, run your full suite on it, and tag it with
  `git tag -a v<X.Y.Z> <commit> -F <file>`. The rest stays as it was.
- In `.claude/commands/release.md`, have the promote trigger pass `<commit>` and `<version>`.

**6. If you deploy to staging, show the candidate there.** `pipeline/staging/deploy.sh` now
receives `TROPIS_STAGING_VERSION`, such as `1.5.0-rc.2`. Where your product shows its
version, have that script put this one there, so whoever checks staging sees which candidate
it is: the version files at that commit already say `1.5.0`.

### What you can now do

- **Decide on each optional feature once, whichever release brought it.** `/update` says
  what your project already has that does the same job, and you take the feature, blend it
  with your own practice, decline it, or propose your practice to Tropis.
- **Take a release without your documents falling behind it.** `/update` lists each line of
  your entry files, README, operator guide and `docs/` that still names something the release
  removed, and proposes a correction for each.
- **Ship exactly what you checked.** The version and its notes go in before staging, and
  production gets the very commit you checked there.
- **See which candidate staging runs, and what is waiting.** Each deploy to staging is a
  numbered candidate, and `/next` tells you when a version is on staging and not released yet.
- **Trust an upgrade from any earlier version, not only the last one.** `/release` saves a
  sample of what each version stores, and the checks fail for a released version that left
  none.

Tried on this repository: v0.19.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.18.0] — 2026-12-22

This release has every backlog item reviewed by an agent that saw none of the work, makes
agents cheaper to run, and shows you on one page what is tested and what is not. An item
can no longer ship with an acceptance criterion that nothing proves and nobody explained.

### What to do by hand

**1. Back or explain each acceptance criterion before you ship your next item.** Once your
project has a test with a covers tag, the pipeline refuses a pull request that moves an
item to shipped, items already building included, while one of its criteria has no test
naming it, no passed check by hand and no stated reason. Commit the item's move to
shipped, run `node .tropis/scripts/criteria-covered.mjs check`, and for each criterion it
names do one of three things: tag a test, record a check with `/manual-check`, or write
the reason in the item in `feature-catalog.yaml`, under `untested`, as the criterion's
number and one line, such as `3: Only the release notes say it.`

**2. Check the plan of any item already building.** The framework checks now hold a
building item's plan to the whole plan check, also when it has no `## Repositories`
heading. Run `node .tropis/scripts/dispatch.mjs --check <plan>` on it and fix what it
names. A plan with its handover report written is not checked, so skip those.

**3. Remove any call of yours to two options that are gone.** `dispatch.mjs --models` and
`dispatch.mjs --subscriptions` now print the usage and fail, because Tropis no longer
keeps a list of models. Search your own scripts, prompts and `AGENTS.md` for them and
take them out; if you find none, there is nothing to do.

**4. Optional: delete your subscriptions record.** Nothing reads it any more. Delete
`tropis/subscriptions.txt` in your repository's `.git/` folder, where you have it, and the
`TROPIS_SUBSCRIPTIONS` variable in a cloud environment's settings. Coming from before
0.17.0, skip that release's step 3, which records it.

**5. Optional: say which files are behind each screen, so checks by hand can go stale.** In
`docs/playbooks/test-coverage.yaml`, give each screen a `sources` list of the paths behind
it; until a screen lists them, no check of it goes stale. If your project re-checks every
screen at each release, or compares screenshots in its end-to-end stage instead, say so
under Principles in `docs/playbooks/test-strategy.md`, which `/release` reads.

### What you can now do

- **Ship items with fewer defects left in them.** The session that plans an item now builds
  it, and a fresh agent that has seen none of the work reviews it before it merges, which
  left fewer defects than handing the build to another agent when we compared the two on
  the same tasks, and took longer.
- **Spend less on agents.** Each one starts on the Claude Code model that fits its work,
  `opus` by default, `sonnet` or `haiku` for simpler work, and never on `fable` unless you
  name it for an item.
- **See everything about testing on one page.** `npm --prefix .tropis run testing` builds a
  local page with each acceptance criterion and what covers it, the trend over time, code
  coverage per file and your latest checks by hand.
- **Tell new gaps from old ones.** Items shipped before your tests could name criteria no
  longer count as gaps, on the board and on the testing page.
- **Trust that what ships is proven.** The pipeline refuses an item with an unproven,
  unexplained criterion, and a criterion you chose not to test shows with its reason
  instead of as a gap.
- **Know when a check by hand is out of date.** A passed check stops counting once a file
  behind its screen changes, and `/release` repeats its steps in the check on staging.
- **Have every plan checked before work starts.** One command,
  `node .tropis/scripts/dispatch.mjs --check <plan>`, names everything wrong with a plan at
  once.

### Smaller corrections

- Sharing your documentation's bare address now shows the same title, description and
  picture as its home page; if your publish script patches that page, remove the patch.
- Where your main branch does not require checks, agents now claim an item by pushing
  straight to it, instead of working out a pull request route that is not for them.
- A trial of a changed rule or command run by a subagent now records what that agent
  actually ran, not its own account of it.

Tried on this repository: v0.18.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.17.0] — 2026-12-20

This release makes every session lighter to start and cheaper to run. Tropis now
supports Claude Code only, agents run on a model chosen for the work from the models
your subscriptions include, the workflow every session reads is shorter, and the backlog
board is one page that shows which tests cover each acceptance criterion.

### What to do by hand

**1. Move to Claude Code if you still work in Cursor.** Tropis now generates its rules
for Claude Code alone, and taking this release deletes the rule files it generated under
`.cursor/rules/` (and the folder, when that empties it); a rule you wrote there yourself
stays. Commit the deletion with the update, and open the project in Claude Code from
then on.

**2. Restart a sprint's remaining team members if a sprint is under way.** The sprint's
command-line launcher is gone: `sprint.mjs launch`, `run` and `watch` are no longer
commands, and `start` no longer takes the ways `claude` and `cursor`. A sprint started
before the update still reads; start each team member not yet finished as a session
(`--way session`) or deliver it in the sprint session itself (`--way here`).

**3. Record your subscription if none was ever recorded on your machine.** Agents now
choose from the models your subscriptions include, so they need to know which those are.
Run `node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>"` once, or
in a cloud environment set `TROPIS_SUBSCRIPTIONS` in its settings. If
`node .tropis/scripts/dispatch.mjs --models` already lists your models, skip this. Skip it
too when you update past 0.17.0: later releases have neither command.

**4. Optional: list the tests your unit stage does not run.** So the test replay stops
treating a changed browser or end-to-end test as checked when it never ran, add
`pipeline/sanity-tests.txt`, `pipeline/integration-tests.txt` and
`pipeline/end-to-end-tests.txt`, one pattern per line as in `pipeline/prose.txt`.
Without them nothing changes.

**5. Optional: have your entry file list the framework decisions before reading any.**
A project set up from this release is told to scan the decisions' titles and topics
first, and your own `AGENTS.md` is not rewritten. To get the same, open `AGENTS.md` and
replace the description in its row for `.claude/framework/DECISIONS.md` with: "The same,
for the framework itself. Before changing how it works, do not read it whole: run
`grep -n -e '^## FW-' -e '^\*\*Covers:' .claude/framework/DECISIONS.md` to list each
decision's title and topics, then read only the entries that bear on the change."

**6. Optional: repoint anything of yours that quotes the workflow's stories.** The
accounts of how the workflow's rules were learned moved, word for word, out of
`.claude/framework/workflow.md` into the decision each one justifies in
`.claude/framework/DECISIONS.md`, or onto `.claude/framework/workflow-background.md`, and
each paragraph a story left ends `(Background: …)` naming where it went. If your
`AGENTS.md` or your own rules quote one of those stories, point them at its new place.

**7. Optional: delete the board line from a pre-commit hook of your own.** The Markdown
board is no longer built, so a line you added to a hook of your own to rebuild
`docs/backlog-board/BOARD.md` does nothing now; the update names that line when it finds
one, and you can delete it.

### What you can now do

- **Agents run on a model chosen for the work, from the models your subscriptions
  include.** A smaller model takes mechanical work that follows a plan and the most
  capable one takes judgement and review; `/sprint` proposes a model for each team
  member, so a routine item can run cheaper. The model tiers, `/refresh-model-tiers`
  and `docs/model-picks.md` are gone, and the update deletes the picks file.
- **Every session starts from a shorter workflow.** The stories behind its rules now sit
  one link away, and no instruction changed or was removed.
- **Find the framework decisions that bear on a change without reading the whole
  record.** Every decision now carries a line of the topics it covers under its title,
  and `/capture-learning` writes your own decisions the same way.
- **See which tests cover each acceptance criterion, on one backlog board.** The page
  `npm --prefix .tropis run board` builds opens each item to its criteria and the test
  levels that cover them, and marks a criterion nothing covers. It is never committed,
  so plans built at the same time no longer conflict on it: taking this release deletes
  `docs/backlog-board/BOARD.md` and the hook that rebuilt it.
- **Build the board from what the main branch or the paperwork queue holds,** from any
  checkout: `npm --prefix .tropis run board -- --from main`, or `--from queue`.
- **Pin a licence exception to the licence you accepted.** Add `licence` to an exception
  in `allowed-licences.yaml`, and the check fails, naming both licences, if the package
  later declares another one.
- **One list says what counts as prose and what may go straight to main.** The commit
  hook now reads `pipeline/prose.txt` as the pipeline does, the update carries your
  hook's own list into it, and the operator guide's new *The files you own* section lists
  every file you tailor.

### Smaller corrections

- The test replay no longer reports that a changed test passed when the unit stage never
  ran it; it says the test is not replayable there, and the review record names a run of
  its own stage.

Tried on this repository: v0.17.0-rc.3, passed
Checked on staging: no — this project does not deploy to staging

## [0.16.1] — 2026-12-18

This release fixes upgrading from v0.14 or earlier: your framework checks no longer fail on plans you merged before your project had the test replay.

### Smaller corrections

- Taking this release from v0.14 or earlier no longer fails your framework checks on plans you merged before you had the test replay. The update records the day your project got the replay, and only plans from that day need a replay result in their review record.

Tried on this repository: v0.16.1-rc.1, passed

Checked on staging: no — this project does not deploy to staging

## [0.16.0] — 2026-12-17

This release lets your project keep a page that shows how it is built, checked against
the code, and have the build say when new code has no test watching it. It also makes
your published documentation read as a finished product's, and tells you which of your
own workflows do not follow the runner you chose.

### What to do by hand

**1. If you set `TROPIS_RUNS_ON`, choose a runner for each job of your own workflows.**
The variable moves only the workflows Tropis ships, and the framework checks now
fail on each job of your own that neither reads it nor says why it stays on GitHub's
runners. `/update` lists those jobs and proposes a choice for each; to do it by hand,
run `node .tropis/scripts/workflow-runners.mjs`, then for each job it names either
make its `runs-on` read `vars.TROPIS_RUNS_ON` or add the comment
`# Stays on GitHub's runners: <why>` above its `runs-on`. If you do not set `TROPIS_RUNS_ON`,
there is nothing to do.

**2. Optional: give your documentation a description, a preview picture and its
address.** `/update` asks for them; you may leave them for later and set
`description`, `image` and `address` under `userDocs` in `.tropis/project.json`.
Until you do, the documentation build warns.

**3. Optional: draft your architecture page.** `/update` offers once to draft
`docs/architecture.md` and the generator that writes its lists. Decline, and you can
draft them later from `.tropis/templates/`.

### What you can now do

- **Keep one page that shows how your project is built, and trust it.** Your
  `docs/architecture.md` describes the layers, main flows and delivery path, and its
  lists of what exists are written from the code by
  `npm --prefix .tropis run architecture`; the framework checks fail when a list falls
  behind the code, the page names a file or decision that does not exist, or a diagram
  leaves the shared colours.
- **Have the build say when new code has no test watching it.** Copy
  `.tropis/templates/test-coverage.yaml` to `docs/playbooks/test-coverage.yaml` and
  list your endpoints, screens and source paths with the test that watches each, or why
  not; the framework checks then fail, naming the entry, when the code and the file
  part.
- **Give your documentation a description, a preview picture and your own styles.**
  A link to it now previews with your product's description and picture, and a
  `docs/user/theme.css` of yours is loaded after the shipped theme and never touched by
  an update.
- **See which of your own workflows a runner of your own does not reach**, with
  `node .tropis/scripts/workflow-runners.mjs`.

### Smaller corrections

- Two plans that touch the same file no longer wait on each other forever: the wait
  before merging stops at once and names them.
- `/dispatch` refuses a plan whose model tier is not one of the five, or names none, and
  says what each tier can be trusted with.
- The test tools Tropis installs in `.tropis/` have no known vulnerabilities, which
  closes the seven Dependabot alerts, one of them critical, they raised on your
  repository.
- Your published release notes page starts at the first release, and the documentation
  lists Install before Getting started.

Tried on this repository: v0.16.0-rc.1, passed
Checked on staging: no — this project does not deploy to staging

## [0.15.2] — 2026-12-16

This release makes plans built at the same time get along better: they no longer collide in the record of checks done by hand, and the pipeline tests a plan's code before its review is written down. It also gives your project one page that says what it tests where, and every plan names its test levels from it.

### What you can now do

- **Keep one page that says what your project tests where.** Setting a project up drafts `docs/playbooks/test-strategy.md` from your pipeline's stages for you to confirm, and taking this release offers once to draft it; every plan then names the levels of testing its change needs from that page.
- **Build plans at the same time without conflicts in the record of checks done by hand.** Each such check is now a file of its own in `docs/verification/`, and taking this release moves your existing `docs/verification-log.md` there, one file per entry, and points your own paragraphs that named it at the folder.
- **Have a plan's code tested before its review record is written.** The pipeline runs the code stages while the review record is still missing, and holds the merge, naming the plan, until the record is committed.

### Smaller corrections

- A draft pull request marked ready and set to merge itself is no longer merged before any run has tested its code.
- Marking a draft ready a few seconds after a push no longer loses its run or its environment, and the wait on a pull request now says within three minutes when no run is testing it.

Tried on this repository: v0.15.2-rc.3, passed

Checked on staging: no — this project does not deploy to staging

## [0.15.1] — 2026-12-14

This release changes nothing in how Tropis works for your project. It is the first whose documentation is published: read it at https://fcapurso.github.io/tropis/, one folder per version, starting with this one.

Tried on this repository: v0.15.1-rc.1, passed

Checked on staging: no — this project does not deploy to staging

## [0.15.0] — 2026-12-13

This release lets you ask for Tropis commands in your own words, keep your repository on any git host, and see each test a plan changes fail in its old form before you trust it. Tropis's own documentation now lives in per-version pages, published on GitHub Pages from the next release on.

### What to do by hand

**1. If your repository is not on GitHub, write your merge commands.** `/update` adds a
`merge` block to `.claude/framework/workflow.md` holding GitHub's commands. Replace
them with your host's, as `/bootstrap`'s *The merge commands* shows; updates keep what
you write there.

**2. If your host serves your user documentation under a path, set it.** A GitHub Pages
project site serves it under `/<repository>/`, and without the setting every link of the
published site points outside it. Set `"userDocs": { "root": "/<repository>/" }` in
`.tropis/project.json`.

**3. Optional: let your unit stage run one test file.** The new replay of changed tests
passes the file to your unit stage in `TROPIS_TEST_FILE`. Pass it to your test tool in
`pipeline/unit.sh`, or each replay runs your whole unit suite.

### What you can now do

- **Ask for a Tropis command in your own words**, such as "show me the board", "propose
  a sprint" or "remember that …": each command now lists the phrasings it answers to, so
  the agent starts the right one more often.
- **A test a plan says it changes is shown failing in its old form.**
  `node .tropis/scripts/replay-tests.mjs <plan>` runs the main-branch version of each
  such test against the new code, and the review-record check refuses a record whose old
  test still passes.
- **Keep your repository on any git host.** The merge step names no host and runs your
  own commands, which setup writes for GitHub, GitLab or a host where you merge on the
  website.
- **The reminder of what a plan taught reaches every merge**, a merge done in a browser
  included, and `/next` lists the plan branches on your remote with git alone, without
  `gh`.
- **Read Tropis's documentation for your version** in `docs/user/` of the Tropis
  repository, from getting started to troubleshooting, published at
  https://fcapurso.github.io/tropis/ from 0.15.1 on. The README is now a short front
  door that links to it.

### Smaller corrections

- Your product's release notes page builds when the notes quote a `{{ … }}` expression,
  such as a workflow's `${{ github.sha }}`. It used to fail to render.

Tried on this repository: v0.15.0-rc.1, passed

Checked on staging: no — this project does not deploy to staging

## [0.14.0] — 2026-12-13

This release lets your product's users read its documentation for the version they have installed, and lets each of your releases publish it. It also holds your production dependencies to the licences you allow, stops anyone but an admin moving your release tags, closes the issues a shipped backlog item answers, and makes a failing pipeline readable without its logs.

### What to do by hand

**1. Let a release publish your user documentation.** `/update` never rewrites your promote pipeline, which is yours. Add a `docs` job to it that calls `.github/workflows/tropis-docs.yml` with the tagged commit once the tag is pushed, as the user documentation section of `.tropis/README.md` shows, and add a `pipeline/docs/publish.sh` that uploads the folder it is given to your host, keeping every earlier version there. Until you do, each release says it built the documentation but did not publish it.

**2. Protect your release tags.** If your project ships releases, run `gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`. Once your repository holds a `vX.Y.Z` tag, the pipeline's `host` step fails until a tag ruleset stops it being moved.

**3. Give your branch environments a list.** If you fill `pipeline/branch/`, run `node .tropis/scripts/pipeline.mjs branch check`. It says whether you still need `pipeline/branch/list.sh` (copy `.tropis/templates/branch-list.sh` and fill it) or the `schedule` and `workflow_dispatch` triggers in `.github/workflows/pipeline.yml`. Until you have `list.sh`, every run's summary says that no environment was swept.

### What you can now do

- **Your product's users can read its documentation for the version they have installed.** Write it as Markdown in `docs/user/`, which setup creates, preview it with `npm --prefix .tropis run docs`, and each release builds its version into a site with a version picker and search, as `.tropis/README.md` describes.
- **Taking this release moves you onto that documentation.** `/update` writes the `docs/user/` skeleton where you have none, and files backlog items, once, to move the user documentation you already have there and retire any other way you publish it; `"userDocs": { "off": [...] }` in `.tropis/project.json` turns any part off.
- **Your production dependencies are held to the licences you allow.** Copy `.tropis/templates/allowed-licences.yaml` to your repository's root and list them, and the checks fail on a production npm dependency whose licence the list does not allow; `npm --prefix .tropis run notices` writes `THIRD-PARTY-NOTICES.md`, crediting each one.
- **Nobody but a repository admin can move a release tag.** Setup ships a tag ruleset that blocks updating a `v*` tag while your promote pipeline can still create one, and the `host` step says when a released project's tags can be moved.
- **Shipping a backlog item closes the issues it answers.** Record them in the item's `issues: [<n>]`, which `/idea` and `/feature` ask for, and the pipeline refuses a pull request that ships the item without `Closes #<n>`.
- **A stage's failure can be read without the job's log.** A failing pipeline command adds an error annotation saying which stage failed and how, so a reader who cannot open logs, such as a cloud agent session, can see why; `.tropis/README.md` says how your own stage scripts can annotate their findings too.
- **Your end-to-end stage's evidence is kept when it passes, too.** What `pipeline/end-to-end.sh` writes to `end-to-end-evidence/` is kept for 7 days on every run and linked from its summary, so a script that writes logs there on every run should now write them only on failure.
- **A job on a runner of your own installs its packages fresh instead of downloading GitHub's cache.** That download crosses your own connection, and in one project it took longer than installing from scratch; jobs on GitHub's machines keep their caches.
- **A pull request's environment is not left behind quietly.** A failed removal is tried three times and, if it still fails, named on the run's summary.

### Smaller corrections

- **A session reading the merge token just as another moves it no longer stops with an error**; it reads the token again at once.
- **The dependencies rule no longer says how `THIRD-PARTY-NOTICES.md` is kept up to date**: a trial showed agents regenerate it from what the file itself says.

Tried on this repository: v0.14.0-rc.1, passed

Checked on staging: no — this project does not deploy to staging

## [0.13.0] — 2026-12-10

This release cuts what your pipeline costs on GitHub again. A draft pull request costs nothing until it is ready, a pull request of paperwork alone is checked in one short job, paperwork lands about once a day instead of one pull request per step, closing a pull request without an environment starts no job, and a private project can run its jobs on machines of its own. Your own workflows' triggers are now on record with what they bill, and stages that share one resource take turns instead of failing at random.

### What to do by hand

**1. Let marking a draft ready start your pipeline.** A draft pull request no longer starts any pipeline job, so marking it ready must start the run that checks it, and `/update` never rewrites `.github/workflows/pipeline.yml`, which is yours. Open it and add `ready_for_review` to the `types` list under `on:` → `pull_request:`, as in `.tropis/templates/pipeline-caller.yml`. Until you do, marking a draft ready starts no run.

**2. Record what starts your workflows.** The framework checks now fail on any automatic trigger of your own workflows that `.github/workflow-triggers.yaml` does not record, so a trigger added later is seen before it bills. Copy `.tropis/templates/workflow-triggers.yaml` to `.github/workflow-triggers.yaml`, keep the entries for the triggers your `.github/workflows/pipeline.yml` has, and add one for each other trigger the check names, saying how often it starts, what it bills for each merged pull request and why. Run `npm --prefix .tropis test` until it passes. A `workflow_run` trigger, or a `push` or pull request trigger with no branch, path or tag filter in a workflow other than `pipeline.yml`, also fails: filter it, move its work into the workflow it follows, or give its entry an `exception` saying why.

**3. Let your pipeline label pull requests that get an environment.** Only for a project with `pipeline/branch/`: the pipeline now labels each pull request it creates an environment for, so that closing one without an environment starts no job. `/update` never rewrites `.github/workflows/pipeline.yml`, which is yours. Open it and change `pull-requests: read` to `pull-requests: write` in its job's `permissions`, as in `.tropis/templates/pipeline-caller.yml`. Until you do, opening a pull request fails its environment's creation with a message saying this. Pull requests already open with an environment carry no label: add the label `tropis-environment` to each by hand, or leave them to the scheduled sweep, which needs `pipeline/branch/list.sh`.

### What you can now do

- **A draft pull request costs nothing until it is ready.** Its pushes start no pipeline job, and marking it ready starts the run that checks it, skipping stages that already passed on that code; a draft holds no merge token, so other sessions keep merging.
- **A pull request of prose and framework files only is checked in one job**, so it bills about one minute instead of two, and the required check `pipeline / gate` still passes.
- **Paperwork waits in one queue and lands about once a day.** Backlog edits, board refreshes, plan files and claims from every session, a sprint's included, go on one queue on `origin` and land through one pull request, or at once when a dispatch or claim needs them on the main branch; `/next` says how many steps wait and when they are due.
- **Closing a pull request that never had an environment starts no job**, so prose pull requests, and every pull request of a project without environments, no longer bill a minute when they close.
- **Run the pipeline on machines of your own.** In a private repository, set the repository variable `TROPIS_RUNS_ON` to a self-hosted runner's label, or a JSON list of labels, and every pipeline job, the deploy to staging and the one-test run start there instead of on GitHub's billed machines; the pipeline section of `.tropis/README.md` says what the runner needs.
- **Stages that share one resource take turns.** A stage using something every run shares, such as one test account, wraps those commands in `node .tropis/scripts/stage-lock.mjs run <name> -- <command>`, and a run that cannot have it within two minutes gives up rather than holding a billed runner, and is re-run when the lock is free; `.tropis/README.md` says which permissions your `pipeline.yml` then grants.
- **Run one end-to-end test file on a pull request's environment without a pipeline run.** Copy `.tropis/templates/one-test-caller.yml` to `.github/workflows/one-test.yml` and follow the pipeline section of `.tropis/README.md`; the run deploys only when the environment is missing or behind the branch, and runs nothing else.
- **A changed test says why.** Before editing an existing test, an agent says whether the test adapts to the code or changes what it expects, and what allows it: in a plan, its File Structure marks each one, dispatch refuses a plan that does not, and the review record lists them. A plan already in `building` when you update must add the marks before its checks pass.
- **A manual check asks you only how a screen looks.** Its steps are done as yourself and at most one other plain account, each with a screenshot; anything else, such as another account, a log, an email or a timer, is an end-to-end test the plan's executor writes.
- **`node .tropis/scripts/ci-minutes.mjs` counts a job that a re-run lists again only once.**
- **A project set up from a copy without tags can still be updated.** Setup takes `--version` and `--source`, never records a commit hash as a version, and `/update` asks for the version or for where Tropis comes from instead of refusing.

### Smaller corrections

- **The pipeline's first job restores your installed packages only when it will use them**, so a run whose framework checks are skipped, or a project without `pipeline/framework.sh`, starts its stages sooner.
- **The scheduled sweep that removes closed pull requests' environments no longer fails** when GitHub's list of closed pull requests is large.
- **A plan no longer waits at merge for a backlog item ordered after its own**, and a sprint's team member also waits for the items its backlog item is `after` while they are being worked on.
- **Two sessions taking the merge token at the same moment no longer stop one of them with an error**; the slower one reads the token again and waits its turn.
- **The tests rule no longer says that a job with nothing to do decides so in its trigger or `if:`**: a trial showed agents do that from the rule's opening sentence on billing alone.

Tried on this repository: v0.13.0-rc.2, passed

Checked on staging: no — this project does not deploy to staging

## [0.12.1] — 2026-12-06

This release cuts what your pipeline costs on GitHub. A new push to a pull request cancels the run it replaces, each run starts one job fewer, jobs reuse the packages an earlier job installed, and a backlog item no longer needs a pull request of its own to move to shipped. A new command tells you what each merged pull request cost, so you can see the difference.

### What to do by hand

**1. Add the cancel to your pipeline's caller.** `/update` never rewrites `.github/workflows/pipeline.yml`, which is yours, so the cancel reaches it only by hand. Copy the `concurrency` block, with its comment, from `.tropis/templates/pipeline-caller.yml` into `.github/workflows/pipeline.yml`, between `on:` and `jobs:`. Until you do, every superseded run still runs to its end. Leave it out if a stage of yours cannot survive being cancelled halfway.

**2. Move your install into `pipeline/install.sh`.** Jobs reuse installed packages only when the framework knows where the install is. Create `pipeline/install.sh` holding the commands that install your product's dependencies (for example `npm ci`, and `git submodule update --init --recursive` before it if you need submodules), and delete those same commands from `pipeline/sanity.sh`, `pipeline/unit.sh`, `pipeline/integration.sh` and any script under `pipeline/branch/` or `pipeline/staging/`. If a stage also downloads a tool, such as a test runner's browsers, add a line for it to `pipeline/keep.txt`: its path, a space, and the file its version is read from, as in `~/.cache/ms-playwright package-lock.json`. `node .tropis/scripts/pipeline.mjs keep` prints what a job will keep. Without `install.sh` every stage installs for itself, as before.

### What you can now do

- **A new push to a pull request cancels the run it replaces**, so minutes stop going to runs whose result no longer decides anything. Opening and closing a pull request, pushes to the main branch and the scheduled sweeps are never cancelled.
- **Each pipeline run starts one job fewer.** The job that decides what runs now also runs the framework checks, and a push to the main branch whose files already passed on their pull request skips them, and still deploys.
- **A job with unchanged lock files skips its install.** It restores what an earlier job installed through `pipeline/install.sh`, and installs from scratch when a lock file, `install.sh` or the Node version changes.
- **A backlog item moves to shipped in its plan's own pull request**, so delivering an item no longer costs a second pull request and its runs.
- **`node .tropis/scripts/ci-minutes.mjs <from> <to>` reports what your pipeline cost per merged pull request**, by workflow and by job; `--compare <from> <to>` puts a second window beside it.
- **Before you take an update, its check also runs your own pipeline stages** on your current version and on the new one, and says "not now" when the new release makes one of them fail.

### Smaller corrections

- A plan may write the backlog ids under `## Delivers` and `Merges after` in backticks. Before, such an id was dropped, and a plan could end up waiting on itself before merging.
- The reminder printed when a plan merges lists the backlog ids it delivers again; it had listed none.
- A pull request that delivers a plan without its review record now fails its own checks, instead of a later pull request failing for it.
- A session waiting for the merge token no longer stops on a holder whose pull request has merged and is waiting for the main branch's run.
- `/sprint`'s status tells a team member that has gone idle from one at work.
- An agent re-runs a failed check by hand only to confirm a flake it already suspects.
- The backlog rule no longer repeats when the move to shipped is committed: the workflow says it, and a trial showed agents follow it there.

Checked on staging: no — this project does not deploy to staging

## [0.12.0] — 2026-12-04

Your backlog board is now one Markdown file on your main branch, `docs/backlog-board/BOARD.md`, the same in your clone and on your host and kept current by every commit; the `tropis/board` branch it replaces goes. Code coverage now comes from your test tool's own report, sessions waiting for the merge token now take turns, and a pull request's test environment is cleaned up even when its close started no run. Most projects only delete one branch by hand.

### What to do by hand

**1. If your CI runs the board publisher, remove that step.** This release deletes `.tropis/scripts/publish-board.mjs`, so a CI job outside GitHub that runs `node .tropis/scripts/publish-board.mjs`, as the last release's notes suggested, fails until you delete that step from your CI configuration. A project on GitHub that never added such a step has nothing to do here: the update removes `.github/workflows/tropis-board.yml` itself, unless you had changed it, in which case delete that file too.

**2. Optional: delete the `tropis/board` branch.** Nothing writes to it any more, and the update leaves it on your host. Delete it there, or run `git push origin --delete tropis/board`.

### What you can now do

- **Your board is a Markdown file on the main branch.** `docs/backlog-board/BOARD.md` lists every open backlog item under its band, each expanding to its verdict, its points and its acceptance criteria with the test levels that cover each; a hook rebuilds it at every commit, and your project's checks fail when it is stale (FW-085).
- **Coverage per file comes from your test tool's own report.** Each pipeline run keeps a stage's report, HTML pages included, as a download on the run and shows each file's lines and branches on the run's summary page; `node .tropis/scripts/coverage-summary.mjs <stage>` prints the same table locally. A stage gets this by writing its whole report into `coverage/<stage>/` (FW-084).
- **The merge token goes to the session that has waited longest.** A session that checks back every half hour, as a cloud session does, no longer loses the token to sessions asking every 30 seconds, and `/next` shows who is waiting (FW-086).
- **The tests rule tells whoever writes a test to tag the acceptance criterion it covers**, in the form the board counts, so criteria your tests cover stop showing as gaps.
- **A pull request's environment is removed even when its close started no run**, as when it closed in merge conflict. Add `pipeline/branch/list.sh`, printing the environments that exist, and every push to the main branch sweeps away those of closed pull requests; permanent environments and open pull requests' are never touched, and a pull request closed less than an hour ago is left to its own run. To sweep daily and by hand too, add the `schedule` and `workflow_dispatch` triggers from `.tropis/templates/pipeline-caller.yml` to `.github/workflows/pipeline.yml`. A project without `list.sh` starts no sweep job at all (FW-087, FW-088).

### Smaller corrections

- The board no longer shows a share of lines run: that is the test tool's report now.
- A flush from a cloud session checks first that its account can push to the framework, and stops with what to do instead of failing halfway.
- `/absorb-flush` pushes a built group before it waits for the merge token, so a cloud session whose container is replaced loses nothing.
- A sprint no longer records a team member as stopped when its first fetch meets another fetch of the sprint's record.
- The tests rule no longer tells you to renumber criterion tags after inserting a criterion: a trial showed agents do it without being told.

Checked on staging: no — this project does not deploy to staging

## [0.11.1] — 2026-12-03

Your backlog board is now online for anyone who can read the repository, and it
shows how much of your code and acceptance criteria each test level covers.
Sessions running in the cloud also get through the workflow with fewer false
stops. Nothing has to be done by hand; one optional step brings the tests rule to
whoever edits your pipeline.

### What to do by hand

**1. Optional: give the tests rule to whoever edits your pipeline.** A project
set up before this release keeps its own rule areas, so the tests rule still
reaches only someone editing a test file. Open `.claude/rule-areas.json`, add
`"pipeline/**"` and `".github/workflows/**"` to the `tests` list, then run
`npm --prefix .tropis run rules`.

### What you can now do

- **Your backlog board is online.** On every push to the main branch, the new workflow `tropis-board.yml` publishes it to the branch `tropis/board`, whose landing page shows what is in flight and what is next, with the whole interactive board one download away; on another host, run `node .tropis/scripts/publish-board.mjs` from its CI (FW-081).
- **The board shows test coverage at every level.** For sanity, unit, integration, end-to-end and by hand, it shows how much code each ran, how many acceptance criteria it covers and how that moved since the last publish, with every uncovered criterion listed in `coverage.md`: a stage script measures by writing `coverage/<stage>/lcov.info`, and a test names what it covers with a `covers <level>: <backlog id>#<criterion number>` comment (FW-082).
- **A failed integration run keeps its evidence.** Whatever your integration stage writes to `integration-evidence/` is uploaded with the failed run on GitHub and kept for 7 days.
- **Design feedback becomes a new backlog item.** Feedback on a backlog item that has passed its acceptance criteria now goes into a new one, so the item ships on the criteria it passed (FW-080).

### Smaller corrections

- From your next update after this one, `/update` shows each step to do by hand in full, with its lists and code blocks.
- Waiting on a pull request no longer reports it as not merged when the host merged it while the wait was updating its branch.
- A session whose checkout stays on its own branch, as a cloud session's does, can now isolate a plan that reached the main branch after it started.
- Hooks now notice a command run behind a wrapper given by its path, such as `/usr/bin/env`, or behind a wrapper's own options, such as `sudo -g wheel`.
- A `/refresh-readme` that finds nothing to change now records its check, so the board and `/next` stop asking for one.

Checked on staging: no — this project does not deploy to staging

## [0.11.0] — 2026-11-15

Your pipeline does less work for the same checks: a merge whose code already
passed is not tested again, a pull request of prose alone starts no environment,
and each run starts fewer jobs and installs packages from a cache. Before taking
it, your pipeline workflows must grant one new permission, or the pipeline will
not start.

### What to do by hand

**1. Let your pipeline read its own runs.** In a private repository the pipeline
could not tell that a pull request's code had already passed, so every merge ran
every stage again, and from this release the pipeline does not start at all until
the workflow that calls it grants what it reads. Run
`node .tropis/scripts/pipeline.mjs permissions` and, for each workflow it names, add
the `permissions` block it prints to that job, keeping any permission your own stage
and deploy scripts use. When it says every workflow grants what it reads, there is
nothing to do.

**2. Watch the first runs after taking this release.** This release changes which
jobs your pipeline starts, and those changes were checked by tests, not yet by a run
in a project. Watch four runs: the update's own pull request, the push to the main
branch when it merges, a pull request of prose alone, and a pull request closing.
Look for these:

- No run's summary warns that the pipeline could not ask whether the code had passed.
- On the main branch, after a merge whose code passed on its pull request, the plan
  job says the stages are skipped and none of them runs.
- A pull request of prose alone starts no job to create an environment, and closing
  it removes nothing.
- A job that installs packages restores them from the cache on its second run.
- Where your main branch is not gated, the run is red at the plan job and the stages,
  the gate and the deploy still run.

If a run does otherwise, write what you saw to the upstream queue and flush it.

### What you can now do

- In a private repository, a merge whose code already passed on its pull request no longer runs the stages again on the main branch, and a push of prose alone to a pull request runs the framework checks alone. Both were meant to work since v0.8.0 and were refused there by the host with nothing to say so. When the pipeline cannot ask, the run's summary now warns and names the permission that is missing (FW-077).
- Each pipeline job that installs packages restores them from an npm cache keyed on your lock files, so a run with unchanged lock files no longer installs from scratch in every job. A project with no lock file runs as before.
- On a gated main branch, a session can collect its prose steps — backlog edits, board refreshes, plans, claims — on one branch and land them through one pull request merged by rebase, so a sitting costs one set of pipeline runs and `main` still keeps one commit per step. `node .tropis/scripts/auto-merge.mjs <N> --rebase` sets that merge and refuses a pull request that is not prose; `main-status.mjs --pull-request` stops such a pull request when it falls behind and says to rebase it.
- A pipeline run starts fewer jobs, each billed at least a minute on GitHub. The check that your main branch is gated is now the last step of the plan job, and still turns the run red when it fails; a closing pull request starts one job, which removes the branch's environment if there is one. The jobs that deploy to an environment now take turns per branch rather than per environment name.
- A pull request of prose alone no longer starts a job to create its environment, and
  closing one removes nothing; a pull request that gains code gets its environment on
  that push. A closed pull request whose head commit GitHub cannot serve still removes
  its environment (FW-079). A pull request force-pushed from code back to prose alone keeps its environment when it closes: remove it with `node .tropis/scripts/pipeline.mjs branch remove <branch>`.
- **Your agents know which level a test belongs at.** The tests rule now says which
  pipeline stage each kind of check goes in, that a check against an outside service
  runs on a schedule that alerts and never blocks a merge, and that such tests sit in
  one top-level folder named for their kind.

Checked on staging: no — this project does not deploy to staging

## [0.10.0] — 2026-11-07

A pull request's end-to-end tests now run against that pull request's own code,
deployed to its environment, so tests that need a running app can be a required
check. And the hook that keeps branches out of your main checkout no longer gets in the
way when you create a branch somewhere else from there.

### What to do by hand

**1. If your project fills `pipeline/branch/` and has a `pipeline/end-to-end.sh`, check
your end-to-end script against a deployed app.** On a pull request, that script now
runs only after the other stages have passed, against the pull request's commit freshly
deployed to its environment, and the run no longer deploys that commit again
afterwards. Open `pipeline/end-to-end.sh` and make sure it tests the environment it is
given: `TROPIS_ENVIRONMENT` names it and `TROPIS_BRANCH` names the branch. If it ran
without a deployed app until now, check it still does what you want. Anything it writes
to `end-to-end-evidence/` is kept for 7 days when the stage fails. A project missing
either of the two files has nothing to do: its pipeline runs as before.

### What you can now do

- **Make browser tests a required check on pull requests.** The end-to-end stage of a
  pull request tests that pull request's code in its own environment, and nothing else
  can deploy there while it runs; `.tropis/README.md` says how to run it locally.
- **Create a branch in another clone or in a worktree from your main checkout** with an
  ordinary `git checkout -b`, after a `cd` or with git's `-C`. A branch aimed at your
  main checkout from one of its worktrees is now refused, as one made inside it already
  was.

Checked on staging: no — this project does not deploy to staging

## [0.9.0] — 2026-11-06

A sprint no longer stalls because a team member's own agent stopped it, and a bundle's
team member delivers every item in it. `/update` shows every step a release asks you to
do by hand again, your text in a command now survives a release wherever the command
moves it, and a project no longer inherits two Dependabot alerts from Tropis's test
tools, which now need Node.js 20, 22, or 24 and later.

### What to do by hand

**1. Upgrade Node.js if you run 18, 21 or 23.** The test tools that run Tropis's checks
now refuse those versions, so the checks would not run after the update. Run
`node --version`; if it starts with `v18`, `v21` or `v23`, install Node.js 20, 22, or 24
or later before running `/update`.

**2. If you took 0.7.2, 0.8.0, 0.8.1 or 0.8.2 with `/update`, do their steps by hand.**
Until this release `/update` showed none of those versions' steps, so any you passed may
still be undone. Open `RELEASES.md` in the Tropis clone, read *What to do by hand* under
each of those versions you took, and do the steps not marked optional; 0.8.0's are
required.

### What you can now do

- **Leave a sprint to run on its own.** An agent can no longer interrupt or archive the
  session it runs in, which had left a team member silent for hours; it ends its turn
  and returns its report instead.
- **Give a bundle to one team member.** The bundle's brief names every backlog item in
  it, so the team member delivers them all instead of stopping after the first.
- **Take a release without losing your text in a command.** What you wrote in a
  command's fill-ins now follows each fill-in by name when a release moves or renames
  it, and `/update` lists any fill-in that changed.
- **Run `/flush-upstream`, `/release` and `/next` from a Claude Code cloud session**, as
  from your own computer.
- **Keep a README for a closed-source product.** `/bootstrap` and
  `/refresh-readme skeleton` ask whether the product is open or closed-source, and a
  closed-source one gets an outline written for the people who build, run and release
  it.
- **Date plans in your own time zone.** Name it as `"timeZone"` in
  `.tropis/project.json`, and a plan written just after midnight is no longer refused
  until UTC catches up.
- **No Dependabot alerts from Tropis's test tools.** A project set up or updated from
  this release no longer inherits the glob and minimatch advisories.

### Smaller corrections

- The planning rule says where the author of work they built puts the evidence a fresh
  reviewer re-checks, so the review can reach it.

Checked on staging: no — this project does not deploy to staging

## [0.8.2] — 2026-11-04

Agents now run on the cheapest model your subscriptions include that is good enough for
the job, judged at the effort your tool actually starts them at. Cursor gets the
development workflow from the start of every session, a sprint tidies up after itself,
and an update tells you more clearly what a release would change and what it would break.

### What to do by hand

**1. Optional: refresh your model picks.** The tiers are now judged differently: Large
takes only models within a point of the best, and every model is judged at the effort
your tool starts it at, not its best showing. Run `/refresh-model-tiers` once, and review
and commit `docs/model-picks.md`.

**2. Optional: update the fallback paragraph in your `AGENTS.md`.** Cursor now receives
the workflow on its own, so the paragraph under the first line no longer needs to tell
every agent to read it. Replace that paragraph, which starts **If the line above did not
expand**, with:

```
**If the development workflow is not already in your context, read
`.claude/framework/workflow.md` now.** Claude Code expands the import above; Cursor
receives the workflow as an always-applied rule the framework generates. A tool that does
neither reads this file as plain text and would otherwise get every area rule and none of
the process — no preflight, no branching rule, no merge sequence, no documentation
closeout.
```

### Each agent runs on the cheapest model good enough for it

A plan, a sprint team member or a reviewer now runs on the cheapest model your
subscriptions include in its tier or any tier above it, not the first one listed. On
Claude Code Max, for example, a Medium plan now runs on Opus 5.5 rather than the dearer
Fable 5.1.

### Cursor follows the workflow from the start

An agent in Cursor now has the development workflow in front of it from the first
message, as one in Claude Code does, instead of only if it obeyed a sentence asking it to
read the file. The update writes the rule that carries it; you do nothing.

### A sprint is easier to agree and tidier to finish

The sprint proposal shows one entry per team member, a bundle's items listed beneath it.
At the start, the sprint asks once whether to archive each team member's session when
its work ships, never one that parked or stopped. Its status now works from a Claude Code
cloud session too.

### Updates say what they would change and what they would break

Before you take a release, `/update` now tells the checks the release would break apart
from those already failing, and lists every line it would add to `.gitignore` and
`.gitattributes`. The update no longer asks you to merge a file that already holds the
release's text, and no longer stops when a release drops a rule you had edited: your text
is kept as your own rule.

### Your README stays short

`/refresh-readme` now keeps the README under 1,200 words, with *What it does for you* as
five to seven bullets, each covering one part of the work rather than one feature. A
refresh folds what shipped into the text that already covers it, and says what it cut.

### Release notes stay brief

`/release` now writes each change in a sentence or two and every step to do by hand in
full. Going back to staging for a newer commit now redrafts the notes for whatever merged
since.

### Smaller corrections

- The test rule adds that a test of something that keeps state in a shared folder, such
  as the temporary folder, gives it a folder of its own, so one run's leftovers cannot
  fail the next.
- The workflow says a fresh-agent check of a hook must keep the agent to the tool the hook
  watches, so the agent cannot pass by going round it.

Checked on staging: no — this project does not deploy to staging

## [0.8.1] — 2026-11-03

A sprint can now run in the cloud from start to finish: team members in cloud sessions
merge their own work, keep waiting for hours if they must, and leave the sprint's record
where any session can find it. A fresh clone tells you what to install instead of
failing, and the hooks no longer leave stray files in your checkout.

### What to do by hand

**1. Optional: let a squash merge take its message from the pull request.** A cloud
session cannot pass a commit message when it sets a pull request to merge itself, so
the merged commit gets whatever your repository's default is. On GitHub, open Settings →
General → Pull Requests, and under *Allow squash merging* set the default commit message
to *Pull request title and description*. Without it, a merge made from a cloud session
lists the branch's working commits instead of saying what the change made true.

**2. Optional: tell cloud sessions which subscriptions you hold.** A cloud session has no
record of your subscriptions, so it cannot name the cheapest model they include for a
team member or a reviewer. In the cloud environment's settings, set the variable
`TROPIS_SUBSCRIPTIONS` to your subscriptions in the form `Claude Code: Max; Cursor: Pro`.
A session on your machine keeps using its own record.

### A sprint runs from the cloud

A sprint started from a cloud session, or from your phone, now delivers its items all
the way to your main branch.

- **Team members in the cloud merge their own work.** They take turns merging exactly as
  sessions on your machine do, using their own GitHub tools where the `gh` command is
  refused. The merge token that sets the turns is now the branch `tropis/merge-token`,
  so you will see it in your branch list; leave it there.
- **The sprint's record lives on your code host,** in the branch `tropis/sprint`, so a
  sprint session resumed in a new container or on another machine finds the sprint
  under way. A record kept locally by an earlier release moves there on the sprint's
  next change. A project with no `origin` keeps it in a local file as before.
- **A long wait survives its container.** A team member waiting for a blocked item, the
  merge token or another plan checks once, then schedules itself to check again, so the
  wait still ends when its event happens even if the container was reclaimed meanwhile.
- **A cloud session works on its plan's own branch,** in a worktree of its own like a
  session on your machine, instead of following two conflicting instructions about
  branches.

### Smaller corrections

- A framework command run in a fresh clone or a new worktree tells you to run
  `npm --prefix .tropis ci`, instead of failing with a missing-package error.
- Running the hooks no longer leaves a Python cache folder in `.tropis/hooks/`, so the
  clean-tree check before a branch passes.
- The planning rule says a handover report's check results must come from the commit
  that is pushed, report included, so the checks are run again after the report is
  committed.

Checked on staging: no — this project does not deploy to staging

## [0.8.0] — 2026-11-02

This release lets you run a sprint: `/sprint` proposes a sprint from the top of your
backlog and a team of agent sessions delivers it in parallel, taking turns to merge so
they do not trip over each other. Every agent Tropis starts now runs on the cheapest
model your own subscriptions include that is good enough for its job. Releasing is two
plainly named steps, deploy to staging and promote to production, and promoting only
tags, so a release works on a protected main branch.

### What to do by hand

These steps are for a project that deploys to staging before it releases, the step
earlier releases called the release candidate. Each applies only where the file it
names exists.

**1. Rename the staging scripts' folder and the variable they read.** Tropis now looks
for them under their plain name, and refuses the old folder or variable rather than
skip the deploy. Where `pipeline/candidate/` exists, run
`git mv pipeline/candidate pipeline/staging`, then in each `pipeline/staging/*.sh`
replace `TROPIS_CANDIDATE` with `TROPIS_STAGING_COMMIT`.

**2. Rename the workflow that starts it.** The workflow it calls is now
`tropis-staging.yml`, and the update removes `tropis-candidate.yml`, so the old caller
would break. Where `.github/workflows/candidate.yml` exists, run
`git mv .github/workflows/candidate.yml .github/workflows/staging.yml`; in it, change
`uses: ./.github/workflows/tropis-candidate.yml` to
`uses: ./.github/workflows/tropis-staging.yml`, set `name: Deploy to staging`, and add
`run-name: Deploy to staging ${{ inputs.commit || github.sha }}` on the line under it,
which is how `/release` finds the run.

**3. Add two lines to your release command.** `/release` needs to know which files carry
your version and which workflow deploys to staging, and asks each time until it does. In
the block your project fills in `.claude/commands/release.md`, add *Version files* (each
file that carries the version, and where in it) and *Staging workflow* (`staging.yml`).
Rename *Trigger* to *Promote trigger* and *Candidate trigger* to *Staging trigger* while
you are there; the old names are still read.

**4. Change your release pipeline so it only tags.** `/release` now commits the version
and the notes through a pull request, so a release no longer writes to your main
branch and works where the branch is protected. In your release pipeline: take two
inputs, `commit` and `staged`; first run
`node .tropis/scripts/pipeline.mjs promote check <commit> --staged <staged> --allow RELEASES.md --allow <each version file>`
and stop if it refuses; tag `commit`; push only the tag; and stop committing the version
and the notes. The release section of `.claude/framework/workflow.md` lists everything
it must do.

**5. Optional: refresh your model picks.** Run `/refresh-model-tiers` once, so the picks
are ordered by cost and say which subscriptions include each, and record which
subscriptions you have; until then the prompt `/dispatch` prints says the picks are stale
or that no subscription of yours is recorded.

### Run a sprint with a team of agents

Run `/sprint` when you open a project. It proposes about 20 points of work from the top
of your backlog's ranking; you refine it, and a team of sessions delivers it in
parallel, each item through the whole workflow: shaped, planned, built, reviewed and
merged. Ask the sprint where it stands at any time. When a team member finds new work,
bugs first, you are told and can slide it into the sprint, and you get a report at the
end. Team members coordinate only through the repository and GitHub, so a sprint run in
Claude Code can start team members in Cursor's command line, or the other way round. In
a tool that cannot start sessions, the sprint runs one item at a time.

### Parallel work merges in turn, and in the order its files need

Sessions working at the same time take turns to open and merge their pull requests,
under one token any session can take. A session takes it when its branch is reviewed,
brings the branch up to date once, merges, waits for the main branch to go green, and
gives it back, so nobody rebases and re-runs their checks every time another lands. You
can hold the token yourself, for example during a release, and a token left on a branch
nobody is working on is shown and can be broken. When a plan touches a file that a plan
already being built touches, it records that it merges after that one, and waits for it
to ship. A session waiting for the token or for another plan now waits until it happens,
however long that takes, rather than giving up after an hour.

### Agents run on the cheapest model your subscriptions include

`/dispatch` names one model for each plan: the first pick of the plan's tier that your
subscriptions include. `/refresh-model-tiers` now orders each tier by how much of the
allowance a task uses, and marks which subscriptions include each pick; it finds out
which subscriptions you have, asks when it cannot tell, and keeps that on your machine
only. A sprint's team members, the fresh reviewers Tropis starts, and team members
launched in a command line run on the same included pick, so no agent runs on a model
too weak for its work or on one that costs extra.

### Releasing is deploy to staging, then promote to production

`/release` carries you through both steps and picks up where it left off: it drafts the
notes, prints the trigger to deploy to staging, waits for your check there, then prints
the trigger to promote. Promoting tags the commit you checked and pushes only the tag,
so production gets exactly the build that was checked, and the release never writes to
your main branch. You can turn on your host's protection for the main branch without
giving the release pipeline a way around it.

### The backlog speaks of epics, backlog items and effort points

What earlier releases called the catalog, entries, arcs and effort is now the backlog,
backlog items, epics and effort points, in the commands, the rules, the framework
documents, the board and the backlog report. Files, fields and statuses keep their
names, so nothing in your project needs changing.

### Your project's settings live in one place

Every setting your project owns, such as whether it is public, why its main branch is
not protected, its display name and its worktree setup, now sits under `.tropis/`
rather than partly under `.claude/`. The update moves them for you. The name you give
your project at setup, capitals and spaces included, is now used wherever the framework
writes one, such as the backlog board's title, whatever the folder is called.

### Rules cost less to carry

A rule now states the constraint and why it holds; the incident that produced it sits
one link away, in a record that is not loaded into every session. Each Tropis release
also tries one rule clause with a fresh agent that does not receive it, and removes the
clause when the agent does the work correctly without it.

### Smaller corrections

- A freshly set-up project has a lockfile, so `npm --prefix .tropis ci` works the first
  time, with the versions the release was tested with.
- The warnings for a deploy, commit or push now fire wherever a shell would run the
  command, after `then`, `do` or `{` or across a continued line, and no longer fire on a
  `grep` that only mentions one.
- A documents-only push to a pull request, and the push to the main branch after a
  squash merge, no longer re-run checks on code that already passed. Deploying to
  staging still runs every check.
- When you flush lessons back to Tropis, you are told what the flush name is for and
  that it is public, a name another project already uses is refused, and you approve
  each lesson as it will be sent, with your project's own details taken out.
- The check for plans touching the same files now sees every file in a row of a plan's
  file table, not only the first.
- The main branch status tests give the same answer however busy the machine is.

Checked on the release candidate: no — no candidate was rehearsed

## [0.7.3] — 2026-11-01

Two fixes. Setup now tells you up front when your Node is too old to run Tropis's
checks, and an agent waiting for a pull request to merge itself is told when it never
will.

### Smaller corrections

- The setup check now refuses Node older than 18.14, the oldest the test tool behind
  Tropis's checks runs on, and names the version it found. Before, Node 18.0 to 18.13
  passed the check and then failed at the first check that ran.
- When a pull request's pipeline finishes without a check that `main` requires,
  `node .tropis/scripts/main-status.mjs --pull-request <N>` now stops and says so, with
  the run's address, instead of waiting for a merge that can never happen. The workflow
  says to re-run that run once by hand, and to stop and report it if the check is
  missing again.

Checked on the release candidate: no — no candidate was rehearsed

## [0.7.2] — 2026-11-01

Two agent sessions can now work in one project at the same time without moving each
other's branches, and an agent that hands a pull request to the host to merge stays with
it until the main branch is green. The backlog report shows product work and framework
work side by side, each with its next step, and the backlog page in your browser keeps
itself current. Taking an update can no longer hang.

### What to do by hand

**1. Optional: add the board's hook lines where the install could not.** The backlog
page now rebuilds itself through git hooks that `npm --prefix .tropis install` writes.
If your project already has its own `post-commit`, `post-merge`, `post-checkout` or
`post-rewrite` hook, or sets `core.hooksPath`, the install leaves those alone and prints
the line to add. Add that line to each hook it names, or run
`npm --prefix .tropis run board` yourself whenever you want a fresh page.

**2. Optional: let agents create branches in the main checkout again.** The update adds
a hook to `.claude/settings.json`, keeping your own entries, and agents are now refused
`git checkout -b`, `git switch -c` and `git branch <name>` in your project's main
checkout, and are shown the command that creates the branch in a worktree beside it
instead. If you want the old behaviour, delete the `branch-in-worktree.sh` entry from
`.claude/settings.json`.

### Two sessions can share a project

When two agent sessions worked in the same checkout, one session switching or pulling
could move the other's branch, so a commit landed on the wrong branch or started from the
other session's work. Every branch is now created in a worktree of its own, beside the
project's folder and based on the remote's main branch, and a hook refuses to create one
in the main checkout. `/update` works the same way: it takes a release in a worktree of
its own and tells you to remove it once the branch has merged.

### Work handed to auto-merge is seen through

An agent that sets a pull request to merge itself used to consider the job done, so a
pull request that fell behind the main branch, failed a check or hit a conflict sat there
with nobody told. Agents now run `node .tropis/scripts/main-status.mjs --pull-request <N>`
after setting auto-merge. It keeps the branch up to date as the main branch moves, waits
for the merge and then for the main branch's checks, and stops with the pull request and
the reason if it conflicts, a check fails, auto-merge is off or the pull request is
closed.

### The backlog report shows all open work

`/next` now shows product work and work on how the project is run as two separate
streams, each with its own next step, so one never hides the other. It tells apart the
ready entries that already have a plan waiting — and points at that plan to hand over —
from the ones that still need a plan. With bands in use it also lists the high-band ideas
that are ready to shape, and says when work already under way lost its turn to something
in a higher band. It reminds you to run `/flush-upstream` when three suggestions are
waiting, or one has waited more than 14 days since the last flush.

### The backlog page is always current

The board, `docs/backlog-board/index.html`, now rebuilds itself after every commit,
pull, branch switch and rebase, and is never committed, so two changes to the backlog
never conflict over it. It is the one readable view of the backlog: the backlog rule no
longer asks for a generated catalog document, and an agent that finds one in your project
proposes a backlog entry to replace it with the board.

### Plans an executing agent can trust

- **A plan's header reaches the executing agent whole.** A *Requires* field that wraps
  onto a second line used to arrive cut off, and a field whose bold covered the colon
  arrived empty. `/dispatch` now reads each field to the end of its paragraph, and
  refuses a plan whose field reads empty, naming the line.
- **A plan is not branched from a commit that lacks it.** Isolating for a plan now
  refuses a base commit that does not hold the plan, so the executing agent never starts
  in a worktree with no instructions.
- **An agent in a cloud session gets every checkout the plan needs.** When a plan works
  across several repositories, the prompt `/dispatch` prints tells an agent that started
  with only one of them to clone the others before it starts.
- **Plans state their results as checks that can fail.** The planning rule asks for
  every claim about the result to be a check whose output differs between success and
  failure, instead of figures the author measured by doing the work once on a copy.

### Smaller corrections

- Taking or checking an update ends with an error that names the stuck step, instead of
  waiting forever with nothing on the screen.
- The backlog rule names the characters that break an unquoted value in
  `feature-catalog.yaml`: a colon followed by a space, and a space followed by `#`.
- The backlog rule says a finding worth keeping goes into the backlog, never only into a
  tool's task card or side session, and a fix an agent proposes on its own starts there
  as an idea.
- The rule for scripts under `.tropis/` says a script that runs git uses your git
  settings as they are; only its tests set them aside, so your credentials and commit
  identity still work.

Checked on the release candidate: no — no candidate was rehearsed

## [0.7.1] — 2026-10-31

A fix for projects that gated their main branch in 0.7.0. The pipeline's `host` job no
longer fails on a branch that is correctly gated, so your main branch reads green after a
merge again, and the warning that it is red means something again.

### A gated main branch reads green

In 0.7.0 the `host` job failed on every run once the ruleset was applied, because GitHub
never tells the pipeline whether the repository allows auto-merge. It now passes when the
main branch requires a pull request and a passing check, and its line in the run summary
says auto-merge was not checked. It still fails if GitHub does say auto-merge is off, and
on a branch missing either rule. Because the pipeline cannot see that setting, turning on
*Allow auto-merge* under Settings → General → Pull Requests on GitHub stays your step, as
the 0.7.0 notes said.

Checked on the release candidate: no — no candidate was rehearsed

## [0.7.0] — 2026-10-31

Your main branch can now take only changes whose checks have passed. Tropis ships the
GitHub settings that make the host refuse anything else, and when the main branch does go
red after a merge, whoever merged and whoever starts work next are told. A project's own
checks now enforce the backlog, plan and page rules they used to only describe, and an
update can no longer empty a project's instructions.

### After updating: what to do by hand

**1. Gate your main branch, or say why not.** The pipeline gains a `host` job that fails
on every run until the main branch requires a pull request and a passing check, and the
repository allows auto-merge. `/update` asks you which you want. To gate it, run
`gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json`,
then turn on *Allow auto-merge* and *Automatically delete head branches* under Settings →
General → Pull Requests on GitHub. If you can't or won't, add
`"ungated": "<the reason>"` to `.claude/project.json`; every run then repeats the reason
in its summary. A private repository on GitHub's free plan cannot have rulesets. A
release pipeline that pushes to the main branch cannot run behind the gate either. Older
branch protection rules don't count, only rulesets.

**2. Fix what the new checks report.** `npm --prefix .tropis test` now also checks your
backlog against the catalog rule, merged plans and their review records, references in
your instruction pages and docs, documents past their *Last verified* date, rule claims,
and the upstream queue after a flush. It can fail on something that was always wrong.
Each failure names the file and what to change.

**3. Optional: list your permanent environments.** If your project gives pull requests
their own environments and your permanent ones aren't called `production`, `staging` and
`development`, list them in `pipeline/branch/permanent.txt`, one per line. The file
replaces those three defaults.

**4. Optional: drop backlog entries nobody will do.** An entry marked shelved that
records work nobody will do should become `status: dropped`. Nothing converts them for
you.

### Only checked changes reach your main branch

With the ruleset applied, GitHub refuses a pull request whose checks have failed or not
finished, and one that isn't up to date with the main branch. Nothing bypasses it, and
every change goes through a pull request that merges itself once green. The workflow,
`/release` and `/refresh-board` follow that path where the branch is gated, and keep
committing directly where it isn't.

### A red main branch is noticed

When the main branch fails its checks after a merge, the session that merged waits for
the run, says so, and stops. `/next` opens by saying whether the last run failed, and so
does starting work on a plan, before it creates the worktree. Where GitHub can't be asked,
each says it couldn't tell.

### Your checks enforce what your rules say

The checks that guard Tropis's own repository now run in yours: the backlog's invariants,
plans and review records, pages that point nowhere or are out of date, and the upstream
queue after a flush. A rule that makes a claim about your code can carry an assertion,
and a rule clause that only exists until a fix lands names that fix, so it is removed
instead of outliving it.

### Work nobody will do reads as closed

A backlog entry can now be `dropped` when it will not be done. The board shows it as
closed, and an arc whose remaining steps were dropped no longer reads as in progress.

### Smaller corrections

- An update no longer empties your instructions when `AGENTS.md` or `CLAUDE.md` is a
  symlink to the other; it replaces the link with a regular file first, and says so. The
  entry-file check now fails on an `AGENTS.md` that is a symlink or only an import line.
- A pull request from a branch named like a permanent environment, such as `production`,
  is refused before anything deploys over it or removes it.
- A pipeline run whose stages failed now shows a red `gate` job too; before, `gate` was
  green and only the stage itself was red.
- The default README outline gives your project one section that says what it needs to
  work.

Checked on the release candidate: no — no candidate was rehearsed

## [0.6.0] — 2026-10-30

The backlog now comes in one order. Entries sit in four bands, from *do now* to *leave
it*, and are ranked inside each band by what they are worth against what they cost.
Refreshing the board proposes merging, bundling or closing entries that overlap or are
already done. Agents are also told to say where the code they write came from.

### After updating: what to do by hand

**1. Re-band your backlog.** The bands have changed meaning, and every row now needs a
value and an effort score, so `/next` misreads your existing bands until they are judged
again. C used to mean "cheap win, batch it" and now means "decide first"; D used to mean
"decide, don't build" and now means "leave it"; E is gone. If your project has
`docs/backlog-board/bands.yaml`, run `/refresh-board` and answer what it asks. It
re-judges every row under the new bands and writes the scores. A project without that
file has nothing to do.

### You see what to do next, in one order

Each entry on the board and in `/next` now carries a value score and an effort score
from 1 to 5, each with a one-line reason you can argue with. Inside a band, entries are
listed by value divided by effort. Each of the four bands says what qualifies: A do now,
B do next, C decide first, D leave it.

`/next` suggests only from A and B, and lists C as needing a decision. When a blocked
entry would outrank its suggestion, it says so and names what blocks it. An entry waiting
on another keeps its own band, with a marker naming what it waits on. Shipped, replaced
and shelved entries move to a collapsed *Closed* section at the bottom of the board.

### Refreshing the board tidies the backlog

`/refresh-board` now compares each entry it banded or re-scored with the rest of the open
backlog. It proposes one of four things: merging entries that overlap, flagging two that
cannot both be done, bundling entries better done together, or closing one that is
already done. `/refresh-board groom` does this across the whole backlog. Nothing changes
without your yes. Entries in one bundle are tagged together on the board, and `/next`
names the rest of a bundle beside its suggestion.

### Agents say where their code came from

The workflow now tells agents that a pointer at a working example is a place to look, not
something to copy. They study it, write your project's own version using your project's
own names, and say which source they worked from: in the plan, the handover or their
reply. An agent cannot check its own output for where it came from, so that statement is
the only record you get. In a closed-source product, it is what keeps out code copied
from an open-source project, along with the licence terms that come with it.

### What your pipeline scripts must do for themselves

A newly set-up project's operator guide now says this. An update never changes your guide
at `.tropis/README.md`, so here it is.

Each pipeline stage starts from a shallow checkout of the commit, with no submodules and
no record of the base branch. Only the framework stage has `.tropis/` installed. A stage
script that reads git history, or needs submodules or your product's dependencies, must
fetch and install them itself.

If you rehearse releases in `pipeline/candidate/`, your `reset.sh` and `deploy.sh` must
handle three things Tropis does not:

- **Stored data that can only grow.** Deploy the production tag's code with the
  candidate's data schema.
- **Submodules.** The tag's files arrive without them, so fetch each one over the
  candidate's address, at the commit the tag pins.
- **A new major version.** It may need approving or upgrading. Do that in the scripts, or
  add a line to `TROPIS_BY_HAND`.

### Smaller corrections

- The workflow requires a fresh agent to check any change to the framework itself. If you
  run that check on your own machine and your personal instructions already say what the
  change says, run it where they do not load, such as a cloud session, and say so in the
  commit.
- `/flush-upstream` writes framework paths without backticks in wording it proposes, so
  the proposal no longer fails Tropis's check that every backticked path exists.

Checked on the release candidate: no — no candidate was rehearsed

## [0.5.2] — 2026-10-29

A project whose files add up to more than 1 MiB, which is any real project, can now
rehearse a release before it is tagged. Tropis no longer updates a project that still
keeps the framework in `.framework/`; projects in `.tropis/` have nothing to do.

### Rehearsing a release works on a real project

Until now the rehearsal stopped at once with `candidate: could not read the production
tag` whenever the files of your last release added up to more than 1 MiB, before
`pipeline/candidate/reset.sh` ran. It now reads a release of any size and goes on to put
your pre-production environment back on that version. If your rehearsal failed this way,
run it again after updating.

### A project in `.framework/` must be set up again

Tropis used to move a project from the old `.framework/` folder into `.tropis/` when it
updated. It no longer does: setting up and updating refuse such a project and say to
remove the folder and set the project up again. If your framework lives in `.tropis/`,
nothing changes for you.

Checked on the release candidate: no — no candidate was rehearsed

## [0.5.1] — 2026-10-28

Tropis's own checks now run on Jest 30. The lockfile Tropis installs in your project
no longer carries an outdated package whose npm notice named its author's email
address, so a scan of your repository for private material no longer reports it.

### After updating: what to do by hand

**1. Reinstall the framework's test tools.** The tools Tropis's checks run on have
changed, so `.tropis/package-lock.json` and `.tropis/node_modules` are out of date
until you reinstall them. From your project's root, run `npm --prefix .tropis install`,
then commit the new `.tropis/package-lock.json`.

### Tropis's checks need Node 18.14 or later

Jest 30 does not run on older Node releases. If `node --version` prints anything
below 18.14, upgrade Node before you run `npm --prefix .tropis test`. Your project's
own tests, and whichever Jest version they use, are not affected.

Checked on the release candidate: no — no candidate was rehearsed

## [0.5.0] — 2026-10-28

Tropis is now licensed under MIT. This release keeps your project's private details
out of what it publishes: a public project is warned to read what it commits and
pushes, suggestions go back to Tropis under a name you choose, and records of where a
check ran name the platform rather than your computer. You can also rehearse a release
before it is tagged, and your entry instructions now live in one file.

### After updating: what to do by hand

**1. Merge your entry instructions into `AGENTS.md`, if the update says they differ.**
Claude Code and Cursor should read the same instructions, so `CLAUDE.md` is now the
single line `@AGENTS.md`. The update makes that change itself when the two files are
identical; when they differ it changes neither and lists the lines that differ. Move
anything only `CLAUDE.md` has into `AGENTS.md`, then replace the whole of `CLAUDE.md`
with the line `@AGENTS.md`. Until you do, the installed checks fail and name
`CLAUDE.md`.

**2. If your repository is public, say so.** The new check for private material speaks
only in a project that declares itself public. Create `.claude/project.json` holding
`{ "public": true }` and commit it. A private repository leaves this out.

**3. Optional: rehearse each release on a candidate.** Fill
`pipeline/candidate/` with `reset.sh` and `deploy.sh`, copy
`.tropis/templates/candidate-caller.yml` to
`.github/workflows/candidate.yml`, and make your release pipeline take the
candidate's commit, as the workflow's release section says. Add `<commit>` to
the release trigger and fill in the candidate trigger in `/release`'s own
block. Read how the two scripts work in `.tropis/README.md` under
*The pipeline*.

### A public project is warned before private material leaves it

In a project that declares itself public, the agent is told at every `git commit` and
`git push` to read what is going out for people's names, customers or their sites,
another project's name or internals, home paths and hostnames, and to ask you before
going on if it finds any. Each plan's review record now says whether its diff was
checked, and `/release` lists anything that looks private in the release window before
it drafts the notes. A private project is told nothing new.

### Your suggestions to Tropis go out under a name you choose

`/flush-upstream` names every branch and pull request it opens after a name you choose,
never your project's folder, repository or product. The first time you flush, it asks
for the name, tells you it will be public, and records it as `Flushes as: <name>.` at
the top of `docs/BLUEPRINT-UPSTREAM.md`. Without that line it opens nothing.

### Each release can be rehearsed first

You can try a release on the pre-production environment before it is tagged.
The rehearsal runs every check on the commit that carries the notes, puts that
environment back on the version production is running, deploys this commit
there, and lists anything you must upgrade or approve by hand. It sets no
version and makes no tag. Once you have checked that environment, the release
tags a commit one step above it whose code is the same. If you leave the two
scripts out, the release runs as before and the notes say that no candidate
was rehearsed.

### Smaller corrections

- Records of where a check ran, in plans, review records and commit bodies, name the
  tool, its version, the operating system and the architecture, never the computer.
- Only a tag of the form `vX.Y.Z` counts as a release: a test tag such as
  `v1.1.0-rc.1` is never taken for the version production runs, and `/release` counts
  changes from the last real release.
- An update no longer adds your export-ignore lines a second time, and new ones match
  only at your repository's root, so a file such as a `CLAUDE.md` in a subfolder stays
  in exported copies. To keep one of Tropis's paths in your exports, add it once to
  `.gitattributes` with `-export-ignore`; no update excludes it again.
- An update run in a worktree or a renamed folder keeps the framework package's name
  instead of taking the folder's.
- The pipeline's GitHub workflows use the Node 24 releases of `actions/checkout` and
  `actions/setup-node`.

Checked on the release candidate: no

## [0.4.2] — 2026-10-25

Your project's checks and deploys can now run through one pipeline that Tropis
gives every project: the stages come in a fixed order, your own scripts say what
each one runs, and nothing deploys unless every stage passed. An open pull
request can also deploy to an environment of its own, and `/refresh-model-tiers`
now ranks models only on scores that were measured the same way.

### After updating: what to do by hand

**1. Add the pipeline.** Your project has none until you add it, and `/update`
asks you first; a no is fine, and nothing else depends on it. If no file in
`.github/workflows/` has a `uses:` line naming `tropis-pipeline.yml` or
`project-pipeline.yml`, write `.github/workflows/pipeline.yml` from
`.tropis/templates/pipeline-caller.yml`, and `pipeline/prose.txt` holding the
two lines `README.md` and `docs/`. Then adopt it: move each check your CI runs
today into `pipeline/<stage>.sh`; list your prose files in `pipeline/prose.txt`;
push a branch, open a pull request and read the run summary; once it is green,
delete the old workflows whose work moved. On a host other than GitHub, run
`node .tropis/scripts/pipeline.mjs commands` instead: it prints the commands to
put in that host's CI.

**2. Optional: give each pull request its own environment.** Only if your
platform can create environments cheaply. Add `pipeline/branch/create.sh`,
`pipeline/branch/deploy.sh` and `pipeline/branch/remove.sh`, add `closed` to the
`pull_request` types in `.github/workflows/pipeline.yml`, and read how the
scripts and the environment's name work in `.tropis/README.md` under
*The pipeline*.

### One pipeline for every project

Every project now runs the same stages, in this order: framework checks, sanity
checks, unit and seam tests, integration tests, end-to-end tests, then deploy.
You fill a stage by adding `pipeline/<stage>.sh`; a stage you have not filled is
empty and passes. A change that touches only prose and Tropis's own files runs
the framework checks alone. Nothing deploys unless every stage passed or was
empty, and a cancelled run never deploys. Each run ends with a summary naming
every stage as run, empty or skipped, and why a deploy was held.

You can run any stage on your machine exactly as CI runs it, with
`node .tropis/scripts/pipeline.mjs run <stage>`. On GitHub the stages run as
separate jobs, the four test stages side by side. Tropis replaces its copy of
the pipeline on every update; if you want to change the pipeline itself, copy
`.github/workflows/tropis-pipeline.yml` to
`.github/workflows/project-pipeline.yml`, point `.github/workflows/pipeline.yml`
at it, and `/update` tells you whenever Tropis's version changes.

From now on, a release that changes the order of the stages or when a deploy is
allowed counts as one you must act on by hand.

### Each pull request can have its own environment

With the three scripts from step 2 in place, a branch with an open pull request
gets an environment named after it. It is created when the pull request opens,
deployed to on every push whose stages all passed, and removed when the pull
request closes, merged or not. A push to your main branch still deploys to the
one shared environment, and a branch with no pull request gets none. Deploys to
one environment never overlap: a waiting deploy is replaced by a newer one. To
work out a branch's environment name or deploy a branch by hand, see
`.tropis/README.md` under *The pipeline*.

### Model picks compare only like with like

`/refresh-model-tiers` now ranks one model above another only on scores measured
the same way — the same benchmark version, harness and effort setting, in a
period when the benchmark did not change — and takes every figure from its
primary source. Benchmarks your tools publish themselves, such as Cursor's
CursorBench, now count as evidence, marked as published by the tool's own maker.
A model with no comparable score is still listed, marked unconfirmed, so nothing
your tool offers is missing when you dispatch. Prices are gone from the picks:
how fast a model uses up a plan's limits is not published in a form you can
compare across tools, so that choice is yours when you dispatch. Where a shared
benchmark reports how many tokens each model uses per task, the picks show it.
Your current picks keep working; run `/refresh-model-tiers` to have them placed
the new way.

### Smaller corrections

- When an agent is asked to merge a pull request on a host that requires no
  check, it now waits for the checks to finish rather than turning on
  auto-merge, which would merge at once.

Checked on the release candidate: no

## [0.4.1] — 2026-10-21

Your project's README can now stay up to date without anyone remembering to
edit it: Tropis rewrites it as a whole page when you ask, tells you when it has
fallen behind, and brings it up to date before each release. From the next
release on, you also update a project by typing `/update`.

### After updating: what to do by hand

**1. Take this release the old way.** A project gets `/update` only by taking
this release. In a Tropis clone, check out this release's tag and run
`node scripts/take-version.mjs <project>`, where `<project>` is the path to your
project.

**2. Let your README be committed straight to main.** Without this, the warning
an agent sees when it commits says a refreshed README belongs on a branch. Open
`.tropis/hooks/framework-commit-check.sh`, find `may_go_to_main` in the block
marked as yours, and add `README\.md$|` right after `RELEASES\.md$|`.

**3. Choose how much Tropis does with your README.** Until you choose,
Tropis only reports what is behind and never changes the page. Run
`/refresh-readme writes`, `/refresh-readme suggests` or `/refresh-readme manual`,
explained under the next heading.

### Keep your README current with /refresh-readme

`/refresh-readme` brings your README up to date as a whole page, section by
section, against a list of the sections it should have. Tropis ships that list;
you can keep your own copy in `docs/readme/skeleton.md`, which updates never
touch, and `/update` tells you when Tropis's default changes. You choose how much
it does:

- `writes`: it rewrites the sections that are behind, shows you each one with
  the reason, and commits only when you say yes.
- `suggests`: it only reports what is behind. Choose this if you write your
  README yourself.
- `manual`: Tropis stays out of your README entirely.

Plans no longer edit the README a change at a time. The one exception is a plan
that removes or renames something the README names: it corrects that mention
and nothing else.

### You hear when your README has fallen behind

Unless you chose `manual`, `/next` and the backlog board say when the README was
last brought up to date and name the features shipped since. They say nothing
when nothing has shipped.

### /release brings your README up to date first

Unless you chose `manual`, `/release` runs `/refresh-readme` before it drafts
the notes. If the README is still behind, because you said no to the rewrite or
Tropis only reports, it names the sections that are behind and asks whether to
release anyway.

### Update with one command: /update

From the next release on, type `/update` in your project. It fetches the newest
Tropis release from where your project's copy came from and shows whether taking
it is safe. On your yes it takes the release on a new branch `update/<version>`,
does the by-hand steps the notes do not mark optional, and commits. Optional
steps are listed at the end for you. Say no, or decline a release it advises
against, and your project stays as it was. The first time, it asks where your
copy of Tropis came from.

If your project ships its own releases, `/release` now starts a by-hand step a
project may skip with "Optional:", so `/update` knows which steps to leave to
the person.

### Smaller corrections

- The backlog board's closing notes no longer include a paragraph about another
  project's backlog; they now say only what holds for any project.

Checked on the release candidate: no

## [0.4.0] — 2026-10-20

This release makes the framework quieter and more accurate: hooks stop warning about
commands you are not running, an update tells you about every file it skips, and the
model choices you make for your project survive updates. A few changes need a few
minutes of your time after updating; they come first.

### After updating: what to do by hand

**1. Run `/refresh-model-tiers` once.** Your project's choice of which AI model to use for
each kind of plan used to live in `.claude/framework/model-tiers.md`, a file every update
replaces, so your choices could be overwritten. They now live in `docs/model-picks.md`,
which updates never touch. Until you run the command, `/dispatch` prints its prompts
without suggesting a model and reminds you to run it. If you had edited `model-tiers.md`
yourself, the update leaves the new version beside it as `model-tiers.md.new`: copy your
model table, its `Last verified` date and any notes into `docs/model-picks.md`, then
replace `model-tiers.md` with the `.new` file.

**2. Check two commands you fill in.** `/manual-check` and `/release` each have a section
your project fills in with its own details. The markers around those sections changed, so
filling one in no longer leaves a stray half-comment behind. Open
`.claude/commands/manual-check.md` and `.claude/commands/release.md` and look at each
section. If you never filled one in, a leftover line ending in `-->` may sit just under
the new marker; delete it.

**3. If you want agents to keep leaving AI-tool credit out of commits, say so.** The
framework no longer tells agents to remove lines such as "Co-Authored-By" or "Generated
with" from commits and pull requests. To keep them out, add a line to your project's
`CLAUDE.md`, for example: "Never add Co-Authored-By or generated-with lines to commits or
pull requests."

**4. If you wrote project details into a framework document, move them.** If you edited
`.claude/framework/commit-format.md` or `.claude/framework/workflow.md` to add your
commit scopes, whether anything stops a push to `main`, or which optional workflow
sections you keep, the update leaves a `.new` copy beside the file. Move your text to
your project's `CLAUDE.md`, then replace the file with its `.new` copy.

### Hooks warn only when they should

The warnings that appear when an agent commits or merges no longer go off just because a
command mentions `git commit` or `gh pr merge`, for example in a search or inside a
commit message. They now react only when that command is actually being run.

When an agent commits straight to `main`, the warning now covers everything your workflow
says belongs on a branch, including commands and your own code, not just rules and
framework documents. What may still go straight to `main` is a list you control at the
top of `.tropis/hooks/framework-commit-check.sh`. Out of the box it is the backlog,
`RELEASES.md` and anything under `docs/`.

If you write your own hooks, the script that decides whether a command is really being
run is available to them as `.tropis/hooks/command-at-position.py`.

### Updates tell you about every file they skip

If you deleted a file the framework ships, an update now lists it under *Needs a
decision* every time, so you can decide whether you still want it gone. Before, the
update skipped it without a word unless that file had changed in the new release.

If you update with `--from` (because your project has no record of which version it
installed), any shipped file you are missing is now added and listed under *Added*,
instead of quietly skipped. Delete any you do not want afterwards.

### Your own setup steps for new worktrees

If a plan's separate working copy needs more than the framework's own install before its
tests can run, such as fetching a submodule or installing your project's dependencies,
list every command in order, one per line, in `.claude/worktree-setup.txt`, including
`npm --prefix .tropis ci`. The prompt `/dispatch` prints then tells the agent to run your
commands instead of only the framework's install. Without the file nothing changes, and
updates never touch it.

### Crediting the AI tool in commits is now your choice

The framework no longer tells agents to remove lines such as "Co-Authored-By" or
"Generated with" from commits and pull requests, so each project decides. To keep the old
behaviour, see step 3 above.

### Text you write about your project goes in your CLAUDE.md

The commit format and workflow documents used to ask you to write some project details
into them: your list of commit scopes, whether anything stops a push to `main`, and which
optional workflow sections you keep. Every update replaces those documents, so writing in
them made the framework's installed-files check fail and left a `.new` copy at the next
update. Both documents now ask you to write those details in your project's own
`CLAUDE.md`. If you had written in them, see step 4 above.

### Fewer small findings clutter the backlog

Agents are now told when a finding from a review or check does not need its own backlog
entry: an improvement the next agent would make anyway, or a minor bug that normal work
would catch. They note in one line why they dropped it. A bug that would fail without
anyone noticing is still always recorded. `/idea` and `/capture-learning` apply this
before adding an entry for something an agent found itself.

### Suggestions you send back to the framework are grouped by purpose

The list where your project collects improvements to send back to the framework (the
upstream queue) now groups changes that only make sense together under one dated entry,
as indented parts. Changes that merely share a topic stay separate. `/capture-learning`
checks the list first and adds a related change to its existing entry, `/flush-upstream`
shows you whole entries and opens one pull request for each, and `/next` reports the
count as "entries" rather than "lessons".

### `/release` drafts notes your readers can act on

If your project uses `/release`, it now drafts notes in the shape of these: a short
summary, then what readers must do by hand after updating, then one section per change
saying what they get, with small fixes as one-line bullets. It explains your project's
internal terms in plain words, leaves out changes that make no difference to your readers
and tells you which it left out, and checks that every file path it names is where your
readers actually have that file. Notes that built up in `[Unreleased]` as changes
landed are rewritten to that shape, not only added to.

### Smaller corrections

- `/dispatch` no longer asks a plan to list rule files the rules command never creates.
- The planning rule now uses the same words for a plan's working copy, "execute here",
  that `/dispatch` requires, so plans written from the rule no longer get refused.
- The `CLAUDE.md` template now describes correctly how Claude Code and Cursor each load
  area rules.
- `/feature` explains how to park an entry without changing its status.

Checked on the release candidate: no

## [0.3.1] — 2026-10-16

### The backlog on one page

`npm --prefix .tropis run board` writes every open backlog entry to one page to open in
a browser, grouped by bands the project keeps. `/refresh-board` walks through banding
and refreshing it. With bands written, `/next` suggests by those bands; with none
written, `/next` is unchanged. This is not a breaking change. A project taking this
release copies `.tropis/templates/backlog-bands.yaml` to `docs/backlog-board/bands.yaml`
before banding.

### A project can ask whether to update

Before taking a release, `node scripts/check-version.mjs <project>` from a Tropis
checkout at that tag tells the project whether taking it is safe, safe with these
steps, or not now, and why. It writes nothing in the project: it takes the release in a
scratch copy and runs the project's checks there. A release that changes the
framework's package file needs the network to check. If the project's checks already
fail before the update, the answer is not now as well, so get them passing first. This
is not a breaking change.

Checked on the release candidate: no

## [0.3.0] — 2026-10-16

### Commands a project fills in no longer count as edited

- **Breaking.** The project-specific lines of `/next`, `/idea` and `/feature` now sit in
  project-owned blocks, with defaults that work in a set-up project: `/next` runs
  `npm --prefix .tropis run next`, and `/idea` and `/feature` run the project's checks
  (`npm --prefix .tropis test`) instead of asking for a catalog-document generator the
  setup never installs.
- A project that had replaced the placeholders gets a `.new` for each of those commands
  on this update. Merge by taking the `.new` and putting your own line inside the block,
  then delete the `.new`.
- A project that had left those commands as shipped gets them replaced, with no `.new`.
- From then on, changes inside the block survive updates and keep the checks green.

Checked on the release candidate: no

## [0.2.0] — 2026-10-16

### The framework moves to `.tropis/`

- **Breaking.** A project on `v0.1.0`, or on an install from `main` that still holds the
  framework in `.framework/`, takes this release to move it.
- Check out this release in your Tropis clone and run
  `node scripts/take-version.mjs <project> --from v0.1.0 --accept-breaking`. An install
  that already has a record needs no `--from`.
- Fix each file the command lists as still naming `.framework/`, starting with
  `CLAUDE.md` and `AGENTS.md`.
- Where it names `.claude/rule-additions/<n>.md.old`, move the lines you added into
  `.claude/rule-additions/<n>.md` and delete the `.old` file.
- Run `npm --prefix .tropis install` and `npm --prefix .tropis test`, then commit.

### A project can take a new version

- Check out the release tag in a Tropis clone and run
  `node scripts/take-version.mjs <project>` from it. The project must have no
  uncommitted changes, and the command never commits. A file you had changed is
  left in place and the new text is written beside it as `<path>.new`: merge
  that into the file and delete it. Your own hook entries and other settings in
  `.claude/settings.json` are kept. A breaking release asks for
  `--accept-breaking` after you read its notes.
- `npm --prefix .tropis test` now also fails when a framework file was edited after it
  was installed, naming the file. Put a project's own change in a project-owned block,
  a rule additions file or a file of its own.
- Not breaking. This is the first release with the command.

### A shipped rule's area is yours to change

- The text of each shipped rule is in `.tropis/rules/` and its area — the files it
  governs — is in `.claude/rule-areas.json`, which is yours. Change an area there, run
  `npm --prefix .tropis run rules`, and the Claude Code and Cursor files are written.
  Your own rules stay in `.claude/rules/` with their own `paths:` header.
  `npm --prefix .tropis run rules -- --check` and the project's checks fail while a
  generated file is out of date or was edited by hand.
- The command is `rules`; `rules:cursor` is gone. Cursor files are now written in the form
  measured to reach a Cursor agent.
- Part of the breaking move above: a `v0.1.0` project's areas are read from its rules'
  `paths:` headers, so an area you widened is kept.

### A project can add to a shipped rule

- Write `.claude/rule-additions/<name>.md` — plain text, no header, named after the
  shipped rule — then run `npm --prefix .tropis run rules`. The additions follow the
  shipped text in the one Claude Code file and the one Cursor file, and win where they
  contradict. Never edit the shipped text in `.tropis/rules/` or a generated file.
  Additions to a framework document go in the project's own `CLAUDE.md`.
- Not breaking. A project without an additions file gets the same generated files as
  before.

### A flush reaches the framework as pull requests

- `/flush-upstream` now puts each queued line to you, flush, hold or decline, and opens
  one pull request per line against the framework — on its repository if you can push
  there, otherwise on your fork. A capability arrives shaped, with its value and
  criteria written with you in the sitting. It needs `gh` signed in.
- Not breaking.

### The framework is called Tropis

- The framework now has a name: Tropis, the Ancient Greek word for a ship's keel. The
  README says why. Its repository is `https://github.com/fcapurso/tropis`; the old
  address redirects there.
- A project's `.tropis/README.md` may name the old address; it keeps working.

### Correction to 0.1.0's notes

- `npm --prefix .framework test` runs three checks in a set-up project: that every
  backlog entry has its required fields, that every rule has a `paths:` header, and that
  the framework is where the setup put it. The 0.1.0 notes said it also checks plans and
  their review records; it does not yet.

Checked on the release candidate: no

## [0.1.0] — 2026-10-15

The first release: the framework as it stands.

### Setting a project up

- `scripts/set-up-project.sh` sets the framework up inside your project's own
  repository: rules, commands and hook wiring in `.claude/`, the framework's code and
  checks in `.framework/`, the backlog at the root. All of it is committed, so a clone or
  a worktree is a working copy, and an exported copy of your project carries none of it.
- `/bootstrap` runs the setup, then a shaping conversation that writes the project
  brief, the first backlog entries, the entry file and the first rules.

### Working with it

- In Claude Code each rule loads when the agent first touches a file in its area. Cursor
  receives the workflow and a generated copy of the rules, but no area rule reaches a
  Cursor agent yet.
- `/idea`, `/feature` and `/next` keep the backlog; `/dispatch` hands a plan to an agent
  working in its own worktree; `/capture-learning` routes what a change taught;
  `/release` drafts release notes and never releases.
- `npm --prefix .framework test` runs checks that fail when the backlog, the rules, the
  plans and their review records stop agreeing.

### What you need

- `git`, `bash`, `python3` and `node` on your machine, and Claude Code or Cursor.

Checked on the release candidate: no

---
