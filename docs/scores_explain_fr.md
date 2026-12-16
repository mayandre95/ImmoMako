# Guide des indicateurs du tableau de bord

Ce document suit **l'interface ImmoMako** : mêmes titres de cartes, mêmes libellés de métriques, mêmes textes d'aide que dans l'application (fichiers i18n `fr.ts`).

Pour chaque métrique :

| Élément UI | Rôle |
|------------|----------------------|
| **Valeur** | Le chiffre principal affiché |
| **Indice** (sous la valeur) | Phrase courte pour interpréter d'un coup d'œil |
| **?** (popover) | Explication détaillée |
| **Calcul** | Logique mathématique ou source de données (non affiché dans l'UI) |

Ordre d'affichage sur le tableau de bord : **Marché immobilier** → **Indicateurs sociaux** → **Services du quotidien** → **Score d'opportunité** → **Historique prix / m²**.

Implémentation technique : mart dbt [`app_opportunity_score.sql`](../data_platform/dbt/models/marts/app_opportunity_score.sql).

---

## Marché immobilier

**Sous-titre :** Prix et volumes de vente  
**Source :** DVF - *Demandes de Valeurs Foncières, filtrées par commune et type de bien.*  
**Filtre :** Type de bien (Tous types / Appartement / Maison)

### Ventes

| | |
|---|---|
| **Valeur** | Nombre entier de ventes |
| **Indice** | *Ventes déclarées* |
| **?** | Nombre de ventes immobilières déclarées pour la commune et le type de bien sélectionnés. |
| **Calcul** | Comptage des lignes DVF `Vente` avec `valeur_fonciere` positive, pour la commune et la période filtrées. |

### Prix médian

| | |
|---|---|
| **Valeur** | Montant en € (ex. `250 000 €`) |
| **Indice** | *Prix de vente médian* |
| **?** | Prix de vente déclaré médian sur les transactions correspondantes. |
| **Calcul** | 50e percentile (`percentile_cont(0.5)`) de `valeur_fonciere` sur les ventes filtrées. |

### €/m² (bâti)

| | |
|---|---|
| **Valeur** | Prix au m² en € (ex. `4 200 €/m²`) |
| **Indice** | *Surface bâtie uniquement* |
| **?** | Prix médian au m² de surface bâtie, lorsque disponible. |
| **Calcul** | 50e percentile de `price_per_sqm_built` au niveau **vente** (id_mutation) : prix total / somme des surfaces bâties (maison ou appartement), pas par ligne DVF. |

### Période

| | |
|---|---|
| **Valeur** | Plage de dates (ex. `15-01-2025 → 19-12-2025`, en anglais `15 Jan 2025 → 19 Dec 2025`) |
| **Indice** | *Première à dernière vente* |
| **?** | Dates de vente la plus ancienne et la plus récente dans cette vue. |
| **Calcul** | `MIN` et `MAX` de `date_mutation` sur les ventes incluses dans le filtre. |

---

## Accessibilité

**Sous-titre :** Prix d'achat rapporté à la capacité d'emprunt locale  
**Source :** ImmoMako (DVF + INSEE Filosofi + BCE + DGFiP) - *Croisement du prix médian de vente, du revenu médian des ménages et du taux de crédit habitat en vigueur.*  
**Composant UI :** `AffordabilityCard` (tableau de bord commune).

### Accessibilité

| | |
|---|---|
| **Valeur** | Multiplicateur (ex. `1,8×`) - ligne mise en avant, avec verdict *Accessible / Tendu / Peu accessible* |
| **Indice** | *Prix médian rapporté à la capacité d'emprunt. Plus bas = plus accessible* |
| **?** | Rapport entre le prix médian de vente de la commune et la capacité d'emprunt d'un ménage médian. Un ratio de 1,8× signifie que le prix médian représente 1,8 fois ce qu'un ménage médian peut emprunter. Plus le ratio est bas, plus le logement est accessible. |
| **Calcul** | `price_to_capacity_ratio` = prix médian de vente (`median_valeur_fonciere`) ÷ capacité d'emprunt (`borrowing_capacity_eur`). Le verdict découpe ce ratio en paliers *Accessible / Tendu / Peu accessible*. |

### Capacité d'emprunt

| | |
|---|---|
| **Valeur** | Montant en € (ex. `210 000 €`), avec le taux réel utilisé (ex. `3,10 %`) |
| **Indice** | *Montant empruntable par un ménage médian* |
| **?** | Estimation du capital qu'un ménage au revenu médian de la commune peut emprunter, sur 20 ans, au taux de crédit habitat en vigueur. |
| **Calcul** | `borrowing_capacity_eur` : mensualité soutenable = revenu médian × taux d'endettement (DTI, **35 %**) / 12, capitalisée sur `assumed_term_months` (**240 mois**) au taux mensuel `assumed_interest_rate`. Ce taux est le **taux mensuel RÉEL de la BCE** (série MIR crédits habitat France `M.FR.B.A2C.A.R.A.2250.EUR.N`, ex. `3,10 %`), et non un `0.035` codé en dur. |

### Prix médian de vente

| | |
|---|---|
| **Valeur** | Montant en € (ex. `250 000 €`) |
| **Indice** | *Prix de vente médian de la commune* |
| **?** | Prix de vente déclaré médian sur la commune, utilisé comme numérateur du ratio d'accessibilité. |
| **Calcul** | `median_valeur_fonciere` - médiane DVF de `valeur_fonciere` sur les ventes de la commune. |

### Taxe foncière

| | |
|---|---|
| **Valeur** | Pourcentage (ex. `24,5 %`) |
| **Indice** | *Charge annuelle récurrente* |
| **?** | Taux global de taxe foncière sur les propriétés bâties appliqué dans la commune : charge annuelle récurrente à prévoir après l'achat, en plus du remboursement du crédit. |
| **Calcul** | `property_tax_rate_pct` - taux global bâti publié par la **DGFiP**. |

---

## Indicateurs sociaux

**Sous-titre :** Revenus, pauvreté et inégalités  
**Source :** INSEE Filosofi - *Indicateurs de revenus, pauvreté et allocations familiales au niveau communal, publiés par l'INSEE.*  
**Détail source :** *Millésime de référence : {année}*

### Revenu médian

| | |
|---|---|
| **Valeur** | Montant en €/an (ex. `22 500 €`) |
| **Indice** | *€/an par ménage* |
| **?** | Revenu médian disponible des ménages de la commune (€ par an). |
| **Calcul** | Champ FiLoSoFi `med` - revenu médian disponible par unité de consommation. Dernier millésime par commune. |

### Taux de pauvreté

| | |
|---|---|
| **Valeur** | Pourcentage (ex. `14,2 %`) |
| **Indice** | *Sous le seuil de pauvreté* |
| **?** | Part des ménages sous le seuil de pauvreté national. |
| **Calcul** | Champ FiLoSoFi `tp60` - part de la population sous 60 % du niveau de vie médian national. |

### Inégalités

| | |
|---|---|
| **Valeur** | Multiplicateur (ex. `3,1×`) |
| **Indice** | *Un ratio plus faible signifie des revenus plus proches* - ou, si D1/D9 disponibles : *10 % modestes : {d1}/an · 10 % aisés : {d9}/an. Un ratio plus faible signifie des revenus plus proches* |
| **?** (sans montants D1/D9) | Ratio interdécile INSEE (D9/D1) : revenu des 10 % les plus aisés divisé par celui des 10 % les plus modestes. Les communes françaises se situent souvent entre 3 et 8, sans plafond fixe. Plus bas = plus égalitaire. |
| **?** (avec ratio seul) | Les 10 % les plus aisés gagnent environ {ratio} fois plus que les 10 % les plus modestes. Plus bas = mieux : vers 3, l'écart est modéré ; au-delà de 6, les inégalités sont marquées. |
| **?** (avec D1 et D9) | 10 % modestes : env. {d1}/an. 10 % aisés : env. {d9}/an (écart {ratio}×). Plus bas = mieux : un ratio plus faible signifie des revenus plus proches. |
| **Calcul** | Champ FiLoSoFi `rd` = **D9 / D1** (9e décile ÷ 1er décile du revenu par unité de consommation). Champs `d1` et `d9` pour les montants absolus. **Non utilisé** dans le score. Carte affichée seulement si la valeur existe : l'INSEE ne la publie plus par commune pour 2023. |

### Bénéficiaires CAF

| | |
|---|---|
| **Valeur** | Pourcentage (ex. `18,5 %`) |
| **Indice** | *Part allocations familiales* - ou, si quartiers IRIS : *{n} quartier(s)* |
| **?** | Part des ménages bénéficiaires des allocations familiales (CAF). Si la commune a des zones IRIS : mention du détail par quartier disponible. |
| **Calcul** | Champ FiLoSoFi `pcaf` (`income_share_caf_pct`). Le nombre de quartiers IRIS vient d'un comptage séparé côté API. Même remarque que pour les inégalités : carte masquée sans valeur publiée. |

---

## Services du quotidien

**Sous-titre :** Écoles, santé, commerces, sport et culture  
**Source :** Base permanente des équipements (BPE, INSEE)  
**Détail source :** *Millésime de référence : {année}*

Seuls les services utiles au quotidien sont comptés. La liste exacte des types, avec leurs libellés
INSEE, est dans [`bpe_daily_service.csv`](../data_platform/dbt/seeds/bpe_daily_service.csv).

| Carte | Colonne | Contenu |
|---|---|---|
| **Total** | `equipment_total_count` | somme des quatre catégories ; pour 1 000 habitants, elle donne la note **Équipements par habitant** |
| **Éducation** | `education_count` | écoles maternelles et élémentaires, collèges, lycées |
| **Santé** | `health_count` | généralistes, dentistes, infirmiers, kinésithérapeutes, pharmacies, laboratoires, centres de santé, hôpitaux |
| **Commerces** | `commerce_count` | commerces alimentaires, presse, points de service de La Poste |
| **Sport & culture** | `sport_culture_count` | équipements sportifs courants, cinémas, bibliothèques, conservatoires, musées, salles de spectacle |

Non comptés : restaurants, taxis, artisans du bâtiment, agences immobilières, médecins spécialistes,
enseignement supérieur, tourisme.

Limite : chaque équipement compte pour un, qu'il s'agisse d'un hôpital ou d'un terrain de pétanque.
Les soignants, déclarés un par un, pèsent souvent plus de la moitié du total.

---

## Score d'opportunité

**Sous-titre :** Prix, mixité sociale, équipements et sécurité  
**Grain :** une ligne par commune. Paris, Lyon et Marseille sont notées par arrondissement.

Chaque critère est une note **0-100** : la position de la commune parmi toutes les communes classées.
**Plus c'est élevé, mieux c'est.** C'est un classement relatif, pas une note absolue.

| Critère | Poids conseillé | Mesure | Source |
|---|---|---|---|
| **Prix** | 50 % | prix médian au m² sur les 12 derniers mois de ventes ; moins cher = mieux | DVF |
| **Mixité sociale** | 25 % | diversité des 6 catégories socioprofessionnelles ; plus varié = mieux | INSEE, recensement |
| **Équipements par habitant** | 15 % | services du quotidien pour 1 000 habitants ; plus = mieux | BPE |
| **Sécurité** | 10 % | faits enregistrés pour 1 000 habitants ; moins = mieux | SSMSI |

```
note d'un critère = 100 × PERCENT_RANK() parmi les communes classées (inversé pour prix et sécurité)
votre score       = somme(poids × note) / somme(poids)
```

Exemple avec les poids conseillés : prix 80, mixité 60, équipements 40, sécurité 50
→ `0,50×80 + 0,25×60 + 0,15×40 + 0,10×50 = 66`.

Les poids viennent des curseurs de l'utilisateur. Un curseur à 0 retire le critère. Si tous sont à 0,
les poids conseillés s'appliquent.

### Le budget est un filtre

Il ne donne pas de points. Avec un revenu renseigné, l'application calcule la capacité d'emprunt, ajoute
l'apport, divise par la surface voulue et écarte les communes dont le prix médian au m² est supérieur.
Les frais de notaire ne sont pas inclus.

### Diversité socioprofessionnelle

Indice de Simpson : `1 - somme(part de chaque catégorie²)`. Il vaut 0 si tous les actifs sont dans la
même catégorie, et 0,83 si les six sont à égalité. Le revenu, la pauvreté et les quartiers
prioritaires sont affichés sur la fiche mais ne comptent pas.

### Communes non classées

Une commune est classée seulement si ses quatre critères sont connus. Un revenu non publié (Guadeloupe,
Martinique, Guyane, très petites communes) n'empêche pas le classement. Sinon la fiche affiche « Pas d'informations
suffisantes pour classer cette commune » avec la raison (colonne `missing_data`) :

| Code | Raison |
|---|---|
| `price_not_published` | Bas-Rhin, Haut-Rhin, Moselle et Mayotte ne figurent pas dans DVF |
| `no_sales`, `too_few_sales` | aucune vente, ou moins de 5 sur un an |
| `social_mix`, `equipment`, `safety` | donnée du critère absente |
| `split_by_arrondissement` | ville entière de Paris, Lyon ou Marseille : choisir un arrondissement |

---

## Historique prix / m²

**Sous-titre :** Médiane mensuelle au m²  
**Source :** DVF - *Prix médian mensuel de vente au m², issu des ventes immobilières déclarées.*

| | |
|---|---|
| **Graphique** | Courbe de la médiane €/m² par mois pour la commune |
| **Axe Y** | €/m² |
| **Série** | *Médiane / m²* |
| **Calcul** | Même logique que **€/m² (bâti)** sur la carte Marché immobilier, mais agrégée **mois par mois** (`app_city_housing_summary`, grain commune × mois). |

---

## Aide-mémoire présentation

1. **Commencer par le contexte** : commune sélectionnée, filtres actifs (type de bien, période).
2. **Marché immobilier** : chiffres bruts DVF (volume, prix, €/m²).
3. **Indicateurs sociaux** : profil social (revenus, pauvreté, quartiers prioritaires).
4. **Services du quotidien** : décomptes BPE par catégorie.
5. **Score d'opportunité** : synthèse 0-100 - expliquer que c'est un **classement relatif** vs les autres communes, pas une note absolue.
6. **Historique** : tendance dans le temps sur le même indicateur €/m².

### `PERCENT_RANK()` (pour les questions techniques)

Fonction SQL utilisée pour les scores 0-100 : position relative entre 0 (plus bas) et 1 (plus haut) dans la distribution, avec gestion des ex æquo.
