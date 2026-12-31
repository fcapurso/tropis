#!/usr/bin/env bash
# Shared machinery: no part of this file is project-owned.
#
# Sets this framework up inside a project's own repository: rules, framework documents,
# commands and hook wiring in .claude/, the framework's code in .tropis/, the entry
# file and the backlog at the root, the skeleton of the product's user documentation in
# docs/user/ unless that folder exists, and the lines that keep all of it out of an
# exported copy. Every command the framework offers then runs from .tropis/. The
# last step writes .tropis/installed.json.
#
# Refuses, changing nothing, when anything it would write is already there — a second
# run, or a project with its own CLAUDE.md — and when the project holds the framework
# in the layout this release no longer takes. Never commits.
#
# With a display name, setup writes it to .tropis/project.json, names the package after it
# and puts it at the head of the operator guide.
#
# --version vX.Y.Z and --source <url or path> record what setup cannot find itself. A
# version is only ever a release tag: a copy with none records "unknown", never a commit
# hash, and a source is recorded only when it is an origin, a given value, or a git
# repository. Setup still succeeds then and says on stderr what to record, with
# record-installed.mjs, because /update cannot use an unknown version or a missing source.
#
# Usage: bash <framework>/scripts/set-up-project.sh <project-root> [<display name>]
#          [--version vX.Y.Z] [--source <url or path>]

set -euo pipefail

BP="$(cd "$(dirname "$0")/.." && pwd)"

given_version=""
given_source=""
positional=()
while [ "$#" -gt 0 ]; do
  case "$1" in
    --version|--source)
      opt="$1"
      if [ "$#" -lt 2 ]; then
        echo "set-up-project: $opt needs a value." >&2
        exit 1
      fi
      if [ "$opt" = "--version" ]; then given_version="$2"; else given_source="$2"; fi
      shift 2
      ;;
    --*)
      echo "set-up-project: unknown option $1." >&2
      exit 1
      ;;
    *)
      positional+=("$1")
      shift
      ;;
  esac
done
if [ -n "$given_version" ] && ! printf '%s' "$given_version" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$'; then
  echo "set-up-project: --version $given_version is not a version like vX.Y.Z." >&2
  exit 1
fi

PROJECT="$(cd "${positional[0]:?usage: set-up-project.sh <project-root> [<display name>] [--version vX.Y.Z] [--source <url or path>]}" && pwd -P)"
name="${positional[1]:-}"

top=$(git -C "$PROJECT" rev-parse --show-toplevel 2>/dev/null || true)
if [ -z "$top" ] || [ "$(cd "$top" && pwd -P)" != "$PROJECT" ]; then
  echo "set-up-project: $PROJECT is not the root of a git repository. Run git init there first." >&2
  exit 1
fi

if [ -e "$PROJECT/.framework" ]; then
  echo "set-up-project: $PROJECT holds the framework in .framework/, a layout this release no longer takes. Remove .framework/, commit, and run this again." >&2
  exit 1
fi

present=()
for t in .claude/rules .claude/rule-areas.json .claude/framework .claude/commands .claude/settings.json \
         .tropis CLAUDE.md AGENTS.md feature-catalog.yaml \
         docs/verification docs/verification-log.md; do
  if [ -e "$PROJECT/$t" ]; then present+=("$t"); fi
done
if [ "${#present[@]}" -gt 0 ]; then
  echo "set-up-project: nothing changed — already present in $PROJECT:" >&2
  printf '  %s\n' "${present[@]}" >&2
  echo "Move them aside, run this again, then merge your own content back in." >&2
  exit 1
fi

mkdir -p "$PROJECT"/.claude/rules "$PROJECT"/.claude/framework "$PROJECT"/.claude/commands \
         "$PROJECT"/.tropis/rules "$PROJECT"/.tropis/hooks "$PROJECT"/.tropis/scripts \
         "$PROJECT"/.tropis/guards "$PROJECT"/.tropis/templates "$PROJECT"/docs

