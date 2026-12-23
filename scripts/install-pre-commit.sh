#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

chmod +x scripts/*.sh scripts/lib/*.sh scripts/pre-commit 2>/dev/null || true

git config core.hooksPath scripts

echo "Git hooks path set to scripts/ (pre-commit runs scripts/pre-commit)."
