#!/usr/bin/env bash
# shellcheck shell=bash
# Internal: source from other scripts in this directory (do not execute directly).
set -euo pipefail

_scripts_dir="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
export DATA_PLATFORM_ROOT="$(cd "$_scripts_dir/.." && pwd)"

cd "$DATA_PLATFORM_ROOT"

export DBT_PROFILES_DIR="${DBT_PROFILES_DIR:-$DATA_PLATFORM_ROOT/dbt}"

# Dev database (default for loads, dbt run, backend).
export POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
export POSTGRES_PORT="${POSTGRES_PORT:-5432}"
export POSTGRES_USER="${POSTGRES_USER:-immomako}"
export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-immomako}"
export POSTGRES_DEV_DB="${POSTGRES_DEV_DB:-immomako}"
export POSTGRES_TEST_DB="${POSTGRES_TEST_DB:-immomako_test}"
export POSTGRES_SCHEMA="${POSTGRES_SCHEMA:-public}"

# Active database (overridden by immomako_use_dev_db / immomako_use_test_db).
export POSTGRES_DB="${POSTGRES_DB:-$POSTGRES_DEV_DB}"
export DATABASE_URL="${DATABASE_URL:-postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}}"
export TEST_DATABASE_URL="${TEST_DATABASE_URL:-postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_TEST_DB}}"

immomako_activate_venv() {
  if [[ -f "$DATA_PLATFORM_ROOT/.venv/bin/activate" ]]; then
    # shellcheck source=/dev/null
    source "$DATA_PLATFORM_ROOT/.venv/bin/activate"
  elif [[ -f "$DATA_PLATFORM_ROOT/.venv/Scripts/activate" ]]; then
    # Windows venv layout (Git Bash)
    # shellcheck source=/dev/null
    source "$DATA_PLATFORM_ROOT/.venv/Scripts/activate"
  fi
}

immomako_require_venv_python() {
  immomako_activate_venv
  if ! command -v python3 >/dev/null 2>&1; then
    echo "error: python3 not found; create a venv: scripts/bootstrap_venv.sh" >&2
    exit 1
  fi
}

immomako_use_dev_db() {
  export POSTGRES_DB="$POSTGRES_DEV_DB"
  export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}"
  export DBT_TARGET=dev
}

immomako_use_test_db() {
  export POSTGRES_DB="$POSTGRES_TEST_DB"
  export DATABASE_URL="$TEST_DATABASE_URL"
  export DBT_TARGET=test
}

# Load the demo sample of every source into the active database (dev or test).
immomako_load_samples() {
  # data/sample holds real rows for a few communes, see scripts/build_demo_sample.py.
  local scripts="$DATA_PLATFORM_ROOT/scripts" data="$DATA_PLATFORM_ROOT/data/sample" source
  "$scripts/load_dvf.sh" file "$data/dvf.csv.gz" --truncate
  for source in commune departement region; do
    "$scripts/load_cog.sh" file "$data/cog_${source}.csv" --truncate
  done
  "$scripts/load_bpe.sh" file "$data/bpe.csv.gz" --truncate --millesime 2025
  "$scripts/load_filosofi.sh" file "$data/filosofi_commune.csv" --format v2 --truncate
  "$scripts/load_filosofi.sh" file "$data/filosofi_iris.csv" --format wide --truncate
  for source in rates taxe_fonciere qpv rp_csp delinquance codes_postaux apl; do
    "$scripts/load_${source}.sh" file "$data/${source}.csv" --truncate
  done
}

immomako_ensure_test_database() {
  local container="${POSTGRES_CONTAINER_NAME:-immomako-postgres}"
  if ! docker exec "$container" pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DEV_DB" >/dev/null 2>&1; then
    echo "error: Postgres is not ready (container: $container); run scripts/postgres_up.sh" >&2
    return 1
  fi

  if ! docker exec "$container" psql -U "$POSTGRES_USER" -d "$POSTGRES_DEV_DB" -tAc \
    "SELECT 1 FROM pg_database WHERE datname = '${POSTGRES_TEST_DB}'" | grep -q 1; then
    docker exec "$container" psql -U "$POSTGRES_USER" -d "$POSTGRES_DEV_DB" -v ON_ERROR_STOP=1 -c \
      "CREATE DATABASE \"${POSTGRES_TEST_DB}\" OWNER \"${POSTGRES_USER}\";"
    echo "Created database ${POSTGRES_TEST_DB}."
  fi

  docker exec "$container" psql -U "$POSTGRES_USER" -d "$POSTGRES_TEST_DB" -v ON_ERROR_STOP=1 -c \
    "CREATE EXTENSION IF NOT EXISTS postgis;" >/dev/null

  immomako_apply_raw_schemas "$TEST_DATABASE_URL"
}

immomako_apply_raw_schemas() {
  local database_url="${1:-$DATABASE_URL}"
  immomako_require_venv_python
  python3 - "$database_url" <<'PY'
import sys
from pathlib import Path
import os

import psycopg

root = Path(os.environ["DATA_PLATFORM_ROOT"])
database_url = sys.argv[1]
schema_files = (
    "ingestion/dvf/schema.sql",
    "ingestion/insee/schema.sql",
    "ingestion/bpe/schema.sql",
    "ingestion/filosofi/schema.sql",
    "ingestion/rates/schema.sql",
    "ingestion/fiscalite/schema.sql",
    "ingestion/qpv/schema.sql",
    "ingestion/rp/schema.sql",
    "ingestion/securite/schema.sql",
    "ingestion/laposte/schema.sql",
    "ingestion/drees/schema.sql",
)

with psycopg.connect(database_url) as conn:
    for rel in schema_files:
        sql = (root / rel).read_text(encoding="utf-8")
        for stmt in (s.strip() for s in sql.split(";")):
            if stmt:
                conn.execute(stmt)
    conn.commit()
PY
}
