# ImmoMako

> Où acheter en France selon son budget réel, l'équilibre social et le cadre de vie ?

ImmoMako croise des données publiques françaises (ventes immobilières, revenus, taux de crédit,
équipements, sécurité) au niveau de la commune, et les expose dans une application cartographique.

> 🚧 Projet en cours de refonte : le README complet (résultats, captures, limites) est à venir.

## Architecture

```mermaid
flowchart LR
  S[Sources publiques] --> L[Loaders Python] --> R[(PostgreSQL raw_*)]
  R --> D[dbt : staging, core, marts] --> A[API NestJS] --> F[Next.js]
  O[Airflow] -.-> L
  O -.-> D
```

| Dossier | Rôle |
|---|---|
| `data_platform/` | Ingestion Python, modèles dbt, DAGs Airflow, warehouse PostgreSQL |
| `backend/` | API NestJS qui sert les marts (Swagger sur `/docs`) |
| `frontend/` | Application Next.js (carte, classement, tableaux de bord) |
| `docs/` | Flux de données, orchestration, indicateurs, déploiement |

## Sources de données

| Source | Producteur | Apport |
|---|---|---|
| DVF géolocalisées | DGFiP / Etalab | prix de vente, surface, type de bien |
| COG | INSEE | référentiel communes, départements, régions |
| FiLoSoFi | INSEE | revenu médian, taux de pauvreté |
| BPE | INSEE | équipements (écoles, santé, commerces, sport) |
| Recensement, CSP | INSEE | diversité socioprofessionnelle |
| QPV | ANCT | quartiers prioritaires |
| Taux de crédit immobilier (MIR) | BCE | capacité d'emprunt |
| Taxe foncière | DGFiP | coût de détention |
| Délinquance enregistrée | SSMSI | sécurité |
| Codes postaux | La Poste | correspondance commune / code postal |

URLs et provenance : [`data_platform/README.md`](data_platform/README.md) et
[`data_platform/data/raw/SOURCES.md`](data_platform/data/raw/SOURCES.md).

## Démarrage rapide (données d'exemple)

Prérequis : Docker, Python 3.11+, Node.js 20+.

```bash
# Warehouse + données d'exemple + dbt
cd data_platform
./scripts/bootstrap_venv.sh
./scripts/postgres_up.sh
./scripts/load_sample_demo.sh

# API : http://localhost:3001 (Swagger sur /docs)
cd ../backend
cp .env.example .env
npm install
./scripts/run.sh

# Application : http://localhost:3000 (dans un autre terminal)
cd frontend
cp .env.example .env.local
npm install
./scripts/run_dev.sh
```

Toutes les commandes : [`docs/lancement_projet_fr.md`](docs/lancement_projet_fr.md).

## Origine du projet

Projet réalisé à l'origine en groupe, repris et finalisé individuellement.
