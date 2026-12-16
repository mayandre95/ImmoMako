{{
  config(
    materialized='view',
    tags=['securite', 'core'],
  )
}}

-- Core: overall recorded-crime rate per commune for the latest available year.
-- total_crime_rate_per_1000 sums the rates of all crime families, per 1,000 inhabitants
-- (an exposure proxy). Two traps of the source:
--   - burglaries are published per 1,000 dwellings: converted to inhabitants here;
--   - "Usage de stupéfiants (AFD)" is part of "Usage de stupéfiants": left out.
-- indicator_count tracks how many families were published.
-- Small counts are confidential: SSMSI then gives an estimated rate, used here so that
-- small communes do not look safer than they are.
WITH latest_per_commune AS (
    SELECT
        code_commune,
        MAX(annee) AS annee
    FROM {{ ref('stg_delinquance') }}
    WHERE code_commune IS NOT NULL
      AND annee IS NOT NULL
    GROUP BY code_commune
)

SELECT
    d.code_commune,
    d.annee,
    ROUND(SUM(
        COALESCE(d.taux_pour_mille, d.taux_estime_pour_mille)
        * CASE
            WHEN d.indicateur = 'Cambriolages de logement' THEN d.dwellings / NULLIF(d.population, 0)
            ELSE 1
          END
    ), 6) AS total_crime_rate_per_1000,
    SUM(d.nombre) AS total_crime_count,
    MAX(d.population) AS population,
    COUNT(*) FILTER (WHERE d.taux_pour_mille IS NOT NULL) AS indicator_count
FROM {{ ref('stg_delinquance') }} d
JOIN latest_per_commune l
  ON l.code_commune = d.code_commune
 AND l.annee = d.annee
WHERE d.indicateur IS DISTINCT FROM 'Usage de stupéfiants (AFD)'
GROUP BY d.code_commune, d.annee
