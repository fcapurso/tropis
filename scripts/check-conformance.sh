#!/usr/bin/env bash
# Shared machinery: no part of this file is project-owned.
#
# Proves every guard can fail.
#
# For each planted defect: compose the fixture tree, point the guards at it, and require
# the guard to fail. Then run the clean baseline and require every guard to pass.
#
# A guard that has only ever passed may be correct, or may be checking nothing. These two
# look identical until you make it fail on purpose.
#
# Run by check-blueprint.sh, which stages the blueprint and sets the paths below.

set -uo pipefail

TEST_CMD="${TEST_CMD:-npm test --}"
FIXTURES="${FIXTURES:-fixtures}"
SCRIPTS="${SCRIPTS:-scripts}"
WORK="${TMPDIR:-/tmp}/conformance-$$"

# Where the output of a run that counts against the self-check is kept. Each run writes
# to RUNLOG; a run that is a problem moves it to $LOGS/<name>.log, any other is deleted,
# so a passing run creates no folder. check-blueprint.sh sets LOGS to a folder per run.
LOGS="${LOGS:-${TMPDIR:-/tmp}/conformance-logs-$$}"
RUNLOG="${TMPDIR:-/tmp}/conformance-run-$$.log"

# Set by check-blueprint.sh to a blueprint checkout. Its shipped instruction layer then
# replaces the base fixture's stubs, so the clean baseline reads the real rules, framework
# documents and commands. Unset, the base fixture's stubs are what is tested.
INSTRUCTIONS="${INSTRUCTIONS:-}"

# Set by check-blueprint.sh --guard: one guard to run against the clean project; nothing else runs.
GUARD="${GUARD:-}"

# COVERAGE=<folder>: the clean baseline also writes its line and branch coverage of
# scripts/ there as lcov.info, an absolute path, counting the child processes the guards
# start. Unset or empty, the baseline runs exactly as without it.
# Not passed on to the runs: a guard that runs this script itself would inherit it.
COVERAGE="${COVERAGE:-}"
export -n COVERAGE

# defect directory : guard filename fragment
CASES="${CASES:-
orphan-rule:rule-areas
stale-architecture-page:architecture-page
stale-verification:doc-currency
missing-review:review-record
unfilled-placeholder:review-record
unrouted-learnings:review-record
tests-unlisted:review-record
replay-passes:review-record
hand-edited-rule:rules-generated
orphan-addition:rules-generated
stale-addition:rules-generated
edited-framework-file:installed-files
plain-reply:rule-delivery
unpromoted-delivery:catalog-drift
future-dated-plan:catalog-drift
silent-shelf:catalog-drift
silent-drop:catalog-drift
undispatchable-plan:plan-dispatchable
unpaired-projection:plan-dispatchable
test-mark-without-reason:plan-dispatchable
claimed-plan-without-checkouts:plan-dispatchable
incomplete-entry:catalog-entries
idea-omits-a-field:catalog-entries
duplicate-id:catalog-entries
dangling-after:catalog-entries
order-cycle:catalog-entries
shipped-with-blocker:catalog-entries
superseded-shipped:catalog-entries
shelved-not-true:catalog-entries
shelf-on-building:catalog-entries
spike-with-modules:catalog-entries
missing-module:catalog-entries
dangling-covers-tag:catalog-entries
missing-tag-folder:catalog-entries
entry-file-not-pointer:entry-file
entry-agents-is-symlink:entry-file
entry-agents-is-import:entry-file
dangling-reference:framework-integrity
unasserted-clause:rule-claims
clause-unknown-entry:rule-claims
orphan-assertion:rule-claims
undrained-flush:flush-drained
unrecorded-trigger:workflow-triggers
unapproved-upload:own-workflow-uploads
disallowed-licence:dependency-licences
unwatched-endpoint:test-coverage-file
unsampled-release:stored-data-file
untranslated-page:user-docs-translations
unreachable-end-to-end-test:end-to-end-reach
}"

fail=0

# keep <name>: the last run's output becomes $LOGS/<name>.log.
keep() {
  mkdir -p "$LOGS"
  mv "$RUNLOG" "$LOGS/$1.log"
}

# The duplication this exists to prevent, checked before anything runs: if the base
# fixture grows its own copy of a shipped script again, the run below stops proving
# anything about what ships.
strays=$(find "$FIXTURES/base" -name '*.sh' 2>/dev/null || true)
if [ -n "$strays" ]; then
  echo "The base fixture carries its own scripts. It must not — they shadow the ones that ship:"
  printf '  %s\n' $strays
  echo "Delete them; compose() copies the shipped scripts in."
  exit 1
fi

