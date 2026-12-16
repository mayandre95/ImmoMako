{{
  config(
    materialized='view',
    tags=['bpe', 'core'],
  )
}}

-- Core: INSEE density grid (3 levels). BPE repeats the level of the commune on each of its facilities.
SELECT
    code_commune,
    CASE MAX(density_level)
        WHEN 1 THEN 'dense'
        WHEN 2 THEN 'intermediate'
        WHEN 3 THEN 'rural'
    END AS density_type
FROM {{ ref('stg_bpe__equipement') }}
WHERE code_commune IS NOT NULL
  AND density_level IS NOT NULL
GROUP BY code_commune
