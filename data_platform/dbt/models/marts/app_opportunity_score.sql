{{
  config(
    materialized='table',
    tags=['app', 'score'],
  )
}}

/*
  Mart "opportunity score" - one row per commune. Paris, Lyon and Marseille are ranked by
  arrondissement: the whole city is listed but never ranked.

  Four criteria, each a 0-100 percentile among ranked communes (higher = better):
    - price_score       median €/m² over the last 12 months of sales (DVF), cheaper = higher
    - social_mix_score  diversity of the 6 socio-professional categories (RP). Income, poverty
                        and priority districts are shown to users but never scored.
    - equipment_score   everyday services per 1,000 inhabitants (BPE)
    - safety_score      recorded-crime rate (SSMSI), lower rate = higher score

  A commune is ranked only when its four criteria are known: missing_data lists the reasons
  otherwise and its scores stay NULL. Income is not one of them, so overseas departments without
  published income are ranked too.

  density_type and gp_visits_per_inhabitant describe the commune and are never scored: users can
  compare communes of the same type, but the national score is the same for everyone. The API applies each user's own weights; composite_score uses the
  defaults below, which can be overridden:
    dbt run --vars '{w_price: 0.4, w_social: 0.3, w_equipment: 0.2, w_safety: 0.1}'
*/

{% set w_price = var('w_price', 0.50) %}
{% set w_social = var('w_social', 0.25) %}
{% set w_equipment = var('w_equipment', 0.15) %}
{% set w_safety = var('w_safety', 0.10) %}
{% set min_sales = var('min_sales_for_ranking', 5) %}

WITH communes AS (
    SELECT
        d.code_commune,
        d.nom_commune,
        d.code_departement,
        d.type_commune,
        d.code_commune_parent,
        EXISTS (
            SELECT 1
            FROM {{ ref('dim_location') }} a
            WHERE a.type_commune = 'ARM'
              AND a.code_commune_parent = d.code_commune
        ) AS has_arrondissements
    FROM {{ ref('dim_location') }} d
    WHERE d.type_commune IN ('COM', 'ARM')
),

sales_period AS (
    SELECT
        (date_trunc('month', MAX(date_mutation)) - INTERVAL '11 months')::date AS period_start,
        MAX(date_mutation)::date AS period_end
    FROM {{ ref('dvf_mutation_price') }}
    WHERE price_per_sqm_built IS NOT NULL
),

sales AS (
    SELECT
        m.code_commune,
        COUNT(*) AS sale_count,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY m.valeur_fonciere) AS median_valeur_fonciere,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY m.price_per_sqm_built) AS price_median_per_sqm
    FROM {{ ref('dvf_mutation_price') }} m
    JOIN sales_period p ON m.date_mutation >= p.period_start
    WHERE m.price_per_sqm_built IS NOT NULL
    GROUP BY m.code_commune
),

-- A buyer borrows at today's rate, whatever the date of past sales.
latest_rate AS (
    SELECT housing_loan_rate_pct / 100.0 AS rate
    FROM {{ ref('normalized_interest_rate_monthly') }}
    ORDER BY rate_month DESC
    LIMIT 1
),

loan AS (
    SELECT
        COALESCE((SELECT rate FROM latest_rate), {{ var('assumed_interest_rate', 0.035) }}) AS assumed_interest_rate,
        {{ var('assumed_term_months', 240) }}::int AS assumed_term_months,
        {{ var('assumed_max_dti', 0.35) }}::numeric AS assumed_max_dti
),

