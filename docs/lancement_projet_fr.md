# Lancer le projet ImmoMako — toutes les commandes

Guide opérationnel unique : **toutes les commandes** pour démarrer chaque brique de la
plateforme (warehouse, orchestration, API, front) et pour la tester.

> Vues détaillées par brique : `docs/airflow_pipeline_fr.md` (orchestration),
> `docs/data_flow.md` (modèles dbt). README racine : `../README.md`.

---

## 0. Prérequis

| Outil | Usage |
|-------|-------|
| **Docker** + **Docker Compose** | Postgres/PostGIS, Airflow |
| **Python 3.9+** | loaders d'ingestion + dbt (dans un `.venv`) |
| **Node.js 20+** + **npm** | backend NestJS + frontend Next.js |
| **Bash** | les scripts `scripts/*.sh` (sous Windows : **Git Bash**) |

> **Windows** : lancer les `*.sh` depuis **Git Bash**.

### Ports utilisés

| Port | Service |
|------|---------|
| `5432` | Postgres/PostGIS (warehouse `immomako`) |
| `8080` | Airflow (optionnel) |
| `3001` | Backend NestJS (Swagger sur `/docs`) |
| `3000` | Frontend Next.js |

---

## 1. Démarrage rapide (le chemin le plus court)

Tout en une commande, depuis la racine du dépôt (Docker et Python suffisent) : `make demo`.
Étape par étape :

De quoi avoir la stack applicative complète avec les **données d'exemple**
(`data/sample`, vraies données de 90 communes) — idéal pour développer backend/frontend.

```bash
# 1) Data platform : warehouse + données d'exemple + dbt
cd data_platform
./scripts/bootstrap_venv.sh          # 1re fois seulement (.venv + requirements + dbt)
./scripts/postgres_up.sh             # Postgres/PostGIS (attend le "ready")
./scripts/load_sample_demo.sh        # charge data/sample → raw_* puis dbt deps/run/test

# 2) Backend NestJS
cd ../backend
cp .env.example .env
npm install
./scripts/run.sh                     # http://localhost:3001  (Swagger : /docs)

# 3) Frontend Next.js
cd ../frontend
cp .env.example .env.local
npm install
./scripts/run_dev.sh                 # http://localhost:3000
```

> `bootstrap_venv.sh` n'est nécessaire qu'une fois (ou après un changement de
> `requirements*.txt`). Ensuite, `postgres_up.sh` suffit pour redémarrer.

---

## 2. Data platform (warehouse Postgres + dbt)

Deux bases sur la **même** instance PostGIS : `immomako` (dev/prod) et
`immomako_test` (tests, créée automatiquement par `postgres_up.sh`).

### Cycle de vie du warehouse

```bash
cd data_platform
./scripts/postgres_up.sh             # démarre le conteneur, attend pg_isready
./scripts/postgres_down.sh           # arrête le conteneur
```

### Charger les données

```bash
# Données d'EXEMPLE (`data/sample`) + dbt — pour le dev local
./scripts/load_sample_demo.sh

# Données NATIONALES complètes (URLs publiques par défaut) + dbt. Équivalent : make data
./scripts/postgres_up.sh
./scripts/load_all_default.sh
# Reprendre après une panne, à partir d'une étape : make data START_FROM=filosofi_iris
#   options : DVF_YEARS="2024 2025"  DVF_MAX_ROWS=100000 (par année)  SKIP_DBT=1
```

> `load_all_default.sh` charge désormais **toutes** les sources avec leurs URLs
> par défaut (taux crédit BCE, taxe foncière, QPV,
> RP-CSP, délinquance, codes postaux, accès aux généralistes). Les ventes couvrent 2021 à 2025, un
> fichier par an, chargés dans la même transaction. Chaque source est essayée cinq fois.

Chargement d'**une** source à la main (chaque loader accepte `url` / `file` / `sample` ;
`--help` sur chacun) :

```bash
./scripts/load_dvf.sh      url --url 'https://…/full.csv.gz' --truncate --max-rows 100000
./scripts/load_cog.sh      url --url 'https://www.insee.fr/…/v_commune_2026.csv' --truncate
./scripts/load_bpe.sh      url --url 'https://www.insee.fr/…/BPE25.zip' --truncate --millesime 2025
./scripts/load_filosofi.sh url-v2 --url 'https://www.insee.fr/…/FILOSOFI_CC_csv.zip' --truncate
```

Les autres sources (taux crédit BCE, taxe foncière, QPV, RP-CSP,
délinquance, codes postaux) disposent chacune de leur loader, avec les mêmes
sous-commandes `url` / `file` / `sample` :

