#!/usr/bin/env bash
# Shared machinery: no part of this file is project-owned.
# secrets-at-commit.sh — PreToolUse hook for Bash.
#
# Refuses a `git commit` that adds one of the project's own secrets, a value of an .env
# file git ignores, or a known kind of key; and asks about one that gives a text to
# something named password, secret or token. Before a push a secret is still only on this
# computer, and taking it out is enough. commit-secrets.mjs does the search and writes the
# message, which names files and lines and never a value.
#
# When the search cannot run the commit goes on and the agent is told: a hook that stopped
# every commit where Node.js is missing would be taken out, and the pull request's own
# search still stands behind it. It is wired once, with no `if` (harness-scripts.md).

set -u

payload=$(cat)
here=$(dirname "${BASH_SOURCE[0]}")
. "$here/hook-reply.sh"

command=$(printf '%s' "$payload" | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('command', '') or '')
except Exception:
    print('')
" 2>/dev/null || echo "")
printf '%s' "$command" | python3 "$here/command-at-position.py" 'git commit' || exit 0

# In .tropis/scripts/ beside a project's .tropis/hooks/, and beside this file in the
# framework's own scripts/.
search="$here/../scripts/commit-secrets.mjs"
[ -f "$search" ] || search="$here/commit-secrets.mjs"
said=$(printf '%s' "$payload" | node "$search" hook 2>/dev/null)
status=$?

case $status in
  0) ;;
  2)
    printf '%s\n' "$said" >&2
    exit 2
    ;;
  3) reply_ask "$said" ;;
  *)
    reply_context "What this commit adds was not all searched for secrets (${said:-the search could not start}).
Read the diff yourself for passwords, keys and values from an .env file. If you find one,
take it out before anything is pushed."
    ;;
esac
exit 0
