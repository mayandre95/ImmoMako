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

Prérequis : Docker et Python 3.9+.

```bash
make demo
```

Cette commande démarre PostgreSQL, charge les échantillons des 10 sources, construit et teste les
modèles dbt, puis lance l'application sur <http://localhost:3000> et l'API sur
<http://localhost:3001/docs>. `make stop` arrête tout, `make help` liste les autres commandes.

Lancement étape par étape : [`docs/lancement_projet_fr.md`](docs/lancement_projet_fr.md).

## Tests

```bash
make test      # loaders (pytest) et modèles dbt, sur une base isolée
make test-app  # API (Jest) et application (Vitest), nécessite Node.js 20+
```

## Origine du projet

Projet réalisé à l'origine en groupe, repris et finalisé individuellement.
