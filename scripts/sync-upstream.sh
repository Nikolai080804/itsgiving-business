#!/bin/bash
# Fetches updates from the original (github.com/gazijarin/itsgiving) and merges them here.
#
#   scripts/sync-upstream.sh          show what is new, then merge
#   scripts/sync-upstream.sh --check  only show
#
# Our code lives in its own folders, so merges normally go through without conflicts. The README is the
# one file both have: ours stays, and docs/original-readme.md becomes a copy of the new original.
# Never pushes anything.
set -euo pipefail
cd "$(dirname "$0")/.."

PORTED_FILE=scripts/upstream-ported.txt   # her commit our gesture logic was last compared with

git remote get-url upstream >/dev/null 2>&1 || git remote add upstream https://github.com/gazijarin/itsgiving.git
git fetch --quiet upstream

new=$(git rev-list --count HEAD..upstream/main)
if [ "$new" -eq 0 ]; then
  echo "Up to date with the original."
else
  echo "$new new commit(s) in the original:"
  git log --oneline HEAD..upstream/main
  echo
  git diff --stat HEAD...upstream/main
fi

if [ "$new" -gt 0 ] && [ "${1:-}" != "--check" ]; then
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo; echo "You have uncommitted changes. Commit them first, then run this again."; exit 1
  fi
  # Stops before the commit, also without conflicts, so that the README can be put right first.
  git merge --no-commit --no-ff upstream/main >/dev/null || true
  if ! git rev-parse --quiet --verify MERGE_HEAD >/dev/null; then
    echo; echo "The merge did not start. Nothing changed."; exit 1
  fi
  git checkout --quiet HEAD -- README.md
  if git cat-file -e upstream/main:README.md 2>/dev/null; then
    git show upstream/main:README.md > docs/original-readme.md
    git add docs/original-readme.md
  fi
  conflicts=$(git ls-files --unmerged | cut -f2 | sort -u)
  if [ -n "$conflicts" ]; then
    git merge --abort
    echo; echo "The merge has conflicts and was undone. Nothing changed. Ask Claude to merge it by hand:"; echo "$conflicts"; exit 1
  fi
  git commit --quiet -m "Merge updates from the original"
  echo "Merged. README.md is still ours, the original's is in docs/original-readme.md."
fi

# Merging brings her Python program up to date. The extension has its own TypeScript version of the
# gesture logic, so changes there must be carried over by hand.
ported=$(cat "$PORTED_FILE")
if ! git diff --quiet "$ported" upstream/main -- its_giving_v2.py; then
  echo
  echo "Her gesture logic changed since we last carried it over ($ported)."
  echo "See:  git diff $ported upstream/main -- its_giving_v2.py"
  echo "Then: port it to extension/src/core/gestures/ and write the new commit into $PORTED_FILE."
fi
