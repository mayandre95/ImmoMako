# ImmoMako — Airflow ingestion scheduler

Airflow orchestrates the existing data_platform loaders (`scripts/load_*.sh`) and
the dbt gold refresh (`scripts/dbt.sh`). It is a thin scheduler over the same
scripts used for manual loads — no duplicated ingestion logic.

## DAGs

| DAG id | Schedule | Loads | Raw tables |
|--------|----------|-------|------------|
| `immomako_referentiels` | `0 3 1 * *` (monthly) | COG commune / département / région | `raw_insee_cog_*` |
| `immomako_logement` | `0 4 1 * *` (monthly) | geo-DVF, five yearly files | `raw_dvf_transaction` |
| `immomako_demo` | `0 5 1 * *` (monthly) | BPE, FiLoSoFi (communes & IRIS), QPV, RP-CSP | `raw_bpe_equipement`, `raw_filosofi`, `raw_qpv`, `raw_rp_csp` |
| `immomako_emprunt` | `0 6 1 * *` (monthly) | ECB rate, property tax | `raw_interest_rate`, `raw_taxe_fonciere` |
| `immomako_cadre_vie` | `0 7 1 * *` (monthly) | Recorded crime, access to GPs | `raw_delinquance`, `raw_apl` |
| `immomako_gold_refresh` | triggered | `dbt deps`, `dbt build`, `dbt source freshness` | builds `stg_*` → `app_*` |

Each domain DAG: **check source URL (HEAD)** → **load** → **trigger
`immomako_gold_refresh`**. The gold DAG runs only when triggered and is
serialised (`max_active_runs=1`): several loads in the same window queue one refresh each.

Cadence follows the README "Extraction en continu" matrix (monthly HEAD checks,
full reload on a new millésime via each loader's `--truncate`). Sources without a
loader yet (RPLS, Sit@del2, DPE, taux BdF, transports…) plug in here as new
`load_*.sh` scripts land.

## Run

The warehouse must be up first (separate stack):

```bash
cd data_platform
./scripts/postgres_up.sh
```

Then start Airflow:

```bash
cd data_platform/airflow
cp .env.example .env          # set AIRFLOW_UID on Linux: id -u
docker compose up -d --build  # first build installs loaders + dbt into the image
```

- Web UI: <http://localhost:8080> (default `admin` / `admin`, change in `.env`).
- DAGs ship **paused**; unpause the ones you want, or trigger manually.
- Connection to the warehouse is `host.docker.internal:5432` by default (Docker
  Desktop, and Linux via the `host-gateway` mapping in `docker-compose.yml`).

Trial-friendly defaults: `.env.example` sets `DVF_MAX_ROWS=100000` so a manual
trigger of `immomako_logement` finishes quickly instead of loading 20 million
lines.

### Full national run

1. Set `DVF_MAX_ROWS=` (empty) in `.env`, then `docker compose up -d`. With the default value, the sales
   already in the warehouse are **replaced** by a truncated extract.
2. Unpause the five domain DAGs. Each one starts right away for the last monthly slot.
3. When they are all green, unpause `immomako_gold_refresh`: it builds and tests the dbt models.

Keep the gold DAG paused during the first load: dbt fails while some `raw_*` tables do not exist yet.
Measured on a laptop on 2026-12-16: about 10 minutes of loads, then 3 minutes for each refresh.

### Smoke test a single DAG

```bash
docker compose exec airflow-scheduler airflow dags test immomako_referentiels
```

## Notes / next steps

- **Watermarking** (`pipeline_state` ETag/Last-Modified to skip unchanged files)
  is not implemented yet; the HEAD check here is the first step. Loaders currently `--truncate` + full reload.
- **Notifications**: set `SLACK_WEBHOOK_URL` in `.env` to get task-failure pings.
- **Metadata DB**: Airflow uses its own `airflow-meta` Postgres; it never touches
  the `immomako` warehouse.
- This is a LocalExecutor single-host setup for dev. For prod, move to
  Celery/Kubernetes executors and externalise secrets.
