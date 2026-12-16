{{
  config(
    materialized='view',
    tags=['bpe', 'core'],
  )
}}

-- Core: BPE équipement with valid commune code, and its category when it is an everyday service. Grain = one équipement (raw row).
SELECT
    raw_id AS normalized_equipment_id,
    ingested_at,
    source_file,
    source_row_number,
    millesime,
    an,
    dciris,
    code_commune,
    code_iris,
    dep AS code_departement,
    reg AS code_region,
    typequ,
    COALESCE(s.equipment_category, 'other') AS equipment_category,
    -- What counts as one service: the practice address for health professions, the row otherwise.
    CASE
        WHEN s.count_once_per_address AND libvoie IS NOT NULL
        THEN concat_ws('|', typequ, COALESCE(numvoie, ''), COALESCE(indrep, ''), COALESCE(typvoie, ''), libvoie)
        WHEN s.count_once_per_address AND longitude IS NOT NULL
        THEN concat_ws('|', typequ, longitude, latitude)
        ELSE raw_id::text
    END AS service_key,
    lambert_x,
    lambert_y,
    qualite_xy,
    longitude,
    latitude
FROM {{ ref('stg_bpe__equipement') }} e
LEFT JOIN {{ ref('bpe_daily_service') }} s USING (typequ)
WHERE code_commune IS NOT NULL
  AND typequ IS NOT NULL
