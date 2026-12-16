{{
  config(
    materialized='view',
    tags=['qpv', 'staging'],
  )
}}

-- Staging: ANCT QPV list. Grain = one quartier prioritaire × host commune.
-- The source drops leading zeros ("1053" for 01053) and lists several communes in one
-- cell when a quartier spans them ("02571; 02691"): split the list, then pad to 5 chars.
SELECT
    raw_id,
    ingested_at,
    source_file,
    source_row_number,
    NULLIF(TRIM(code_qp), '')   AS code_qp,
    NULLIF(TRIM(lib_qp), '')    AS nom_qp,
    LPAD(TRIM(commune.code), 5, '0') AS code_commune,
    NULLIF(TRIM(SPLIT_PART(lib_com, ';', commune.position::int)), '') AS nom_commune,
    LPAD(NULLIF(TRIM(insee_dep), ''), 2, '0') AS code_departement,
    NULLIF(TRIM(siren_epci), '') AS siren_epci
FROM {{ source('raw', 'raw_qpv') }}
CROSS JOIN LATERAL UNNEST(STRING_TO_ARRAY(insee_com, ';')) WITH ORDINALITY AS commune (code, position)
WHERE NULLIF(TRIM(code_qp), '') IS NOT NULL
  AND NULLIF(TRIM(commune.code), '') IS NOT NULL
