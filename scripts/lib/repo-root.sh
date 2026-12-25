#!/usr/bin/env bash
# Shared helpers for repository shell scripts.
set -euo pipefail

shell_script_paths() {
  local root="$1"
  {
    find "$root/scripts" -name '*.sh' -type f 2>/dev/null
    if [[ -f "$root/scripts/pre-commit" ]]; then
      printf '%s\n' "$root/scripts/pre-commit"
    fi
  } | sort -u
}

# Tracked and untracked paths that are not ignored (NUL-delimited).
git_worktree_paths_z() {
  local root="$1"
  git -C "$root" ls-files -z --cached --others --exclude-standard
}
