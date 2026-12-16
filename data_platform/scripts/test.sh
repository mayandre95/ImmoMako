#!/usr/bin/env bash
# Run all data_platform tests (ingestion pytest + dbt build). Assumes Postgres is up.
# Uses the isolated test database (immomako_test); dev data in immomako is untouched.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"
immomako_ensure_test_database
immomako_use_test_db

echo "==> test database: $POSTGRES_DB"
echo "==> ingestion tests"
"$SCRIPT_DIR/ingestion_test.sh"

echo "==> load sample fixtures (dbt needs full raw tables after pytest)"
immomako_load_samples

echo "==> dbt build (models + tests, in dependency order)"
"$SCRIPT_DIR/dbt.sh" deps
"$SCRIPT_DIR/dbt.sh" build

echo "done: all data_platform tests passed."
