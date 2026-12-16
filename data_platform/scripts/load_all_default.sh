#!/usr/bin/env bash
# Production load: fetch all sources from default public URLs, then refresh dbt.
# Override any URL via environment variables (see below).
# Assumes Postgres is up (scripts/postgres_up.sh).
#
# Warning: five years of national sales are large (~540 MB to download, 20 million lines).
# After a failure, START_FROM=<step> resumes without loading everything again.
# Set SKIP_DBT=1 to only load raw tables; DVF_MAX_ROWS to cap the lines of each year for trials.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"
immomako_use_dev_db
immomako_require_venv_python
immomako_activate_venv

# --- Default public URLs (override with env vars) ---
# DVF: one geo-DVF file per year. The source keeps five years: adjust DVF_YEARS after a release.
: "${DVF_YEARS:=2021 2022 2023 2024 2025}"
DVF_URLS=()
for year in $DVF_YEARS; do
  DVF_URLS+=("https://files.data.gouv.fr/geo-dvf/latest/csv/${year}/full.csv.gz")
done
if [[ -n "${DVF_CSV_URL:-}" ]]; then
  read -r -a DVF_URLS <<<"$DVF_CSV_URL"  # one or several URLs, separated by spaces
fi
# COG: Code officiel géographique au 1er janvier 2026.
: "${COG_COMMUNE_URL:=https://www.insee.fr/fr/statistiques/fichier/8740222/v_commune_2026.csv}"
: "${COG_DEPARTEMENT_URL:=https://www.insee.fr/fr/statistiques/fichier/8740222/v_departement_2026.csv}"
: "${COG_REGION_URL:=https://www.insee.fr/fr/statistiques/fichier/8740222/v_region_2026.csv}"
# BPE: équipements géolocalisés, millésime 2025.
: "${BPE_URL:=https://www.insee.fr/fr/statistiques/fichier/8217525/BPE25.zip}"
: "${BPE_MILLESIME:=2025}"
# FiLoSoFi 2 communes (revenus 2023, tidy CSV). Loaded with url-v2.
: "${FILOSOFI_COMMUNE_URL:=https://www.insee.fr/fr/statistiques/fichier/8984752/FILOSOFI_CC_csv.zip}"
# Optional legacy wide commune file (Filosofi 1, e.g. cc_filosofi_*_COM.zip). Empty = skip.
: "${FILOSOFI_LEGACY_COMMUNE_URL:=}"
# Legacy wide IRIS (Filosofi 1, revenus 2021). Filosofi 2 2023 has no IRIS release.
: "${FILOSOFI_IRIS_URL:=https://www.insee.fr/fr/statistiques/fichier/8229323/BASE_TD_FILO_IRIS_2021_DISP_CSV.zip}"
# Interest rate: ECB SDW MIR series, France housing loans to households (new business), monthly.
: "${RATES_CSV_URL:=https://data-api.ecb.europa.eu/service/data/MIR/M.FR.B.A2C.A.R.A.2250.EUR.N?format=csvdata&detail=dataonly}"
# Taxe foncière: DGFiP fiscalité locale des particuliers (commune-level TFPB rates).
: "${TAXE_FONCIERE_URL:=https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/fiscalite-locale-des-particuliers/exports/csv?select=insee_com,com,libcom,dep,exercice,e12vote,taux_global_tfb&use_labels=false&delimiter=;}"
# QPV: ANCT Quartiers Prioritaires 2024 list (COG 2024).
: "${QPV_URL:=https://static.data.gouv.fr/resources/quartiers-prioritaires-de-la-politique-de-la-ville-qpv/20260116-110350/listeqp2024-cog2024.csv}"
# INSEE RP 2021 activité des résidents (IRIS), CSP counts C21_ACT1564_CS1..CS6.
: "${RP_CSP_URL:=https://www.insee.fr/fr/statistiques/fichier/8268843/base-ic-activite-residents-2021_csv.zip}"
# SSMSI recorded-crime communal base (compressed CSV).
: "${DELINQUANCE_URL:=https://static.data.gouv.fr/resources/bases-statistiques-communale-departementale-et-regionale-de-la-delinquance-enregistree-par-la-police-et-la-gendarmerie-nationales/20260326-124144/donnee-data.gouv-2025-geographie2025-produit-le2026-02-03.csv.gz}"
# La Poste base officielle des codes postaux (commune INSEE <-> code postal).
: "${CODE_POSTAL_URL:=https://data.laposte.fr/data-fair/api/v1/datasets/laposte-hexasmal/raw}"
# DREES: access to general practitioners (APL), shown next to the score.
: "${APL_URL:=https://data.drees.solidarites-sante.gouv.fr/api/v2/catalog/datasets/530_l-accessibilite-potentielle-localisee-apl/attachments/indicateur_d_apl_aux_medecins_generalistes_xlsx}"

# Optional: limit DVF rows during trials (unset = full file)
# ${arr[@]+...} below: macOS ships Bash 3.2, where expanding an empty array fails under set -u.
DVF_EXTRA=()
if [[ -n "${DVF_MAX_ROWS:-}" ]]; then
  DVF_EXTRA=(--max-rows "$DVF_MAX_ROWS")
