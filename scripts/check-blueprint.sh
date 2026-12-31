#!/usr/bin/env bash
# Shared machinery: no part of this file is project-owned.
#
# Checks this blueprint's committed content the way a set-up project would meet it.
#
# The blueprint has no test runner of its own (framework/DECISIONS.md), so this uses the
# tools a set-up project gets: it stages HEAD in a temporary directory, links the test
# tools, and runs check-conformance.sh with INSTRUCTIONS set — so
# besides proving every guard can fail, the clean baseline runs every guard over the
# rules, framework documents and commands that actually ship. Then it runs the guards that
# check this repository itself, which skip on a project-shaped tree, and shows each can
# fail. Read the last line: it is the verdict.
#
# Usage, from anywhere:
#   bash scripts/check-blueprint.sh
#   bash scripts/check-blueprint.sh --guard <name>
#     runs one guard from guards/, from HEAD, where the full run runs it: a guard in
#     FRAMEWORK_GUARDS against the export, any other against a clean composed project.
#
# Its test tools are exactly what templates/package-lock.json pins at HEAD, the lockfile
# setup gives every project, so the versions a release was checked with are the versions
# its projects install. They are installed into .self-check/ (ignored by git) on first use
# and again whenever the package file or the lockfile changes. `npm ci` refuses a lockfile
# that no longer matches templates/package.json, so a change to the package file fails the
# self-check until the lockfile is regenerated with
# `npm install --package-lock-only --ignore-scripts` from a copy of the package file.
# NODE_MODULES=<a folder holding jest and yaml> uses those instead.
# Installed with --ignore-scripts: the package's prepare script installs a project's git hooks, and this is not a project.
#
# Only committed content is checked. Commit first.
#
# Every run that counts against the self-check writes its output to a file. A run that is
# a problem keeps it, in .self-check/logs/<UTC time>-<commit>/ (LOGS overrides the
# folder); any other run deletes it, so a passing self-check leaves nothing. The last
# lines of a red verdict name the folder, and on GitHub Actions print each log there.

set -euo pipefail

usage() {
  echo "Usage: bash scripts/check-blueprint.sh [--guard <name>]" >&2
  exit 2
}
GUARD=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --guard)
      { [ "$#" -ge 2 ] && [ -n "$2" ] && [ -z "$GUARD" ]; } || usage
      GUARD="$2"
      shift 2
      ;;
    *) usage ;;
  esac
done
GUARD="${GUARD#guards/}"
GUARD="${GUARD%.test.js}"

BP="$(cd "$(dirname "$0")/.." && pwd)"
if [ -n "${NODE_MODULES:-}" ]; then
  NM="$(cd "$NODE_MODULES" && pwd)"
else
  TOOLS="$BP/.self-check"
  mkdir -p "$TOOLS"
  git -C "$BP" show HEAD:templates/package.json > "$TOOLS/package.json.next"
  git -C "$BP" show HEAD:templates/package-lock.json > "$TOOLS/package-lock.json.next"
  if ! cmp -s "$TOOLS/package.json.next" "$TOOLS/package.json" \
     || ! cmp -s "$TOOLS/package-lock.json.next" "$TOOLS/package-lock.json" \
     || [ ! -x "$TOOLS/node_modules/.bin/jest" ]; then
    mv "$TOOLS/package.json.next" "$TOOLS/package.json"
    mv "$TOOLS/package-lock.json.next" "$TOOLS/package-lock.json"
    echo "Installing the self-check's test tools from templates/package-lock.json…"
    npm ci --prefix "$TOOLS" --ignore-scripts --no-audit --no-fund --loglevel=error >/dev/null
  else
    rm "$TOOLS/package.json.next" "$TOOLS/package-lock.json.next"
  fi
  NM="$TOOLS/node_modules"
fi
if [ ! -x "$NM/.bin/jest" ]; then
  echo "No jest under $NM." >&2
  exit 2
fi

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/blueprint-check-XXXXXX")"
RUNLOG="$(mktemp "${TMPDIR:-/tmp}/blueprint-run-XXXXXX")"
LOGS="${LOGS:-$BP/.self-check/logs/$(date -u +%Y%m%dT%H%M%SZ)-$(git -C "$BP" rev-parse --short HEAD)}"
export LOGS
cleanup() {
  cd /
  rm -f "$RUNLOG"
  rm -rf "$STAGE"
  if [ -n "${FULL:-}" ]; then rm -rf "$FULL" "$FULL.index"; fi
}
trap cleanup EXIT

