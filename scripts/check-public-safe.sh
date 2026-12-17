#!/bin/sh
# The repository is PUBLIC. This guard keeps personal and internal details out of the tracked files.
#
# Built-in (generic) patterns: an absolute path into a home directory, a hidden local tool folder, and the placeholder
# addresses used by local agent commits.
#
# Extra patterns for the owner's own private names (employer domains, internal system names) are NOT kept in this
# public file. Put them in a regex in either of:
#   - the environment variable PUBLIC_SAFE_EXTRA (CI reads it from a repository secret), or
#   - an untracked file named .public-safe-extra in the repository root (listed in .gitignore).
# Example content of that file, one line:  name-one|name-two
#
# Usage: sh scripts/check-public-safe.sh   (CI and scripts/deploy.sh run it)
cd "$(git rev-parse --show-toplevel)" || exit 1
PATTERN='/Users/[A-Za-z0-9_.-]+|/home/[A-Za-z0-9_.-]+/|\.hermes|@dev-team\.local'
EXTRA="${PUBLIC_SAFE_EXTRA:-}"
if [ -z "$EXTRA" ] && [ -f .public-safe-extra ]; then EXTRA=$(head -n 1 .public-safe-extra); fi
if [ -n "$EXTRA" ]; then PATTERN="$PATTERN|$EXTRA"; extra_note="with your extra patterns"; else extra_note="generic patterns only (no PUBLIC_SAFE_EXTRA or .public-safe-extra)"; fi
hits=$(git grep -nIE "$PATTERN" -- . ':!scripts/check-public-safe.sh' || true)
if [ -n "$hits" ]; then
  echo "Private paths or personal details found in tracked files:"
  echo "$hits" | cut -c1-160
  exit 1
fi
echo "public-safe: ok ($extra_note)"
