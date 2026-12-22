#!/usr/bin/env bash
# Shared machinery: no part of this file is project-owned.
# capture-at-merge.sh — PreToolUse hook for Bash.
#
# Fires when a plan's branch takes the merge token (merge-token.mjs take), which
# every merge runs first, on every host and from every session, so it fires even
# where the merge itself happens in a browser. Surfaces the routing questions
# that the review record's "Learnings routed" section owes, and points at the
# documentation closeout table. settings.json carries no `if` for it: this
# script decides alone, and exits silently for any other command or holder.

set -u

payload=$(cat)
. "$(dirname "${BASH_SOURCE[0]}")/hook-reply.sh"
reply_on_exit

# The reply goes through hook-reply.sh, measured to reach Claude Code — see
# .claude/rules/harness-scripts.md. No tool gate: the one reply is sent whatever
# runs this.

command=$(printf '%s' "$payload" | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('command', '') or '')
except Exception:
    print('')
" 2>/dev/null || echo "")

# The token's take at command position (command-at-position.py): installed, the
# script is run from .tropis/scripts/; in the framework's source, from scripts/.
printf '%s' "$command" | python3 "$(dirname "${BASH_SOURCE[0]}")/command-at-position.py" \
  'node .tropis/scripts/merge-token.mjs take' 'node scripts/merge-token.mjs take' || exit 0

# The holder is --holder's value where the command names one (a wake's command
# runs from another checkout and must), otherwise the checked-out branch, as
# merge-token.mjs itself decides. Only a plan's branch owes a review record: a
# claim or the paperwork queue takes the token too.
holder_re='--holder[= ]+([^ ;&|]+)'
if [[ "$command" =~ $holder_re ]]; then
  holder="${BASH_REMATCH[1]}"
else
  holder=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
fi
[[ "$holder" == plan/* ]] || exit 0

cat <<'EOF'
Taking the merge token for a plan — what did it teach, and what did it build?

- What did this teach that is true beyond this plan?
- What did it build — a command, a guard, a script — that a set-up project would want? That owes an upstream queue entry, exactly as a lesson does.
- Where was it written: a rule, a decision record, the blueprint upstream, a backlog item?
- If nothing generalises, say so in the review record's Learnings routed section rather than leaving it blank.
- The doc-closeout table applies now too — see .claude/framework/workflow.md.
- If you wrote this plan and built it yourself, a fresh agent has to have reviewed the
  work: nothing merges before it reports (.claude/framework/workflow.md, The fresh review).
- The Review record is owed BEFORE this merge, on the plan file, written by whoever
  merges, with every finding as fixed or as kept with the reason. If you are self-merging
  a plan you were handed, no separate reviewer is coming and the record is still yours to
  write. A plan whose handover is on main and has no record turns the suite red, and
  not on your branch: on the next one to rebase.
EOF

script_dir=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# Installed at .tropis/hooks/, two levels below the project root.
project_root=$(CDPATH= cd -- "$script_dir/../.." && pwd)
# Prefer git toplevel when available
if toplevel=$(git rev-parse --show-toplevel 2>/dev/null); then
  project_root="$toplevel"
fi
branch="$holder"
plans_dir="$project_root/docs/superpowers/plans"

if [ -d "$plans_dir" ] && [[ "$branch" == plan/* ]]; then
  # Installed, plan-binding.js is in .tropis/scripts/, beside this hook's .tropis/hooks/;
  # in the framework's source both are in scripts/.
  binding="$script_dir/../scripts/plan-binding.js"
  [ -f "$binding" ] || binding="$script_dir/plan-binding.js"
  # A quoted heredoc reaches node byte for byte. The program used to sit in single
  # quotes with every backslash doubled, which made it a syntax error that 2>/dev/null
  # hid, so no Delivers list was ever printed.
  node --input-type=module - "$branch" "$plans_dir" "$binding" <<'JS' 2>/dev/null || true
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [branch, plansDir, binding] = process.argv.slice(2);
try {
  // The reader the plan check uses, so the two cannot disagree about a plan.
  const { extractSection, deliversIds } = await import(pathToFileURL(binding).href);
  // The branch plan/<slug> carries docs/superpowers/plans/<yyyy-mm-dd>-<slug>.md.
  const suffix = branch.replace(/^plan\//, "");
  const files = readdirSync(plansDir).filter((f) => f.slice(11) === suffix + ".md");
  if (files.length !== 1) {
    throw new Error(files.length === 0
      ? "no plan is named after the branch"
      : "more than one plan is named after the branch");
  }
  const markdown = readFileSync(join(plansDir, files[0]), "utf8");
  const missing = extractSection(markdown.replace(/<!--[\s\S]*?-->/g, ""), "Delivers") == null;
  const ids = deliversIds(markdown, files[0]);
  process.stdout.write("\nDelivers (promote before merge):\n");
  if (missing) process.stdout.write("- (missing ## Delivers heading)\n");
  else if (ids.length === 0) process.stdout.write("- None.\n");
  else for (const id of ids) process.stdout.write("- " + id + " — is it shipped?\n");
} catch (e) {
  process.stdout.write("\nDelivers: could not read the plan for " + branch + " (" + e.message + ")\n");
}
JS
fi

exit 0
