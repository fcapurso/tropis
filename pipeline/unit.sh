#!/usr/bin/env bash
# The framework's self-check: the source folders checked as the next release.
# It also leaves Jest's coverage report of the clean baseline in coverage/unit/.
set -euo pipefail
COVERAGE="$PWD/coverage/unit" bash scripts/check-blueprint.sh
