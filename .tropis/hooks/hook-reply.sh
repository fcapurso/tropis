#!/usr/bin/env bash
# Shared machinery: no part of this file is project-owned.
# hook-reply.sh — sourced by every PreToolUse hook that speaks to the agent.
#
# A hook's plain stdout reaches no agent: Claude Code drops it. What reaches the agent
# is one JSON object, hookSpecificOutput.additionalContext — measured on 2026-10-09 in
# the project this framework came from, in Claude Code 2.1.260, 2.1.289 and 2.1.295;
# the table is in .claude/rules/harness-scripts.md. This file is the only place that
# shape is written, so a second agent tool's shape would be written here too.
#
#   . "$(dirname "${BASH_SOURCE[0]}")/hook-reply.sh"
#   reply_on_exit
#
# After reply_on_exit, the hook prints as it always did; everything it printed is sent as
# one reply when it exits, and nothing at all is sent when it printed nothing. Its exit
# status is untouched.
#
# The reply never answers "allow": a hook that does has approved whatever it saw. The one
# permission it may answer is "ask", through reply_ask, which puts the call in front of a
# person. Claude Code does not hear "agent_message", so it is not sent either.
#
# Do not choose a shape by detecting the tool: the one shape is written here, once.

# reply_context <text> — print <text> as a reply the agent receives.
reply_context() {
  printf '%s' "$1" | python3 -c '
import json, sys
text = sys.stdin.read()
print(json.dumps({
    "hookSpecificOutput": {"hookEventName": sys.argv[1], "additionalContext": text},
}))' "${_hook_reply_event:-PreToolUse}"
}

# reply_ask <reason> — print the reply that has a person decide on the call. Claude Code
# shows them the reason; where nobody can answer, as in `claude -p`, the call does not run
# and the agent receives the reason (measured on 2026-12-30, Claude Code 2.1.358).
reply_ask() {
  printf '%s' "$1" | python3 -c '
import json, sys
print(json.dumps({
    "hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask",
                           "permissionDecisionReason": sys.stdin.read()},
}))'
}

# reply_on_exit [event] — capture everything printed from here on, and send it as one
# reply. The event defaults to PreToolUse. The buffer's name needs no per-installation
# prefix: mktemp makes it unique.
reply_on_exit() {
  _hook_reply_event="${1:-PreToolUse}"
  _hook_reply_buf=$(mktemp "${TMPDIR:-/tmp}/hook-reply.XXXXXX")
  exec 3>&1 >"$_hook_reply_buf"
  trap '_hook_reply_flush' EXIT
}

_hook_reply_flush() {
  exec 1>&3 3>&-
  if [ -s "$_hook_reply_buf" ]; then
    reply_context "$(cat "$_hook_reply_buf")"
  fi
  rm -f "$_hook_reply_buf"
}