```bash
# Taux crédit immobilier — BCE (série MIR France, mensuel) → raw_interest_rate
./scripts/load_rates.sh          url --url 'https://data-api.ecb.europa.eu/service/data/MIR/M.FR.B.A2C.A.R.A.2250.EUR.N?format=csvdata&detail=dataonly' --truncate

# Taxe foncière — DGFiP → raw_taxe_fonciere
./scripts/load_taxe_fonciere.sh  url --url 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/fiscalite-locale-des-particuliers/exports/csv?…' --truncate

# QPV — ANCT → raw_qpv
./scripts/load_qpv.sh            url --url 'https://static.data.gouv.fr/resources/quartiers-prioritaires-de-la-politique-de-la-ville-qpv/…/listeqp2024-cog2024.csv' --truncate

# RP catégories socioprofessionnelles (CSP) — INSEE → raw_rp_csp
./scripts/load_rp_csp.sh         url --url 'https://www.insee.fr/fr/statistiques/fichier/8268843/base-ic-activite-residents-2021_csv.zip' --truncate

# Délinquance communale — SSMSI → raw_delinquance
./scripts/load_delinquance.sh    url --url 'https://static.data.gouv.fr/resources/bases-statistiques-communale-…delinquance…/….csv.gz' --truncate

# Codes postaux — La Poste/Etalab → raw_code_postal
./scripts/load_codes_postaux.sh  url --url 'https://data.laposte.fr/data-fair/api/v1/datasets/laposte-hexasmal/raw' --truncate

# Accès aux médecins généralistes (APL) — DREES, classeur Excel → raw_apl
./scripts/load_apl.sh            url --url 'https://data.drees.solidarites-sante.gouv.fr/api/v2/catalog/datasets/530_l-accessibilite-potentielle-localisee-apl/attachments/indicateur_d_apl_aux_medecins_generalistes_xlsx' --truncate
```

### Faire tourner dbt

```bash
./scripts/dbt.sh deps                # installe les packages dbt
./scripts/dbt.sh run                 # construit raw_* → stg_* → … → app_*  (base immomako)
./scripts/dbt.sh test                # tests dbt sur la base dev
```

---

## 3. Orchestration Airflow *(optionnel)*

Planifie les ingestions + le refresh dbt. Détails et schémas : `docs/airflow_pipeline_fr.md`.

> Les DAGs de domaine sont maintenant **5** — `immomako_referentiels` (COG,
> BPE, **codes postaux**), `immomako_logement`, `immomako_demo` (Filosofi,
> **QPV**, **RP-CSP**), `immomako_emprunt` (**taux crédit BCE**, **taxe
> foncière**, schedule `0 6 1 * *`) et `immomako_cadre_vie` (**délinquance**, **accès aux généralistes**,
> schedule `0 7 1 * *`) — plus le DAG terminal `gold_refresh`. Chaque
> source suit `check_source → load_* → trigger_gold_refresh`.
> Les URLs sont centralisées dans le dict `SOURCES` de
> `data_platform/airflow/dags/immomako.py`.

> Le warehouse `immomako` doit tourner **avant** Airflow.

```bash
cd data_platform
./scripts/postgres_up.sh             # le warehouse immomako d'abord

cd airflow
cp .env.example .env                 # sous Linux : renseigner AIRFLOW_UID=$(id -u)
docker compose up -d --build         # 1er build : installe loaders + dbt

# UI : http://localhost:8080  (admin / admin par défaut)
docker compose exec airflow-scheduler airflow dags list
docker compose exec airflow-scheduler airflow dags trigger immomako_referentiels
docker compose down                  # arrêter (-v pour effacer la base de métadonnées)
```

---

## 4. Backend (NestJS)

```bash
cd backend
cp .env.example .env
npm install
./scripts/run.sh                     # http://localhost:3001  — Swagger : /docs
```

---

## 5. Frontend (Next.js)

```bash
cd frontend
cp .env.example .env.local
npm install
./scripts/run_dev.sh                 # http://localhost:3000
./scripts/build.sh                   # build de production
```

---

## 6. Tests

```bash
# Data platform (base isolée immomako_test — ne touche pas les données dev)
cd data_platform
./scripts/postgres_up.sh             # garantit l'existence de immomako_test
./scripts/ingestion_test.sh          # pytest des loaders
./scripts/dbt_test.sh                # tests dbt sur immomako_test
./scripts/test.sh                    # pipeline complet : ingestion + dbt build

# Backend
cd ../backend && ./scripts/test.sh

# Frontend
cd ../frontend && ./scripts/test.sh && ./scripts/lint.sh
```

---

## 7. Tout arrêter

```bash
cd data_platform
./scripts/postgres_down.sh           # warehouse
# Airflow (si lancé) :
cd airflow && docker compose down
# Backend / frontend : Ctrl-C dans leurs terminaux respectifs
```

---

## 8. Récapitulatif — l'ordre de lancement

```
Prérequis (Docker, Python, Node)
        │
        ▼
bootstrap_venv.sh ──▶ postgres_up.sh ──▶ load_sample_demo.sh   (warehouse + dbt)
                                                 │
                                                 ▼
                          backend (run.sh :3001) + frontend (run_dev.sh :3000)
```
