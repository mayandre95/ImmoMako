{{
  config(
    materialized='view',
    tags=['bpe', 'staging'],
  )
}}

-- Staging: INSEE BPE équipements. Grain = one raw CSV row (one équipement).
SELECT
    raw_id,
    ingested_at,
    source_file,
    source_row_number,
    millesime,
    NULLIF(TRIM(an), '') AS an,
    NULLIF(TRIM(dciris), '') AS dciris,
    NULLIF(TRIM(dep), '') AS dep,
    NULLIF(TRIM(reg), '') AS reg,
    NULLIF(TRIM(typequ), '') AS typequ,
    NULLIF(TRIM(lambert_x), '')::double precision AS lambert_x,
    NULLIF(TRIM(lambert_y), '')::double precision AS lambert_y,
    NULLIF(TRIM(qualite_xy), '') AS qualite_xy,
    NULLIF(TRIM(numvoie), '') AS numvoie,
    NULLIF(TRIM(indrep), '') AS indrep,
    NULLIF(TRIM(typvoie), '') AS typvoie,
    NULLIF(TRIM(libvoie), '') AS libvoie,
    NULLIF(TRIM(longitude), '')::double precision AS longitude,
    NULLIF(TRIM(latitude), '')::double precision AS latitude,
    CASE WHEN TRIM(dens3) IN ('1', '2', '3') THEN TRIM(dens3)::int END AS density_level,
    CASE
        WHEN NULLIF(TRIM(dciris), '') IS NULL THEN NULL
        WHEN LENGTH(TRIM(dciris)) >= 5 THEN LEFT(TRIM(dciris), 5)
    END AS code_commune,
    CASE
        WHEN NULLIF(TRIM(dciris), '') IS NULL THEN NULL
        WHEN LENGTH(TRIM(dciris)) = 9 THEN TRIM(dciris)
    END AS code_iris
FROM {{ source('raw', 'raw_bpe_equipement') }}