git -C "$BP" archive HEAD | tar -x -C "$STAGE"
# A second copy of HEAD with the export-ignored paths kept, for guards that must see what
# the export hides. A temporary index leaves the checkout's own index and tree alone.
FULL="$(mktemp -d "${TMPDIR:-/tmp}/blueprint-full-XXXXXX")"
GIT_INDEX_FILE="$FULL.index" git -C "$BP" read-tree HEAD
GIT_INDEX_FILE="$FULL.index" git -C "$BP" checkout-index -a --prefix="$FULL/"
rm -f "$FULL.index"
# The guards are ES modules; a set-up project says so in its .tropis/package.json.
# And it runs them with the template's Jest config — which also keeps the test roots out of the
# command line, where Jest's --roots takes every argument after it as another root and
# swallows the guard name each conformance case passes.
echo '{"type":"module"}' > "$STAGE/package.json"
cp "$STAGE/templates/framework-jest.config.js" "$STAGE/jest.config.js"
ln -s "$NM" "$STAGE/node_modules"

# Guards that check the framework repository itself skip on the project-shaped tree
# check-conformance.sh builds, so they run here, on HEAD as staged. The list is explicit:
# a guard that calls isBlueprintTree and is missing from it is an error, and a listed
# guard that does not exist fails to run. TROPIS_EXPECT_FRAMEWORK turns a skip into a
# failure, and each guard must also fail on a planted defect.
FRAMEWORK_GUARDS="operator-page-closeout readme-usable private-material dependency-overrides contributing-page rule-incidents backlog-words user-docs-repeats workflow-background decision-titles own-workflow-permissions"

cd "$STAGE"

# one_guard <name>: run guards/<name>.test.js where the full run runs it, its output on
# stdout, then one verdict line. Returns the guard's status, or 2 when HEAD has no such guard.
one_guard() {
  local name="$1" tree where status
  if [ ! -f "$STAGE/guards/$name.test.js" ]; then
    echo "No guard $name: guards/$name.test.js is not in HEAD." >&2
    return 2
  fi
  case " $FRAMEWORK_GUARDS " in
    *" $name "*)
      if [ "$name" = private-material ]; then
        tree="$FULL"; where="the full copy of HEAD"
      else
        tree="$STAGE"; where="the export of HEAD"
      fi
      if FRAMEWORK_ROOT="$tree" TROPIS_EXPECT_FRAMEWORK=1 \
        node --experimental-vm-modules "$NM/.bin/jest" --config "$STAGE/jest.config.js" \
        "guards/$name.test.js"; then status=0; else status=$?; fi
      ;;
    *)
      where="a clean composed project"
      if INSTRUCTIONS="$STAGE" FIXTURES="$STAGE/fixtures" SCRIPTS="$STAGE/scripts" \
        TEST_CMD="node --experimental-vm-modules $NM/.bin/jest --config $STAGE/jest.config.js" \
        GUARD="$name" bash "$STAGE/scripts/check-conformance.sh"; then status=0; else status=$?; fi
      ;;
  esac
  if [ "$status" -eq 0 ]; then
    echo "Guard $name passed against $where."
  else
    echo "Guard $name FAILED against $where."
  fi
  return "$status"
}

if [ -n "$GUARD" ]; then
  echo "Checking $(git -C "$BP" rev-parse --short HEAD) of $BP: guard $GUARD"
  echo
  if one_guard "$GUARD"; then exit 0; else exit $?; fi
fi

echo "Checking $(git -C "$BP" rev-parse --short HEAD) of $BP"
echo
set +e
INSTRUCTIONS="$STAGE" FIXTURES="$STAGE/fixtures" SCRIPTS="$STAGE/scripts" \
  TEST_CMD="node --experimental-vm-modules $NM/.bin/jest --config $STAGE/jest.config.js" \
  bash "$STAGE/scripts/check-conformance.sh"
conformance=$?
set -e

