{{
  config(
    materialized='view',
    tags=['sante', 'staging'],
  )
}}

-- Staging: DREES accessibility to general practitioners. Grain = one raw row (commune).
SELECT
    raw_id,
    ingested_at,
    source_file,
    source_row_number,
    CASE WHEN annee ~ '^[0-9]{4}$' THEN annee::int END AS annee,
    NULLIF(TRIM(codgeo), '') AS code_commune,
    NULLIF(TRIM(nom_commune), '') AS nom_commune,
    -- Excel stores 1.953 as 1.9530000000000001.
    ROUND({{ parse_decimal('apl_generaliste') }}, 3) AS gp_visits_per_inhabitant
FROM {{ source('raw', 'raw_apl') }}
