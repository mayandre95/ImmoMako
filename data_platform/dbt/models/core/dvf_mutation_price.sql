{{
  config(
    materialized='table',
    indexes=[{'columns': ['code_commune', 'date_mutation']}, {'columns': ['date_mutation']}],
    tags=['dvf', 'core'],
  )
}}

/*
  One row per DVF mutation (id_mutation × commune).

  In geo-DVF, valeur_fonciere is the total sale price and is repeated on every
  CSV line of the same mutation. Dividing by a single line's surface_reelle_bati
  inflates €/m² (classic multi-lot bug). Use the sum of dwelling surfaces instead.

  The source also repeats each dwelling for every land use of its parcel ("jardins", "sols"...).
  A house of 110 m² with two land uses must count for 110 m², not 220: copies are counted within
  one land use. Two identical flats of the same building still count twice.

  A table, not a view: the API filters it by commune, period and property type on each request.
*/
WITH dwelling_by_land_use AS (
    SELECT
        id_mutation,
        code_commune,
        id_parcelle,
        longitude,
        latitude,
        type_local,
        surface_reelle_bati,
        nombre_pieces_principales,
        nature_culture,
        nature_culture_speciale,
        surface_terrain,
        MAX(nom_commune) AS nom_commune,
        MAX(date_mutation) AS date_mutation,
        MAX(valeur_fonciere) AS valeur_fonciere,
        COUNT(*) AS copies
    FROM {{ ref('normalized_dvf_transaction') }}
    WHERE nature_mutation = 'Vente'
      AND valeur_fonciere > 0
      AND id_mutation IS NOT NULL
      AND code_commune IS NOT NULL
      AND type_local IN ('Maison', 'Appartement')
      AND surface_reelle_bati >= 10
    GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11
),

dwelling AS (
    SELECT
        id_mutation,
        code_commune,
        type_local,
        surface_reelle_bati,
        MAX(nom_commune) AS nom_commune,
        MAX(date_mutation) AS date_mutation,
        MAX(valeur_fonciere) AS valeur_fonciere,
        MAX(copies) AS dwelling_count
    FROM dwelling_by_land_use
    GROUP BY
        id_mutation, code_commune, id_parcelle, longitude, latitude,
        type_local, surface_reelle_bati, nombre_pieces_principales
),

mutation_building AS (
    SELECT
        id_mutation,
        code_commune,
        MAX(nom_commune) AS nom_commune,
        MAX(date_mutation) AS date_mutation,
        MAX(valeur_fonciere) AS valeur_fonciere,
        SUM(surface_reelle_bati * dwelling_count) AS total_surface_bati,
        BOOL_OR(type_local = 'Maison') AS has_house,
        BOOL_OR(type_local = 'Appartement') AS has_apartment
    FROM dwelling
    GROUP BY id_mutation, code_commune
)

SELECT
    id_mutation,
    code_commune,
    nom_commune,
    date_mutation,
    valeur_fonciere,
    total_surface_bati,
    has_house,
    has_apartment,
    CASE
        WHEN valeur_fonciere / total_surface_bati BETWEEN 100 AND 30000
        THEN valeur_fonciere / total_surface_bati
    END AS price_per_sqm_built
FROM mutation_building
