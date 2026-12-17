# Déploiement de ImmoMako en ligne

Stack conteneurisée : **Postgres/PostGIS + API NestJS + frontend Next.js**, orchestrée par
`docker-compose.prod.yml` (racine du dépôt). Objectif : une commande pour tout lancer.

> Le déploiement nécessite un serveur ou un compte cloud, un domaine et des secrets dédiés.

## 1. Prérequis
- Docker + Docker Compose v2 sur la machine cible (VPS, ou local pour tester).
- Ports libres : `3000` (front), `3001` (API), `5432` (Postgres, interne).

## 2. Secrets (fichier `.env` à la racine, à côté du compose)
```env
POSTGRES_PASSWORD=un-mot-de-passe-fort
JWT_SECRET=une-chaine-aleatoire-longue
# URL PUBLIQUE de l'API vue par le navigateur (compilée dans le bundle Next au build) :
NEXT_PUBLIC_API_URL=https://api.mondomaine.fr    # en local : http://localhost:3001
CORS_ORIGIN=https://mondomaine.fr                # en local : http://localhost:3000
COOKIE_SECURE=true                               # true derrière HTTPS
```
`NEXT_PUBLIC_API_URL` est **figée au build** du frontend : si tu changes de domaine, rebuild
l'image front (`--build`).

## 3. Lancer la stack
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
- Front : http://localhost:3000
- API + Swagger : http://localhost:3001/docs

## 4. Charger les données (indispensable — le warehouse démarre vide)
Les conteneurs montent une base **vide**. Il faut exécuter une fois les loaders + dbt contre
elle (voir [lancement_projet_fr.md](lancement_projet_fr.md) et
[data/raw/SOURCES.md](../data_platform/data/raw/SOURCES.md)).

Publie temporairement le port Postgres pour charger depuis l'hôte, puis retire-le :
```bash
# ajoute temporairement sous le service postgres :  ports: ["5432:5432"]
cd data_platform
./scripts/bootstrap_venv.sh
POSTGRES_PASSWORD="$POSTGRES_PASSWORD" ./scripts/load_all_default.sh        # DVF, COG, BPE, FiLoSoFi, taux, taxe, QPV, RP, délinquance, codes postaux, APL + dbt
```
Astuce essais rapides : `DVF_MAX_ROWS=50000 SKIP_DBT=1 ./scripts/load_all_default.sh`.

## 5. Mise à jour
```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

## Version en ligne gratuite (Neon, Render, Vercel)

Application : <https://immomako.vercel.app/>. API : <https://immomako-api.onrender.com/docs>.

La base complète pèse 15 Go, bien plus que les offres gratuites. La version en ligne contient seulement
ce que l'application lit, soit environ 600 Mo. Le projet complet ne change pas.

| | Projet complet | Version en ligne |
|---|---|---|
| Communes, classement, fiches | toute la France | toute la France |
| Prix, par période et type de bien | 2021 à 2025 | 2021 à 2025 |
| Ventes affichées sur la carte | 2021 à 2025 | 2025 |
| Création de compte | oui | non, accès invité |
| Liste détaillée des équipements (API) | oui | non, seulement les totaux par commune |

### 1. Base : Neon
1. Créer un projet PostgreSQL 16 ou plus, région Francfort.
2. Copier l'adresse de connexion **directe** (sans `-pooler`).
3. Avec les données nationales chargées en local (`make data`), lancer :

```bash
read -rs ONLINE_DATABASE_URL && export ONLINE_DATABASE_URL   # coller l'adresse, puis Entrée
make online
```

L'adresse contient un mot de passe : ne jamais l'écrire dans un fichier du dépôt.

### 2. API : Render
**New > Blueprint**, choisir le dépôt : Render lit [`render.yaml`](../render.yaml) et demande les quatre
valeurs `POSTGRES_*`, à reprendre de l'adresse Neon (`postgresql://USER:PASSWORD@HOST/DB`).

### 3. Application : Vercel
**Add New > Project**, choisir le dépôt, **Root Directory** : `frontend`, puis ces variables :

| Variable | Valeur |
|---|---|
| `NEXT_PUBLIC_API_URL` | `/api` |
| `API_PROXY_URL` | adresse de l'API sur Render, en `https://` |
| `NEXT_PUBLIC_MAP_SALES_SINCE` | `2025` |
| `NEXT_PUBLIC_GUEST_ONLY` | `true` |

L'application relaie les appels vers l'API. Sans cela, le navigateur refuserait le cookie de session, car les
deux domaines sont différents. Après un changement de variable, relancer le déploiement.

### À savoir
- Personne ne peut créer de compte en ligne, seulement entrer comme invité : aucune adresse e-mail n'est
  enregistrée. `GUEST_ONLY` bloque aussi la création côté API.
- L'API s'endort après 15 minutes sans visite. Le réveil prend environ une minute ; l'application l'indique.
- Pour mettre à jour les données : `make data`, puis `make online`. Les invités sont conservés, mais
  l'application est vide pendant le chargement.

## Alternatives cloud (managé)
| Composant | Option simple |
|---|---|
| **Frontend** | Vercel (import du dossier `frontend/`, définir `NEXT_PUBLIC_API_URL`) |
| **API** | Render / Railway / Fly.io (Docker `backend/Dockerfile`, variables d'env de l'étape 2) |
| **Postgres** | Neon / Supabase / Render Postgres (activer l'extension **PostGIS**) |

Avec un Postgres managé, pointe `POSTGRES_*` de l'API dessus et exécute l'étape 4 contre lui.
