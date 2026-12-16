-- INSEE renames facility codes between editions (nursery schools moved from C101 to C107). A code
-- of the seed that no longer appears in the loaded file would silently count zero.
SELECT s.typequ, s.label
FROM {{ ref('bpe_daily_service') }} s
LEFT JOIN {{ ref('fact_equipment') }} f ON f.typequ = s.typequ
WHERE f.typequ IS NULL
