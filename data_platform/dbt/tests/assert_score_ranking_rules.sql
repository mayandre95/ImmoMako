-- Rules a reader can check by name: whole cities are never ranked, areas without published
-- prices neither, a missing income never excludes a commune, and social mix ignores income.
SELECT code_commune, 'whole city ranked' AS problem
FROM {{ ref('app_opportunity_score') }}
WHERE code_commune IN ('75056', '13055', '69123') AND is_ranked

UNION ALL

SELECT code_commune, 'ranked without published prices'
FROM {{ ref('app_opportunity_score') }}
WHERE code_departement IN ('57', '67', '68', '976') AND is_ranked

UNION ALL

SELECT code_commune, 'not ranked although the four criteria are known'
FROM {{ ref('app_opportunity_score') }}
WHERE NOT is_ranked
  AND code_commune NOT IN ('75056', '13055', '69123')
  AND sale_count >= {{ var('min_sales_for_ranking', 5) }}
  AND csp_diversity_index IS NOT NULL
  AND equipment_per_1000 IS NOT NULL
  AND crime_rate_per_1000 IS NOT NULL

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
