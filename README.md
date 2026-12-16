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
| BPE | INSEE | services du quotidien (écoles, santé, commerces, sport, culture) |
| Recensement, CSP | INSEE | diversité socioprofessionnelle |
| QPV | ANCT | quartiers prioritaires |
| Taux de crédit immobilier (MIR) | BCE | capacité d'emprunt |
| Taxe foncière | DGFiP | coût de détention |
| Délinquance enregistrée | SSMSI | sécurité |
| Codes postaux | La Poste | correspondance commune / code postal |

URLs et provenance : [`data_platform/README.md`](data_platform/README.md) et
[`data_platform/data/raw/SOURCES.md`](data_platform/data/raw/SOURCES.md).

## Choix et limites

**Comment le classement fonctionne.** Le budget est un filtre : les communes trop chères pour la
surface voulue sont écartées. Les autres sont notées sur quatre critères, dont chacun règle
l'importance avec un curseur : prix (50 % par défaut), mixité sociale (25 %), équipements par
habitant (15 %) et sécurité (10 %).

| Choix | Pourquoi |
|---|---|
| La mixité sociale mesure seulement la diversité des catégories socioprofessionnelles | Noter le revenu ou la pauvreté ferait monter les communes riches, pas les communes mixtes. Ces chiffres sont affichés, sans compter dans le score. |
| Une commune n'est classée que si ses quatre critères sont connus, avec au moins 5 ventes sur un an | Une note calculée sur des données manquantes serait trompeuse. L'application affiche la raison. |
| Paris, Lyon et Marseille sont classées par arrondissement | Les prix varient trop dans ces villes pour une seule note. |

**Couverture.** Les 101 départements sont affichés, mais certaines données ne sont pas publiées partout :

| Territoire | Prix de vente | Revenus | Classé |
|---|---|---|---|
| Métropole (hors ligne suivante), La Réunion | oui | oui | oui |
| Bas-Rhin, Haut-Rhin, Moselle | non | oui | non |
| Guadeloupe, Martinique, Guyane | oui | non | oui, revenu signalé « non publié » |
| Mayotte | non | non | non |

**Limites.** Le budget ne compte pas les frais de notaire. Les prix mélangent maisons et
appartements. La sécurité repose sur les faits enregistrés, rapportés aux seuls habitants : les
communes touristiques sont pénalisées. Dans les petites communes, quelques ventes ou quelques
équipements suffisent à changer la note.

Détail des calculs : [`docs/scores_explain_fr.md`](docs/scores_explain_fr.md).

## Démarrage rapide (données d'exemple)

Prérequis : Docker et Python 3.9+.

```bash
make demo
```

Cette commande démarre PostgreSQL, charge un extrait réel des sources (90 communes, 20 ventes au plus par
commune), construit et teste les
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