# Shipped rule texts live in .tropis/; their areas are the project's own data in
# .claude/rule-areas.json; generate-rules.mjs writes the files agents read, and the
# installed record is written after it. The incident records behind the rules ship beside
# them, in a subfolder nothing that writes or loads a rule reads.
cp "$BP"/rules/*.md "$PROJECT/.tropis/rules/"
mkdir -p "$PROJECT/.tropis/rules/incidents"
cp "$BP"/rules/incidents/*.md "$PROJECT/.tropis/rules/incidents/"
cp "$BP"/templates/rule-areas.json "$PROJECT/.claude/rule-areas.json"
cp "$BP"/framework/*.md "$PROJECT/.claude/framework/"
cp "$BP"/commands/*.md "$PROJECT/.claude/commands/"
cp "$BP"/templates/settings.json "$PROJECT/.claude/settings.json"

# The install lists are the one place each set is named; check-conformance.sh builds the
# project the guards test from the same two files, so what ships is what is checked.
while read -r f; do
  if [ -n "$f" ]; then cp "$BP/scripts/$f" "$PROJECT/.tropis/hooks/"; fi
done < "$BP/scripts/installed-hooks.txt"
while read -r f; do
  if [ -n "$f" ]; then cp "$BP/scripts/$f" "$PROJECT/.tropis/scripts/"; fi
done < "$BP/scripts/installed-scripts.txt"
chmod +x "$PROJECT"/.tropis/hooks/*.sh "$PROJECT"/.tropis/scripts/*.sh

mkdir -p "$PROJECT/.github/workflows"
cp "$BP"/templates/github/*.yml "$PROJECT/.github/workflows/"
# Copied with every secret for every script; a project that has its list keeps to it.
if [ -f "$PROJECT/pipeline/secrets.txt" ]; then
  (cd "$PROJECT" && node .tropis/scripts/stage-secrets.mjs write)
fi

cp "$BP"/guards/catalog-entries.test.js "$BP"/guards/rule-areas.test.js \
   "$BP"/guards/rules-generated.test.js "$BP"/guards/installed-files.test.js \
   "$BP"/guards/entry-file.test.js "$BP"/guards/framework-integrity.test.js \
   "$BP"/guards/doc-currency.test.js "$BP"/guards/review-record.test.js \
   "$BP"/guards/plan-dispatchable.test.js "$BP"/guards/catalog-drift.test.js \
   "$BP"/guards/rule-claims.test.js "$BP"/guards/flush-drained.test.js \
   "$BP"/guards/workflow-triggers.test.js "$BP"/guards/own-workflow-runners.test.js \
   "$BP"/guards/own-workflow-uploads.test.js \
   "$BP"/guards/dependency-licences.test.js "$BP"/guards/architecture-page.test.js \
   "$BP"/guards/test-coverage-file.test.js "$BP"/guards/stored-data-file.test.js \
   "$BP"/guards/user-docs-translations.test.js "$BP"/guards/end-to-end-reach.test.js \
   "$BP"/guards/stage-secrets.test.js \
   "$PROJECT/.tropis/guards/"
cp "$BP"/templates/project-layout.test.js "$PROJECT/.tropis/guards/"
cp "$BP"/templates/framework-jest.config.js "$PROJECT/.tropis/jest.config.js"
# The operator guide carries the display name, or the folder's name when there is none.
node -e '
const fs = require("node:fs");
const value = process.argv[3];
const text = fs.readFileSync(process.argv[1], "utf8");
fs.writeFileSync(process.argv[2], text.replaceAll("{{PROJECT_NAME}}", () => value));
' "$BP/templates/README.md" "$PROJECT/.tropis/README.md" "${name:-$(basename "$PROJECT")}"
# The project's settings: its name, when given, that only listed pictures stay, and the
# secrets' names that are no password.
node --input-type=module -e '
import { pathToFileURL } from "node:url";
const [script, name] = process.argv.slice(1);
const { FIRST_NOT_PASSWORDS } = await import(pathToFileURL(script).href);
const settings = { ...(name ? { name } : {}), evidence: { onlyListedPictures: true, notPasswords: FIRST_NOT_PASSWORDS } };
process.stdout.write(`${JSON.stringify(settings, null, 2)}\n`);
' "$BP/scripts/evidence-check.mjs" "$name" > "$PROJECT/.tropis/project.json"
cp "$BP"/templates/project-brief.md "$BP"/templates/readme-skeleton.md "$BP"/templates/readme-skeleton-closed.md \
   "$PROJECT/.tropis/templates/"
# Under another name than its source: beside the other templates README.md would read as theirs.
cp "$BP/templates/README.md" "$PROJECT/.tropis/templates/operator-guide.md"
cp "$BP"/templates/pipeline-caller.yml "$BP"/templates/staging-caller.yml "$BP"/templates/one-test-caller.yml \
   "$BP"/templates/workflow-triggers.yaml "$BP"/templates/branch-list.sh \
   "$BP"/templates/end-to-end-reach.txt "$BP"/templates/stage-secrets.txt \
   "$BP"/templates/allowed-licences.yaml "$BP"/templates/test-strategy.md \
   "$BP"/templates/architecture.md "$BP"/templates/architecture-generator.mjs \
   "$BP"/templates/test-coverage.yaml "$BP"/templates/prose.txt "$BP"/templates/optional-features.yaml \
   "$BP"/templates/github/main-branch-ruleset.json "$BP"/templates/github/release-tag-ruleset.json \
   "$PROJECT/.tropis/templates/"
# The one shipped workflow that starts by itself is recorded with the project's own.
(cd "$PROJECT" && node .tropis/scripts/saved-secrets.mjs record) || echo "set-up-project: the framework checks fail until that entry is there." >&2
cp "$BP"/templates/backlog-board.html "$BP"/templates/backlog-bands.yaml "$BP"/templates/testing-page.html \
   "$PROJECT/.tropis/templates/"
# The site generator for the product's user documentation, installed only when it is
# built or previewed, and the documentation's skeleton, unless the project has its own.
mkdir -p "$PROJECT/.tropis/docs-site"
cp -R "$BP"/templates/docs-site/. "$PROJECT/.tropis/docs-site/"
if [ ! -e "$PROJECT/docs/user" ]; then
  mkdir -p "$PROJECT/docs/user"
  cp -R "$BP"/templates/user-docs/. "$PROJECT/docs/user/"
fi
mkdir -p "$PROJECT/docs/backlog-board"
cp "$BP"/templates/backlog-bands.yaml "$PROJECT/docs/backlog-board/bands.yaml"
# Bytes outside a-z and 0-9 become hyphens on any platform; a name with none falls back to the folder's.
slugify() { LC_ALL=C tr '[:upper:]' '[:lower:]' | LC_ALL=C sed 's/[^a-z0-9]\{1,\}/-/g; s/^-//; s/-$//'; }
slug=""
if [ -n "$name" ]; then slug=$(printf '%s' "$name" | slugify); fi
if [ -z "$slug" ]; then slug=$(basename "$PROJECT" | slugify); fi
sed "s/PROJECT_SLUG/$slug/" "$BP/templates/package.json" > "$PROJECT/.tropis/package.json"
sed "s/PROJECT_SLUG/$slug/" "$BP/templates/package-lock.json" > "$PROJECT/.tropis/package-lock.json"

cp "$BP"/templates/AGENTS.md "$PROJECT/AGENTS.md"
cp "$BP"/templates/CLAUDE.md "$PROJECT/CLAUDE.md"
cp "$BP"/templates/catalog.yaml "$PROJECT/feature-catalog.yaml"
mkdir -p "$PROJECT/docs/verification"
cp "$BP"/templates/verification/README.md "$PROJECT/docs/verification/README.md"

# Appended once, never replacing the project's own lines. A line with a leading slash
# and the same line without one count as the same line.
append_once() {
  local file="$PROJECT/$1" line="$2"
  if [ -f "$file" ] && { grep -qxF -- "/${line#/}" "$file" || grep -qxF -- "${line#/}" "$file"; }; then
    return 0
  fi
  if [ -s "$file" ] && [ -n "$(tail -c1 "$file")" ]; then printf '\n' >> "$file"; fi
  printf '%s\n' "$line" >> "$file"
}
# Put first in the file instead of last, for a line that must lose to the project's own: in
# an ignore file the last match wins. Compared as it stands: the project's /.env covers no
# .env deeper in the project.
prepend_once() {
  local file="$PROJECT/$1" line="$2" rest=""
  if [ -f "$file" ]; then
    if grep -qxF -- "$line" "$file"; then return 0; fi
    rest=$(cat "$file"; printf x)
  fi
  printf '%s\n%s' "$line" "${rest%x}" > "$file"
}
# An export-ignore line for $1, anchored to the root. Skipped when the project already has
# a line for that path, with or without the slash, that sets, unsets (-export-ignore) or
# unspecifies (!export-ignore) the attribute: a later line wins, so appending would undo
# a path the project keeps in its exports.
export_ignore_once() {
  local path="${1#/}"
  if [ -f "$PROJECT/.gitattributes" ] && awk -v p="$path" '
      { f = $1; sub(/^\//, "", f) }
      f == p { for (i = 2; i <= NF; i++) if ($i ~ /^[-!]?export-ignore$/) found = 1 }
      END { exit !found }' "$PROJECT/.gitattributes"; then
    return 0
  fi
  append_once .gitattributes "/$path export-ignore"
}
append_once .gitignore '.tropis/node_modules/'
append_once .gitignore '.tropis/docs-site/node_modules/'
append_once .gitignore '.claude/settings.local.json'
append_once .gitignore 'docs/backlog-board/index.html'
append_once .gitignore 'docs/testing/'
append_once .gitignore 'coverage/'
append_once .gitignore 'end-to-end-evidence/'
append_once .gitignore 'integration-evidence/'
append_once .gitignore 'test-results/'
append_once .gitignore '.auth/'
# First, so that a project's own line that keeps one, such as !.env.test, still wins; the
# example file last, so that it is kept under a wider line the project has, such as .env*.
prepend_once .gitignore '.env.*'
prepend_once .gitignore '.env'
append_once .gitignore '!.env.example'
append_once .gitattributes '# The framework and its planning material: kept out of any exported copy (git archive).'
for p in .claude/ .tropis/ CLAUDE.md AGENTS.md feature-catalog.yaml \
         docs/superpowers/ docs/backlog-board/ docs/verification/ docs/project-brief.md docs/readme/ \
         docs/BLUEPRINT-UPSTREAM.md; do
  export_ignore_once "$p"
done

node "$PROJECT/.tropis/scripts/generate-rules.mjs"

# The copy counts as a git repository only when it is that repository's top level: a copy
# nested inside another repository would otherwise take that one's tags and origin.
bp_top=$(git -C "$BP" rev-parse --show-toplevel 2>/dev/null || true)
own_repo=""
if [ -n "$bp_top" ] && [ "$(cd "$bp_top" && pwd -P)" = "$(cd "$BP" && pwd -P)" ]; then own_repo=1; fi
version="$given_version"
if [ -z "$version" ] && [ -n "$own_repo" ]; then
  version=$(git -C "$BP" describe --tags --match 'v[0-9]*' 2>/dev/null || true)
fi
[ -n "$version" ] || version=unknown
# Where the next update fetches from: the given source, the checkout's origin, or its
# own path when it is a git repository that was not cloned (a local copy, a probe).
# A folder that is not one cannot be fetched from, so it is never recorded.
framework_source="$given_source"
if [ -z "$framework_source" ] && [ -n "$own_repo" ]; then
  framework_source=$(git -C "$BP" remote get-url origin 2>/dev/null || true)
  [ -n "$framework_source" ] || framework_source=$(cd "$BP" && pwd -P)
fi
if [ -n "$framework_source" ]; then
  node "$PROJECT/.tropis/scripts/record-installed.mjs" "$version" "$framework_source"
else
  node "$PROJECT/.tropis/scripts/record-installed.mjs" "$version"
fi

if [ "$version" = unknown ]; then
  last=$(grep -m1 -E '^## \[[0-9]+\.[0-9]+\.[0-9]+\] — ' "$BP/RELEASES.md" 2>/dev/null \
    | sed -E 's/^## \[([0-9]+\.[0-9]+\.[0-9]+)\].*/v\1/' || true)
  notes=""
  if [ -n "$last" ]; then notes=" Its release notes last released $last."; fi
  echo "set-up-project: no version recorded — $BP has no release tag.$notes Record the version it holds: node .tropis/scripts/record-installed.mjs <version> [<source>]" >&2
fi
if [ -z "$framework_source" ]; then
  echo "set-up-project: no source recorded — $BP is not a git repository and has no origin. Record where Tropis comes from: node .tropis/scripts/record-installed.mjs <version> <source>" >&2
fi

echo "Set the framework up in $PROJECT."
echo "Next, from there: npm --prefix .tropis ci, then npm --prefix .tropis test, then commit."