indicators AS (
    SELECT
        c.code_commune,
        c.nom_commune,
        c.code_departement,
        c.has_arrondissements,
        p.period_start,
        p.period_end,
        COALESCE(s.sale_count, 0) AS sale_count,
        s.median_valeur_fonciere,
        s.price_median_per_sqm,
        soc.median_income_eur,
        soc.poverty_rate,
        csp.csp_diversity_index,
        -- Priority districts are published for the whole city only: unknown, not zero.
        CASE WHEN c.type_commune = 'ARM' THEN NULL ELSE COALESCE(qpv.qpv_count, 0) END AS qpv_count,
        crime.population,
        density.density_type,
        apl.gp_visits_per_inhabitant,
        -- BPE is exhaustive, so no row means no facility. Whole cities are counted by arrondissement.
        CASE WHEN NOT c.has_arrondissements THEN COALESCE(eq.equipment_total_count, 0) END AS equipment_count,
        CASE
            WHEN NOT c.has_arrondissements
            THEN 1000.0 * COALESCE(eq.equipment_total_count, 0) / NULLIF(crime.population, 0)
        END AS equipment_per_1000,
        crime.total_crime_rate_per_1000 AS crime_rate_per_1000,
        -- The property tax rate is voted by the city and applies to its arrondissements.
        COALESCE(tax.taux_global_tfb_pct, city_tax.taux_global_tfb_pct) AS property_tax_rate_pct,
        l.assumed_interest_rate,
        l.assumed_term_months,
        l.assumed_max_dti,
        (soc.median_income_eur / 12.0) * l.assumed_max_dti
            * (1.0 - power(1.0 + l.assumed_interest_rate / 12.0, -l.assumed_term_months))
            / NULLIF(l.assumed_interest_rate / 12.0, 0) AS borrowing_capacity_eur
    FROM communes c
    CROSS JOIN sales_period p
    CROSS JOIN loan l
    LEFT JOIN sales s ON s.code_commune = c.code_commune
    LEFT JOIN {{ ref('app_city_social_summary') }} soc ON soc.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_rp_csp_commune') }} csp ON csp.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_qpv_commune') }} qpv ON qpv.code_commune = c.code_commune
    LEFT JOIN {{ ref('app_city_equipment_summary') }} eq ON eq.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_delinquance_commune') }} crime ON crime.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_commune_density') }} density ON density.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_apl_commune') }} apl ON apl.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_taxe_fonciere_commune') }} tax ON tax.code_commune = c.code_commune
    LEFT JOIN {{ ref('normalized_taxe_fonciere_commune') }} city_tax ON city_tax.code_commune = c.code_commune_parent
),

checked AS (
    SELECT
        i.*,
        CASE
            WHEN has_arrondissements THEN ARRAY['split_by_arrondissement']
            ELSE array_remove(ARRAY[
                CASE
                    WHEN sale_count >= {{ min_sales }} THEN NULL
                    -- Land registry areas (Alsace, Moselle) and Mayotte are not part of DVF.
                    WHEN sale_count = 0 AND code_departement IN ('57', '67', '68', '976') THEN 'price_not_published'
                    WHEN sale_count = 0 THEN 'no_sales'
                    ELSE 'too_few_sales'
                END,
                CASE WHEN csp_diversity_index IS NULL THEN 'social_mix' END,
                CASE WHEN equipment_per_1000 IS NULL THEN 'equipment' END,
                CASE WHEN crime_rate_per_1000 IS NULL THEN 'safety' END
            ], NULL)
        END AS missing_data
    FROM indicators i
),

scores AS (
    SELECT
        code_commune,
        100.0 * (1.0 - PERCENT_RANK() OVER (ORDER BY price_median_per_sqm)) AS price_score,
        100.0 * PERCENT_RANK() OVER (ORDER BY csp_diversity_index) AS social_mix_score,
        100.0 * PERCENT_RANK() OVER (ORDER BY equipment_per_1000) AS equipment_score,
        100.0 * (1.0 - PERCENT_RANK() OVER (ORDER BY crime_rate_per_1000)) AS safety_score
    FROM checked
    WHERE cardinality(missing_data) = 0
)

SELECT
    c.code_commune,
    c.nom_commune,
    c.code_departement,
    c.period_start,
    c.period_end,
    c.sale_count,
    c.median_valeur_fonciere,
    c.price_median_per_sqm,
    c.median_income_eur,
    c.poverty_rate,
    c.csp_diversity_index,
    c.qpv_count,
    c.population,
    c.density_type,
    c.gp_visits_per_inhabitant,
    c.equipment_count,
    c.equipment_per_1000,
    c.crime_rate_per_1000,
    c.property_tax_rate_pct,
    c.assumed_interest_rate,
    c.assumed_term_months,
    c.assumed_max_dti,
    c.borrowing_capacity_eur,
    c.median_valeur_fonciere / NULLIF(c.borrowing_capacity_eur, 0) AS price_to_capacity_ratio,
    cardinality(c.missing_data) = 0 AS is_ranked,
    c.missing_data,
    s.price_score,
    s.social_mix_score,
    s.equipment_score,
    s.safety_score,
    (
        s.price_score * {{ w_price }}
      + s.social_mix_score * {{ w_social }}
      + s.equipment_score * {{ w_equipment }}
      + s.safety_score * {{ w_safety }}
    ) / ({{ w_price }} + {{ w_social }} + {{ w_equipment }} + {{ w_safety }}) AS composite_score
FROM checked c
LEFT JOIN scores s ON s.code_commune = c.code_commune
