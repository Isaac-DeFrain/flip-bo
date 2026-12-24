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

cd "$root"

if [[ "$mode" == "write" ]]; then
  pnpm exec prettier --write .
else
  pnpm exec prettier --check .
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
