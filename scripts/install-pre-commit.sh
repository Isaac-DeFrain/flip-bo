#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

mkdir -p .githooks
install -m 755 scripts/pre-commit .githooks/pre-commit

chmod +x scripts/*.sh scripts/lib/*.sh scripts/pre-commit 2>/dev/null || true

git config core.hooksPath .githooks

echo "Installed .githooks/pre-commit from scripts/pre-commit (local only; runs fmt, lint, test)."
