-- Rules a reader can check by name: whole cities are never ranked, areas without published
-- prices neither, and social mix never depends on income.
SELECT code_commune, 'whole city ranked' AS problem
FROM {{ ref('app_opportunity_score') }}
WHERE code_commune IN ('75056', '13055', '69123') AND is_ranked

UNION ALL

SELECT code_commune, 'ranked without published prices'
FROM {{ ref('app_opportunity_score') }}
WHERE code_departement IN ('57', '67', '68', '976') AND is_ranked

UNION ALL

SELECT code_commune, 'more diverse than the previous commune but a lower social mix score'
FROM (
    SELECT
        code_commune,
        social_mix_score,
        LAG(social_mix_score) OVER (ORDER BY csp_diversity_index) AS previous_score
    FROM {{ ref('app_opportunity_score') }}
    WHERE is_ranked
) ordered
WHERE social_mix_score < previous_score
