#!/usr/bin/env bash
# The framework's self-check: the source folders checked as the next release.
# It also leaves the line and branch coverage of scripts/ in coverage/unit/lcov.info: the
# clean baseline's, counting the scripts its guards start as child processes (FW-134).
# With TROPIS_TEST_FILE naming one guard, as replay-tests.mjs passes it, it runs that
# guard alone from committed HEAD.
set -euo pipefail
case "${TROPIS_TEST_FILE:-}" in
  guards/*.test.js)
    name="${TROPIS_TEST_FILE#guards/}"
    exec bash scripts/check-blueprint.sh --guard "${name%.test.js}"
    ;;
esac
COVERAGE="$PWD/coverage/unit" bash scripts/check-blueprint.sh
