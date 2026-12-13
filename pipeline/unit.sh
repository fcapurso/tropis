#!/usr/bin/env bash
# The framework's self-check: the source folders checked as the next release.
# It also leaves Jest's coverage report of the clean baseline in coverage/unit/.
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
