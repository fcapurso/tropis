#!/usr/bin/env bash
# The project owns this file once it is copied to pipeline/branch/list.sh. Fill it
# so that `pipeline.mjs branch sweep` can remove the environment of a pull request
# whose close did not: one closed in merge conflict, or one whose removal failed.
#
# The contract:
# - Print the name of each environment that exists now, one per line, on stdout,
#   and nothing else on stdout. Blank lines and lines starting with # are ignored.
# - Send everything else, your own messages and any tool's output, to stderr (>&2).
# - Never print a permanent environment's name: the names in
#   pipeline/branch/permanent.txt, or the defaults when that file is absent. The
#   sweep keeps them anyway, but a list of only branch environments is the contract.
# - Exit non-zero when the environments cannot be listed. The sweep then removes
#   nothing and fails, rather than reading an empty list as "none exist".
# - It runs from the project root after pipeline/install.sh, with the stage's
#   secrets in its environment, as the other scripts in pipeline/branch/ do.
#
# Until it is filled it fails, so a copy left unfilled sweeps nothing and says so.

echo "pipeline/branch/list.sh: list your environments here, one name per line on stdout" >&2
exit 1