# What the setup installs from the blueprint, laid over the base fixture: the shipped
# rule texts and their areas, framework documents, commands, hook wiring and entry-file
# template. The rule files agents read are generated afterwards, by compose(), with the
# shipped generator.
install_instructions() {
  cp "$INSTRUCTIONS"/rules/*.md "$WORK/.tropis/rules/"
  cp "$INSTRUCTIONS"/templates/rule-areas.json "$WORK/.claude/rule-areas.json"
  cp "$INSTRUCTIONS"/templates/settings.json "$WORK/.claude/settings.json"
  cp "$INSTRUCTIONS"/framework/*.md "$WORK/.claude/framework/"
  cp "$INSTRUCTIONS"/commands/*.md "$WORK/.claude/commands/"
  cp "$INSTRUCTIONS"/templates/AGENTS.md "$WORK/AGENTS.md"
  cp "$INSTRUCTIONS"/templates/CLAUDE.md "$WORK/CLAUDE.md"
}

# The base fixture deliberately carries no scripts of its own: the hooks under test are
# the ones that ship, copied in here. A fixture that kept its own copies would be checked
# instead of them, and a fix applied to one would not be applied to the other — which is
# exactly how a hook shipped for six weeks looking for its rules in the wrong place while
# the conformance run passed against a corrected copy.
#
# Order matters. The shipped hooks and scripts land in .tropis/hooks/ and
# .tropis/scripts/ after the base and before the defect overlay,
# so a defect that plants a broken hook still wins.
compose() {
  rm -rf "$WORK"
  cp -R "$FIXTURES/base" "$WORK"
  mkdir -p "$WORK/.tropis/hooks" "$WORK/.tropis/scripts"
  while read -r f; do
    [ -n "$f" ] || continue
    cp "$SCRIPTS/$f" "$WORK/.tropis/hooks/"
  done < "$SCRIPTS/installed-hooks.txt"
  while read -r f; do
    [ -n "$f" ] || continue
    cp "$SCRIPTS/$f" "$WORK/.tropis/scripts/"
  done < "$SCRIPTS/installed-scripts.txt"
  echo '{"type":"module"}' > "$WORK/.tropis/package.json"
  [ -n "$INSTRUCTIONS" ] && install_instructions
  node "$WORK/.tropis/scripts/generate-rules.mjs" >/dev/null
  node "$WORK/.tropis/scripts/record-installed.mjs" conformance >/dev/null
  [ -n "${1:-}" ] && cp -R "$FIXTURES/defects/$1/." "$WORK/"
  return 0
}

# One guard alone, against the clean project, its output on the terminal. The exit status
# is the guard's.
if [ -n "$GUARD" ]; then
  compose ""
  FRAMEWORK_ROOT="$WORK" $TEST_CMD "guards/$GUARD.test.js"
  status=$?
  rm -rf "$WORK"
  exit "$status"
fi

echo "Conformance: every guard must fail on its planted defect"
echo

# A guard is credited with a catch only if it passes the clean project first. One that
# fails there — a syntax error, a runner that cannot load it, a path that does not
# resolve — would fail on the planted defect too, for a reason that has nothing to do
# with it. Five such failures were once reported as catches; the clean baseline below
# still said otherwise, but every line above it was wrong.
for case in $CASES; do
  defect="${case%%:*}"
  guard="${case##*:}"
  compose ""
  if ! FRAMEWORK_ROOT="$WORK" $TEST_CMD "$guard" >"$RUNLOG" 2>&1; then
    keep "$defect-cannot-run"
    printf '  CANNOT RUN  %-22s %s fails on the clean project, so its failure proves nothing\n' "$defect" "$guard"
    fail=$((fail + 1))
    continue
  fi
  rm -f "$RUNLOG"
  compose "$defect"
  if FRAMEWORK_ROOT="$WORK" $TEST_CMD "$guard" >"$RUNLOG" 2>&1; then
    keep "$defect-not-caught"
    printf '  NOT CAUGHT  %-22s %s passed against a broken project\n' "$defect" "$guard"
    fail=$((fail + 1))
  else
    rm -f "$RUNLOG"
    printf '  caught      %-22s %s\n' "$defect" "$guard"
  fi
done

echo
echo "Clean baseline: every guard must pass"
compose ""
# Coverage is Node's own: every process of the run, the guards' child processes included,
# writes raw V8 coverage into $RAW, and .github/scripts/v8-coverage-lcov.mjs turns it into
# lcov.info for scripts/. Jest's own coverage would see only the guards' own process.
RAW=""
COVERAGE_ENV=()
if [ -n "$COVERAGE" ]; then
  if RAW="$(mktemp -d "${TMPDIR:-/tmp}/conformance-v8-XXXXXX")"; then
    COVERAGE_ENV=(NODE_V8_COVERAGE="$RAW")
  else
    RAW=""
    echo "  FAILED      no folder for the coverage run: no report is written"
    fail=$((fail + 1))
  fi
fi
# The ${a[@]+...} form: bash before 4.4 calls an empty array unbound under set -u.
if env ${COVERAGE_ENV[@]+"${COVERAGE_ENV[@]}"} FRAMEWORK_ROOT="$WORK" $TEST_CMD >"$RUNLOG" 2>&1; then
  rm -f "$RUNLOG"
  echo "  ok          clean baseline"
else
  keep clean-baseline
  echo "  FAILED      clean baseline — a guard fails on a project with nothing wrong"
  names=$(grep -E '^  ● ' "$LOGS/clean-baseline.log" | sort -u | sed 's/^  ●/              ●/' || true)
  if [ -n "$names" ]; then
    printf '%s\n' "$names"
  else
    tail -n 20 "$LOGS/clean-baseline.log" | sed 's/^/              /'
  fi
  fail=$((fail + 1))
fi

rm -rf "$WORK"
rm -f "$RUNLOG"
if [ -n "$RAW" ]; then
  node "$INSTRUCTIONS/.github/scripts/v8-coverage-lcov.mjs" --raw "$RAW" --scripts "$SCRIPTS" \
    --out "$COVERAGE" --tools "$INSTRUCTIONS/node_modules" || fail=$((fail + 1))
  rm -rf "$RAW"
fi

echo
if [ "$fail" -gt 0 ]; then
  echo "Output of each failing run: $LOGS"
  if [ "${GITHUB_ACTIONS:-}" = true ]; then
    for log in "$LOGS"/*.log; do
      [ -f "$log" ] || continue
      echo "::group::$(basename "$log")"
      cat "$log"
      echo "::endgroup::"
    done
  fi
  echo "$fail problem(s). A guard that cannot fail is not evidence."
  exit 1
fi
echo "Every guard caught its defect and passed the clean baseline."
exit 0
