#!/usr/bin/env bash
# Local dev refresh: load data/sample (real data, a few communes) into raw, then dbt deps / build.
# Production data: ./scripts/load_all_default.sh (see data_platform/README.md).
# Assumes Postgres is already up (see scripts/postgres_up.sh).
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"
immomako_use_dev_db
immomako_require_venv_python
immomako_activate_venv

if ! command -v dbt >/dev/null 2>&1; then
  echo "error: dbt not on PATH; run scripts/bootstrap_venv.sh" >&2
  exit 1
fi

immomako_load_samples

cd "$DATA_PLATFORM_ROOT/dbt"
dbt deps
dbt build
echo "done: sample data loaded and dbt models refreshed."