framework=0
echo
echo "Framework repository: its own guards must pass here and fail on a planted defect"
echo
# run_guard <tree> <guard>: the output is left in $RUNLOG for the caller to keep or drop.
run_guard() {
  FRAMEWORK_ROOT="$1" TROPIS_EXPECT_FRAMEWORK=1 \
    node --experimental-vm-modules "$NM/.bin/jest" --config "$STAGE/jest.config.js" \
    "guards/$2.test.js" >"$RUNLOG" 2>&1
}
# keep_log <guard> <what>: the last run's output becomes $LOGS/framework-<guard>-<what>.log.
# Runs are numbered so two plants of one kind keep both.
kept=0
keep_log() {
  kept=$((kept + 1))
  local what
  what="$(printf '%s' "$2" | tr -c 'A-Za-z0-9\n' '-')"
  mkdir -p "$LOGS"
  cp "$RUNLOG" "$LOGS/framework-$1-$what-$kept.log"
}
for f in guards/*.test.js; do
  name="$(basename "$f" .test.js)"
  if grep -q isBlueprintTree "$f"; then
    case " $FRAMEWORK_GUARDS " in
      *" $name "*) ;;
      *) echo "  UNLISTED    $name calls isBlueprintTree; add it to FRAMEWORK_GUARDS"; framework=1 ;;
    esac
  fi
done
# plant <guard> <file> [line to delete]: with no line, the file is removed.
plant() {
  local guard="$1" file="$2" line="${3:-}" tree
  if ! run_guard "$STAGE" "$guard"; then
    keep_log "$guard" "clean"
    echo "  FAILED      $guard fails on the framework repository"; framework=1; return
  fi
  tree="$(mktemp -d "${TMPDIR:-/tmp}/blueprint-plant-XXXXXX")"
  cp -R "$STAGE/." "$tree/"
  if [ -n "$line" ]; then
    grep -vF -- "$line" "$tree/$file" > "$tree/$file.new" || true
    mv "$tree/$file.new" "$tree/$file"
  else
    rm -f "$tree/$file"
  fi
  if run_guard "$tree" "$guard"; then
    keep_log "$guard" "$file planted"
    echo "  NOT CAUGHT  $guard passed with $file planted"; framework=1
  else
    echo "  caught      $guard: $file planted"
  fi
  rm -rf "$tree"
}
plant operator-page-closeout framework/workflow.md "A plan does not patch it"
plant operator-page-closeout framework/workflow.md
plant readme-usable README.md "## What is Tropis?"
plant readme-usable framework/workflow.md
plant contributing-page CONTRIBUTING.md
plant contributing-page CONTRIBUTING.md "A pull request from a fork runs the pipeline once the maintainer approves the run."
plant dependency-overrides templates/package.json '"test-exclude": "^8.0.0"'
plant rule-incidents rules/incidents/planning.md
plant user-docs-repeats docs/user/troubleshooting.md
plant rule-incidents rules/tests.md '.tropis/rules/incidents/tests.md#two-polling-cases-that-lost-to-a-busy-machine'
plant workflow-background framework/workflow-background.md
plant workflow-background framework/workflow.md '(Background: FW-037.)'
plant decision-titles framework/DECISIONS.md
plant decision-titles framework/DECISIONS.md '**Covers:** model tiers, picks, subscriptions, per-use billing, API keys, team members, reviewers'
plant own-workflow-permissions .github/workflows/try-candidate.yml '      contents: read'

# plant_repeat: copy a paragraph of the operator guide onto a page under docs/user and
# expect user-docs-repeats to fail.
plant_repeat() {
  local tree
  tree="$(mktemp -d "${TMPDIR:-/tmp}/blueprint-plant-XXXXXX")"
  cp -R "$STAGE/." "$tree/"
  awk 'BEGIN { RS = "" } /^An agent creates every branch/ { print; exit }' "$tree/templates/README.md" \
    | sed '1s/^/\n/' >> "$tree/docs/user/reference.md"
  if run_guard "$tree" user-docs-repeats; then
    keep_log user-docs-repeats "a repeat planted"
    echo "  NOT CAUGHT  user-docs-repeats passed with a repeated paragraph planted"; framework=1
  else
    echo "  caught      user-docs-repeats: docs/user/reference.md planted"
  fi
  rm -rf "$tree"
}
plant_repeat

# plant_word: append a line with an old word to a copy and expect backlog-words to fail.
plant_word() {
  local tree
  if ! run_guard "$STAGE" backlog-words; then
    keep_log backlog-words "clean"
    echo "  FAILED      backlog-words fails on the framework repository"; framework=1; return
  fi
  tree="$(mktemp -d "${TMPDIR:-/tmp}/blueprint-plant-XXXXXX")"
  cp -R "$STAGE/." "$tree/"
  printf 'Pick an arc.\n' >> "$tree/commands/next.md"
  if run_guard "$tree" backlog-words; then
    keep_log backlog-words "an arc planted"
    echo "  NOT CAUGHT  backlog-words passed with an arc planted"; framework=1
  else
    echo "  caught      backlog-words: commands/next.md planted"
  fi
  rm -rf "$tree"
}
plant_word

# plant_add <kind> <text>: append a line to a file under an export-ignored path of the
# full copy and expect private-material to fail. The text is assembled by the caller so
# that this script does not match its own patterns.
plant_add() {
  local kind="$1" text="$2" file="docs/superpowers/specs/planted-private-material.md" tree
  tree="$(mktemp -d "${TMPDIR:-/tmp}/blueprint-plant-XXXXXX")"
  cp -R "$FULL/." "$tree/"
  mkdir -p "$tree/docs/superpowers/specs"
  printf 'first line\n%s\n' "$text" >> "$tree/$file"
  if run_guard "$tree" private-material; then
    keep_log private-material "$kind planted"
    echo "  NOT CAUGHT  private-material passed with a $kind planted"; framework=1
  else
    if grep -qF "$file:2: $kind" "$RUNLOG"; then
      echo "  caught      private-material: $kind planted in $file:2"
    else
      keep_log private-material "$kind not named"
      echo "  NOT NAMED   private-material failed on a $kind but did not name $file:2"; framework=1
    fi
  fi
  rm -rf "$tree"
}
if run_guard "$FULL" private-material; then
  echo "  passed      private-material on the full copy of HEAD"
else
  keep_log private-material "full copy"
  echo "  FAILED      private-material fails on the full copy of HEAD"; framework=1
fi
# The /absorb-flush command exists only under .claude/, which the export leaves out, so its
# guard checks the command's text only here, on the full copy.
if run_guard "$FULL" absorb-flush; then
  echo "  passed      absorb-flush on the full copy of HEAD"
else
  keep_log absorb-flush "full copy"
  echo "  FAILED      absorb-flush fails on the full copy of HEAD"; framework=1
fi
# This repository's /release is under .claude/ too: the release guard checks its notes-file
# block only here, on the full copy.
if run_guard "$FULL" release; then
  echo "  passed      release on the full copy of HEAD"
else
  keep_log release "full copy"
  echo "  FAILED      release fails on the full copy of HEAD"; framework=1
fi
plant_add "home path" "/Us""ers/alice/notes"
plant_add "hostname" "run on alice-Mac""Book-Pro"
plant_add "hostname" "run on alice-lap""top.lo""cal"
plant_add "Atlassian site" "see acme.atlas""sian.net"
plant_add "session id" "id 123e4567-e89b-12d3-a456-4266141""74000"
plant_add "session id" "id session_""0123456789abcdefABCD"
plant_add "email" "mail alice@corp""mail.com"

echo
echo "One guard alone: --guard must run a project guard and a framework guard on a clean tree"
echo
for name in rule-delivery readme-usable; do
  if one_guard "$name" >"$RUNLOG" 2>&1; then
    echo "  ok          --guard $name"
  else
    keep_log "$name" "one guard alone"
    echo "  FAILED      --guard $name fails on a clean tree"; framework=1
  fi
done
if one_guard no-such-guard >"$RUNLOG" 2>&1; then status=0; else status=$?; fi
if [ "$status" -eq 2 ]; then
  echo "  ok          --guard no-such-guard exits 2"
else
  echo "  FAILED      --guard no-such-guard exited $status, not 2"; framework=1
fi

echo
if [ "$conformance" -eq 0 ] && [ "$framework" -eq 0 ]; then
  echo "Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed."
else
  echo "Output of each failing run: $LOGS"
  [ "$conformance" -ne 0 ] && echo "Self-check FAILED: conformance or the clean baseline (above)."
  if [ "$framework" -ne 0 ]; then
    if [ "${GITHUB_ACTIONS:-}" = true ]; then
      for log in "$LOGS"/framework-*.log; do
        [ -f "$log" ] || continue
        echo "::group::$(basename "$log")"
        cat "$log"
        echo "::endgroup::"
      done
    fi
    echo "Self-check FAILED: the framework repository's own guards (above)."
  fi
  exit 1
fi
