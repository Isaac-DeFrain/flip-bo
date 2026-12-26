#!/usr/bin/env bash
# Shared helpers for repository shell scripts.
set -euo pipefail

# Re-exec via `nix develop` when flake tools are not on PATH (see scripts/lint.sh).
ensure_dev_shell() {
  local root="$1"
  shift
  if [[ -n "${IN_NIX_SHELL:-}" ]]; then
    return 0
  fi
  if command -v nix >/dev/null 2>&1 && [[ -f "${root}/flake.nix" ]]; then
    exec nix develop -c bash "$@"
  fi
}

nix_file_paths() {
  local root="$1"
  git -C "$root" ls-files '*.nix' 2>/dev/null | sort -u
}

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
