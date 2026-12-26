#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "usage: $(basename "$0") <write|check>" >&2
  exit 2
}

mode="${1:-}"
case "$mode" in
  write | check) ;;
  *)
    usage
    ;;
esac

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/lib/repo-root.sh
source "${root}/scripts/lib/repo-root.sh"

ensure_dev_shell "$root" "${BASH_SOURCE[0]}" "$@"

cd "$root"

if [[ "$mode" == "write" ]]; then
  git_worktree_paths_z "$root" | xargs -0 -r pnpm exec prettier --write --ignore-unknown --
else
  git_worktree_paths_z "$root" | xargs -0 -r pnpm exec prettier --check --ignore-unknown --
fi

mapfile -t shell_scripts < <(shell_script_paths "$root")
if ((${#shell_scripts[@]} > 0)); then
  if [[ "$mode" == "write" ]]; then
    shfmt -w -i 2 -ci -bn "${shell_scripts[@]}"
  else
    shfmt -d -i 2 -ci -bn "${shell_scripts[@]}"
    shellcheck "${shell_scripts[@]}"
  fi
fi

mapfile -t nix_files < <(nix_file_paths "$root")
if ((${#nix_files[@]} > 0)); then
  if [[ "$mode" == "write" ]]; then
    nixfmt "${nix_files[@]}"
  else
    nixfmt -c "${nix_files[@]}"
  fi
fi

if [[ "$mode" == "check" ]]; then
  statix check .
  deadnix --fail .
fi
