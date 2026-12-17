{% docs __overview__ %}

# ImmoMako : documentation des données

ImmoMako compare les communes françaises selon le prix des logements, la mixité sociale, les équipements
et la sécurité. Ce site décrit les tables construites avec dbt. Les descriptions sont en anglais, comme le code.

## Par où commencer

- [app_opportunity_score](#!/model/model.immomako.app_opportunity_score) : la table finale du classement, une ligne par commune
- [dvf_mutation_price](#!/model/model.immomako.dvf_mutation_price) : le prix au m² de chaque vente
- le bouton rond en bas à droite : le trajet des données, de la source à l'application

## Les étapes

| Dossier | Rôle |
|---|---|
| `staging` | nettoie et type les données brutes, une source à la fois |
| `core` | met en commun les règles : une ligne par vente, une valeur par commune |
| `marts` | tables finales, lues par l'API |

[Application en ligne](https://immomako.vercel.app/) · [Documentation de l'API](https://mayandre95.github.io/ImmoMako/api/) · [Code source et résultats](https://github.com/mayandre95/ImmoMako)

{% enddocs %}
