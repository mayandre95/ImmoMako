#!/usr/bin/env bash
# Build a light national database for free hosting: every commune, every price, and the sales of the
# latest year on the map. The full database (immomako) is only read, never changed.
#
#   ./scripts/export_online.sh                                   # writes data/online/immomako_online.sql.gz
#   ONLINE_DATABASE_URL=postgresql://... ./scripts/export_online.sh   # same, then loads it there
#
# Run it on national data (make data). User accounts are never exported nor deleted.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

container="${POSTGRES_CONTAINER_NAME:-immomako-postgres}"
out="$DATA_PLATFORM_ROOT/data/online/immomako_online.sql.gz"
map_from="${MAP_SALES_FROM:-2025-01-01}"
if [[ ! "$map_from" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  echo "error: MAP_SALES_FROM must look like 2025-01-01" >&2
  exit 1
fi

# Small tables, copied as they are.
tables=(dim_location dim_departement dim_region app_city_housing_summary app_city_social_summary
  app_city_equipment_summary app_iris_social_summary app_opportunity_score)

source_psql() {
  docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DEV_DB" "$@"
}

# One table as a COPY block: name, columns, query.
copy_block() {
  echo "COPY public.$1 ($2) FROM stdin;"
  source_psql -qc "COPY ($3) TO STDOUT"
  echo '\.'
}

build() {
  local dump_args=() table
  for table in "${tables[@]}"; do dump_args+=(-t "public.$table"); done
  docker exec "$container" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DEV_DB" \
    --clean --if-exists --no-owner --no-privileges "${dump_args[@]}"
  cat "$DATA_PLATFORM_ROOT/sql/online_tables.sql"

  local columns="code_commune, date_mutation, has_house, has_apartment, valeur_fonciere"
  copy_block dvf_mutation_price "$columns, price_per_sqm_built" \
    "SELECT $columns, ROUND(price_per_sqm_built, 2) FROM dvf_mutation_price
     WHERE price_per_sqm_built IS NOT NULL ORDER BY code_commune, date_mutation"

  # Same filter as the API (backend/src/lib/dvf-filters.ts).
  columns="transaction_id, location_id, date_mutation, nature_mutation, valeur_fonciere, surface_reelle_bati"
  copy_block fact_transaction "$columns, price_per_sqm_built, type_local, longitude, latitude" \
    "SELECT $columns, ROUND(price_per_sqm_built, 2), type_local, longitude, latitude FROM fact_transaction
     WHERE nature_mutation = 'Vente' AND type_local IN ('Maison', 'Appartement')
       AND surface_reelle_bati >= 10 AND price_per_sqm_built IS NOT NULL
       AND longitude IS NOT NULL AND latitude IS NOT NULL AND date_mutation >= '$map_from'
     ORDER BY location_id, date_mutation"

  # One column each: far smaller than the two-column indexes of the full database.
  echo "CREATE INDEX ON public.dvf_mutation_price (code_commune);"
  echo "CREATE INDEX ON public.dvf_mutation_price (date_mutation);"
  echo "CREATE INDEX ON public.fact_transaction (location_id);"
}

communes="$(source_psql -tAc "SELECT COUNT(*) FROM app_opportunity_score")"
if (( communes < 30000 )); then
  echo "error: only $communes communes in $POSTGRES_DEV_DB; load the national data first (make data)" >&2
  exit 1
fi

mkdir -p "$(dirname "$out")"
echo "==> building $out (a minute or two)"
build | gzip > "$out.tmp"
mv "$out.tmp" "$out"
du -h "$out"

if [[ -z "${ONLINE_DATABASE_URL:-}" ]]; then
  echo "done: set ONLINE_DATABASE_URL to load this file into the online database."
  exit 0
fi

export ONLINE_DATABASE_URL
online_psql() {
  # The URL goes through the environment: it holds a password, and arguments are visible to others.
  docker exec -i -e ONLINE_DATABASE_URL "$container" sh -c 'exec psql "$ONLINE_DATABASE_URL" "$@"' sh \
    -v ON_ERROR_STOP=1 "$@"
}

echo "==> loading the online database"
# Old tables go first: free plans have no room for two copies. The app has no data meanwhile.
drops="$(printf 'public.%s, ' "${tables[@]}")public.dvf_mutation_price, public.fact_transaction, public.fact_equipment"
online_psql -qc "DROP TABLE IF EXISTS $drops"
gunzip -c "$out" | online_psql -q --single-transaction >/dev/null
online_psql -qc "VACUUM ANALYZE"
online_psql -tAc "SELECT 'done: ' || COUNT(*) || ' communes online, database size ' ||
  pg_size_pretty(pg_database_size(current_database())) FROM app_opportunity_score"
