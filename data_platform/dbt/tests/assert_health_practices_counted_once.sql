-- Practitioners of one profession at one address must share a single service_key.
SELECT e.code_commune, e.typequ, e.numvoie, e.indrep, e.typvoie, e.libvoie
FROM {{ ref('stg_bpe__equipement') }} e
JOIN {{ ref('bpe_daily_service') }} s ON s.typequ = e.typequ AND s.count_once_per_address
JOIN {{ ref('fact_equipment') }} f ON f.equipment_id = e.raw_id
WHERE e.libvoie IS NOT NULL
GROUP BY e.code_commune, e.typequ, e.numvoie, e.indrep, e.typvoie, e.libvoie
HAVING COUNT(DISTINCT f.service_key) > 1
