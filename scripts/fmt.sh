#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/lib/repo-root.sh
source "${root}/scripts/lib/repo-root.sh"

cd "$root"

pnpm exec prettier --write .

mapfile -t shell_scripts < <(shell_script_paths "$root")
if ((${#shell_scripts[@]} > 0)); then
  shfmt -w -i 2 -ci -bn "${shell_scripts[@]}"
fi
