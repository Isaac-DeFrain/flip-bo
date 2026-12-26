#!/usr/bin/env bash
set -euo pipefail

elan_home="${ELAN_HOME:-$HOME/.elan}"
if ! grep -q '^default_toolchain' "$elan_home/settings.toml" 2>/dev/null; then
  elan default stable
fi
