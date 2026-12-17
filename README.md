# ImmoMako

[![CI](https://github.com/mayandre95/ImmoMako/actions/workflows/ci.yml/badge.svg)](https://github.com/mayandre95/ImmoMako/actions/workflows/ci.yml)

> Où acheter en France selon son budget réel, l'équilibre social et le cadre de vie ?

ImmoMako croise des données publiques françaises (ventes immobilières, revenus, taux de crédit,
équipements, sécurité) au niveau de la commune, et les expose dans une application cartographique.
La chaîne est complète : ingestion, modélisation, tests, orchestration, API et interface.

**[Essayer en ligne](https://immomako.vercel.app/)**, sans compte. Le serveur gratuit s'endort sans visite : la première
page peut prendre une minute.

**Technologies** : Python, SQL, dbt, PostgreSQL, Airflow, Docker, GitHub Actions, NestJS, Next.js.

![Démonstration : budget, priorités, classement, carte et fiche d'une commune](docs/images/demo.gif)

## Résultats

Chargement national, ventes de 2021 à 2025 :

- 20,4 millions de lignes DVF, pour 34 920 communes ;
- 19 083 communes classées. La plupart des autres ont moins de 5 ventes sur un an ;
- la note avantage les petites communes, moins chères et moins exposées à la délinquance :

| Type de commune (INSEE) | Communes classées | Note médiane | Prix médian au m² |
|---|---|---|---|
| Urbain dense | 713 | 22,5 / 100 | 3 245 € |
| Densité intermédiaire | 3 150 | 35,9 / 100 | 2 410 € |
| Rural | 15 220 | 53,6 / 100 | 1 649 € |

C'est pourquoi le classement se filtre par type de commune. Parmi les villes denses de plus de
20 000 habitants, les mieux notées avec les réglages conseillés sont Montbéliard, Saint-Étienne,
Belfort, Roanne et Perpignan. Toulouse dépasse seulement 4 % des communes de France, mais 44 % des
communes denses.

<details>
<summary>Voir le classement et la fiche d'une commune</summary>

![Classement des communes selon le budget et les priorités](docs/images/classement.png)

![Fiche de Toulouse : ventes, indicateurs sociaux et services](docs/images/fiche-commune.png)

</details>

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
| [`data_platform/`](data_platform/) | Ingestion Python, modèles dbt, DAGs Airflow, warehouse PostgreSQL |
| [`backend/`](backend/) | API NestJS qui sert les marts |
| [`frontend/`](frontend/) | Application Next.js (carte, classement, tableaux de bord) |
| [`docs/`](docs/) | Flux de données, orchestration, indicateurs, déploiement |

Quelques choix techniques :

- **Chargements sûrs** : chaque source est remplacée dans une seule transaction. Si un téléchargement
  échoue, les anciennes données restent en place.
- **Volume** : les ventes sont chargées avec `COPY`, toutes les années dans la même transaction.
- **Qualité** : 116 tests de données et 2 tests unitaires dbt, 109 tests Python, sur une base séparée.
- **Intégration continue** : données, imports Airflow, API et application sont testés à chaque push sur `main`.

**[Documentation des données](https://mayandre95.github.io/ImmoMako/)** : description, tests et code SQL de
chaque table, générés par dbt. Le bouton en bas à droite affiche le trajet des données, de la source à
l'application. En local : `make docs`.

**[Documentation de l'API](https://mayandre95.github.io/ImmoMako/api/)** : routes, paramètres et réponses, avec
Swagger. Pour essayer les routes, lancer `make app` puis ouvrir <http://localhost:3001/docs>.

## Sources de données

| Source | Producteur | Apport |
|---|---|---|
| DVF géolocalisées | DGFiP / Etalab | prix de vente, surface, type de bien |
| COG | INSEE | référentiel communes, départements, régions |
| FiLoSoFi | INSEE | revenu médian, taux de pauvreté |
| BPE | INSEE | services du quotidien (écoles, santé, commerces, sport, culture) |
| Accès aux généralistes (APL) | DREES | consultations accessibles par habitant |
| Grille de densité | INSEE, via la BPE | type de commune : dense, intermédiaire, rural |
| Recensement, CSP | INSEE | diversité socioprofessionnelle |
| QPV | ANCT | quartiers prioritaires |
| Taux de crédit immobilier (MIR) | BCE | capacité d'emprunt |
| Taxe foncière | DGFiP | coût de détention |
| Délinquance enregistrée | SSMSI | sécurité |
| Codes postaux | La Poste | correspondance commune / code postal |

URLs et provenance : [`data_platform/README.md`](data_platform/README.md) et
[`data_platform/data/raw/SOURCES.md`](data_platform/data/raw/SOURCES.md).

Les conditions d'utilisation des DVF interdisent d'identifier les personnes et d'indexer les ventes dans
les moteurs de recherche. L'extrait fourni ne contient donc ni adresse ni numéro de parcelle, et
l'application refuse l'indexation.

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
| Le score utilise les 12 derniers mois de ventes, même si la période affichée change | Un acheteur paie le prix d'aujourd'hui, et les autres sources n'ont qu'une seule année. |
| La note reste nationale, avec en plus une comparaison entre communes du même type | Des poids différents selon la taille donneraient des notes impossibles à comparer. |
| Les restaurants sont affichés, mais ne comptent pas | Leur nombre suit surtout le tourisme, pas la vie quotidienne. |

### Un biais corrigé : le comptage des soignants

La base des équipements compte une école par lieu, mais les soignants libéraux un par un : un cabinet
de cinq infirmiers pesait autant que cinq écoles. La santé représentait ainsi 44 % des équipements.
Trois méthodes ont été comparées sur toute la France, pour les généralistes, dentistes, infirmiers et
kinésithérapeutes :

| Méthode | Unités comptées | Part de la santé | Défaut |
|---|---|---|---|
| Chaque soignant | 298 267 | 44 % | favorise les communes qui concentrent les cabinets |
| **Une fois par métier et par adresse** (retenue) | 143 686 | 29 % | ignore la taille du cabinet |
| Une fois par adresse | 121 968 | 27 % | une maison de santé avec médecin et dentiste ne compte que pour un |

La méthode retenue mesure la variété des services proches. Elle ne dit pas s'il est facile d'obtenir un
rendez-vous : la fiche affiche donc aussi l'accès aux généralistes calculé par la DREES, hors score. Un
test dbt vérifie que chaque cabinet n'est compté qu'une fois.

### Une erreur corrigée : le prix au m² des maisons

Dans DVF, une ligne n'est pas une vente. Le prix total est répété sur chaque ligne, et une maison est
répétée pour chaque usage de son terrain. Une maison de 110 m² vendue 170 000 €, avec jardin et cour,
comptait ainsi pour 220 m² : 773 € du m² au lieu de 1 545 €.

17 % des ventes de maisons étaient concernées. La correction fait passer le prix médian des communes
rurales de 1 329 à 1 649 € du m². Un test unitaire dbt reprend ce cas et celui d'un immeuble vendu en une fois.

### Couverture et limites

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

## Essayer le projet sur sa machine

La [version en ligne](https://immomako.vercel.app/) couvre toute la France, mais sa carte montre seulement les
ventes de 2025. Le projet complet se lance en local.

Prérequis : Docker démarré, Python 3.9+ et `make`. Sous Windows, passer par WSL.

```bash
make demo
```

Cette commande démarre PostgreSQL, charge un extrait réel des sources (90 communes, 20 ventes au plus par
commune et par an), construit et teste les modèles dbt, puis lance l'application sur <http://localhost:3000> et l'API sur
<http://localhost:3001/docs>. Il suffit ensuite de cliquer sur « Essayer sans compte ».
`make stop` arrête tout, `make help` liste les autres commandes.

Pour toute la France, `make data` télécharge et charge les sources complètes à la place de l'extrait
(environ 15 minutes et 20 Go de disque), puis `make app` lance l'application.
Si un site public est en panne, le message d'erreur donne la commande pour reprendre à la bonne étape.

Les ventes s'arrêtent au 31 décembre 2025 : c'est la dernière version publiée avec les coordonnées GPS
(vérifié en décembre 2026).

Lancement étape par étape : [`docs/lancement_projet_fr.md`](docs/lancement_projet_fr.md).
Hébergement gratuit, avec une base allégée : [`docs/deploiement_fr.md`](docs/deploiement_fr.md).

## Tests

```bash
make test      # loaders (pytest) et modèles dbt, sur une base isolée
make test-app  # API (Jest) et application (Vitest), nécessite Node.js 20+
```

## Origine et licence

ImmoMako est parti d'un projet scolaire réalisé en groupe, que j'ai ensuite repris, corrigé et terminé seul.

Le code est publié pour consultation, sans licence de réutilisation. Les données restent soumises aux
conditions de leurs producteurs, Licence Ouverte pour la plupart.
