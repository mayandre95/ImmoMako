{{
  config(
    materialized='table',
    tags=['bpe', 'app'],
  )
}}

/*
  App-facing aggregate: everyday services per commune (see seeds/bpe_daily_service.csv).

  Health practices count once per profession and address. BPE lists self-employed practitioners one
  by one, so counting rows would compare doctors with schools and favour cities with many of them.
  Restaurants are counted apart: they are shown but not part of the total, which feeds the score.
*/
SELECT
    f.code_commune,
    MAX(d.nom_commune) AS nom_commune,
    MAX(f.millesime) AS bpe_millesime,
    COUNT(DISTINCT f.service_key) FILTER (WHERE f.equipment_category NOT IN ('other', 'restaurant')) AS equipment_total_count,
    COUNT(*) FILTER (WHERE f.equipment_category = 'education') AS education_count,
    COUNT(DISTINCT f.service_key) FILTER (WHERE f.equipment_category = 'health') AS health_count,
    COUNT(*) FILTER (WHERE f.equipment_category = 'commerce') AS commerce_count,
    COUNT(*) FILTER (WHERE f.equipment_category = 'sport_culture') AS sport_culture_count,
    COUNT(*) FILTER (WHERE f.equipment_category = 'restaurant') AS restaurant_count
FROM {{ ref('fact_equipment') }} f
JOIN {{ ref('dim_location') }} d ON d.location_id = f.location_id
GROUP BY f.code_commune
