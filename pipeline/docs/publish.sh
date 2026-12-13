#!/usr/bin/env bash
# Tropis's own upload for `user-docs.mjs publish`: writes the built folder it is given
# to the gh-pages branch, which GitHub Pages serves. It replaces each top-level entry the
# folder holds (the version's folder, latest/, index.html, versions.json) and keeps every
# other path, so each earlier version's folder stays published. One commit on the
# branch's tip, or a first commit with no parent where the branch does not exist yet.
# It pushes to `origin`, or to the remote TROPIS_DOCS_REMOTE names (the tests use one).
#
# Run from the project root, as `user-docs.mjs publish` runs it: the checkout's own
# credentials push, and actions/checkout keeps those for the main worktree only, so the
# push is made from here, never from the scratch worktree.
set -euo pipefail

src="${1:?usage: publish.sh <built folder>}"
if [ ! -f "$src/versions.json" ]; then
  echo "publish.sh: $src holds no versions.json: build the documentation into it first." >&2
  exit 1
fi
remote="${TROPIS_DOCS_REMOTE:-origin}"

# A branch that does not exist yet makes the fetch fail: that is no base, not an error.
base=
if git fetch -q "$remote" refs/heads/gh-pages 2> /dev/null; then
  base=$(git rev-parse FETCH_HEAD)
fi

site=$(mktemp -d)
rmdir "$site"
cleanup() {
  git worktree remove --force "$site" 2> /dev/null || rm -rf "$site"
  git worktree prune
}
trap cleanup EXIT
git worktree add -q --detach "$site" "${base:-HEAD}"
if [ -z "$base" ]; then
  git -C "$site" rm -rqf --ignore-unmatch .
  find "$site" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
fi

entries=()
for path in "$src"/* "$src"/.[!.]*; do
  [ -e "$path" ] || continue
  entry=$(basename "$path")
  rm -rf "${site:?}/$entry"
  cp -R "$path" "$site/"
  entries+=("$entry")
done
touch "$site/.nojekyll"
list=$(IFS=,; echo "${entries[*]}" | sed 's/,/, /g')

git -C "$site" add -A
tree=$(git -C "$site" write-tree)
if [ -n "$base" ] && [ "$tree" = "$(git rev-parse "$base^{tree}")" ]; then
  echo "publish.sh: gh-pages already holds this documentation."
  exit 0
fi

export GIT_AUTHOR_NAME="${GIT_AUTHOR_NAME:-github-actions[bot]}"
export GIT_AUTHOR_EMAIL="${GIT_AUTHOR_EMAIL:-41898282+github-actions[bot]@users.noreply.github.com}"
export GIT_COMMITTER_NAME="${GIT_COMMITTER_NAME:-github-actions[bot]}"
export GIT_COMMITTER_EMAIL="${GIT_COMMITTER_EMAIL:-41898282+github-actions[bot]@users.noreply.github.com}"
commit=$(git commit-tree "$tree" ${base:+-p "$base"} -m "docs: publish $list")

git push -q "$remote" "$commit:refs/heads/gh-pages"
echo "publish.sh: pushed $(git rev-parse --short "$commit") to gh-pages: $list."
