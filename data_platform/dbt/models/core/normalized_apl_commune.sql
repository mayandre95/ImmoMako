{{
  config(
    materialized='view',
    tags=['sante', 'core'],
  )
}}

-- Core: latest accessibility to general practitioners per commune.
SELECT DISTINCT ON (code_commune)
    code_commune,
    annee,
    gp_visits_per_inhabitant
FROM {{ ref('stg_apl') }}
WHERE code_commune IS NOT NULL
ORDER BY code_commune, annee DESC NULLS LAST, raw_id DESC