fi

# Optional: keep only proximity-relevant BPE types (unset = full BPE file)
BPE_EXTRA=(--millesime "$BPE_MILLESIME")
if [[ -n "${BPE_TYPEQU_FILTER:-}" ]]; then
  BPE_EXTRA+=(--typequ-filter "$BPE_TYPEQU_FILTER")
fi

# Steps in order. START_FROM=<step> skips the steps before it, to resume after a failure.
STEPS="dvf cog_communes cog_departements cog_regions bpe filosofi_communes filosofi_legacy filosofi_iris
rates taxe_fonciere qpv rp_csp delinquance codes_postaux apl dbt"
: "${START_FROM:=dvf}"
if [[ " $(echo $STEPS) " != *" $START_FROM "* ]]; then
  echo "error: unknown START_FROM '$START_FROM'. Steps:" $STEPS >&2
  exit 1
fi
: "${RETRY_DELAY:=15}"  # seconds before the second attempt, doubled each time
started=0

# run_step <step> <title> <script> <args...>
# Public sites fail now and then: try five times over about four minutes. A failed load changes nothing.
run_step() {
  local step=$1 title=$2 script=$3 attempt delay=$RETRY_DELAY
  shift 3
  if [[ "$step" == "$START_FROM" ]]; then started=1; fi
  if ((!started)); then
    echo "==> $title: skipped (START_FROM=$START_FROM)"
    return 0
  fi
  echo "==> $title"
  for attempt in 1 2 3 4 5; do
    if "$SCRIPT_DIR/$script" "$@"; then return 0; fi
    if ((attempt < 5)); then
      echo "warning: $title failed, new attempt in $delay s" >&2
      sleep "$delay"
      delay=$((delay * 2))
    fi
  done
  echo "error: $title failed five times. The steps before it are loaded." >&2
  echo "Try again later from this step: make data START_FROM=$step" >&2
  return 1
}

run_step dvf "DVF (geo-DVF national)" load_dvf.sh url --url "${DVF_URLS[@]}" --truncate ${DVF_EXTRA[@]+"${DVF_EXTRA[@]}"}
run_step cog_communes "COG communes" load_cog.sh url --url "$COG_COMMUNE_URL" --truncate
run_step cog_departements "COG départements" load_cog.sh url --url "$COG_DEPARTEMENT_URL" --truncate
run_step cog_regions "COG régions" load_cog.sh url --url "$COG_REGION_URL" --truncate
run_step bpe "BPE (équipements)" load_bpe.sh url --url "$BPE_URL" --truncate "${BPE_EXTRA[@]}"
run_step filosofi_communes "FiLoSoFi communes (Filosofi 2, tidy)" load_filosofi.sh url-v2 --url "$FILOSOFI_COMMUNE_URL" --truncate
if [[ "$START_FROM" == filosofi_legacy ]]; then started=1; fi
if [[ -n "${FILOSOFI_LEGACY_COMMUNE_URL:-}" ]]; then
  run_step filosofi_legacy "FiLoSoFi communes (legacy wide)" load_filosofi.sh url-wide --url "$FILOSOFI_LEGACY_COMMUNE_URL" --truncate
fi
if [[ "$START_FROM" == filosofi_iris ]]; then started=1; fi
if [[ -n "${FILOSOFI_IRIS_URL:-}" ]]; then
  run_step filosofi_iris "FiLoSoFi IRIS (legacy wide)" load_filosofi.sh url-wide --url "$FILOSOFI_IRIS_URL" --truncate
fi
run_step rates "Taux de crédit immobilier (BCE MIR)" load_rates.sh url --url "$RATES_CSV_URL" --truncate
run_step taxe_fonciere "Taxe foncière (DGFiP)" load_taxe_fonciere.sh url --url "$TAXE_FONCIERE_URL" --truncate
run_step qpv "QPV (ANCT)" load_qpv.sh url --url "$QPV_URL" --truncate
run_step rp_csp "INSEE RP — CSP (activité des résidents)" load_rp_csp.sh url --url "$RP_CSP_URL" --truncate
run_step delinquance "Délinquance communale (SSMSI)" load_delinquance.sh url --url "$DELINQUANCE_URL" --truncate
run_step codes_postaux "Codes postaux (La Poste)" load_codes_postaux.sh url --url "$CODE_POSTAL_URL" --truncate
run_step apl "Accès aux médecins généralistes (DREES)" load_apl.sh url --url "$APL_URL" --truncate

if [[ "${SKIP_DBT:-}" == "1" ]]; then
  echo "done: production sources loaded (SKIP_DBT=1, dbt skipped)."
  exit 0
fi

if ! command -v dbt >/dev/null 2>&1; then
  echo "error: dbt not on PATH; run scripts/bootstrap_venv.sh or set SKIP_DBT=1" >&2
  exit 1
fi

echo "==> dbt deps / build"
cd "$DATA_PLATFORM_ROOT/dbt"
dbt deps
dbt build
echo "done: production sources loaded and dbt models refreshed."
