import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { buildMutationPriceWhere } from '../../lib/dvf-filters';

export type CityHousingSummaryRow = {
  code_commune: string;
  nom_commune: string | null;
  period_month: string; // date serialized by pg
  sale_line_count: string; // bigint-like from pg aggregates
  median_valeur_fonciere: string | null;
  median_price_per_sqm_built: string | null;
};

export type CityEquipmentSummaryRow = {
  code_commune: string;
  nom_commune: string | null;
  bpe_millesime: number | null;
  equipment_total_count: string;
  education_count: string;
  health_count: string;
  commerce_count: string;
  sport_culture_count: string;
  /** Not part of equipment_total_count nor of the score. */
  restaurant_count: string;
};

function buildCitySocialSummaryWhere(
  params: { codeCommune?: string; sortBy?: 'median_income_eur' },
  add: (val: unknown) => string,
): string[] {
  const where: string[] = [];
  if (params.codeCommune) where.push(`code_commune = ${add(params.codeCommune)}`);
  if (params.sortBy === 'median_income_eur') {
    where.push('median_income_eur IS NOT NULL');
  }
  return where;
}

export type ScoreWeights = { price: number; social: number; equipment: number; safety: number };

/** Same defaults as the dbt model app_opportunity_score. */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  price: 0.5,
  social: 0.25,
  equipment: 0.15,
  safety: 0.1,
};

/** Only communes where a home of `surface` m² costs at most `maxPrice`. */
export type BudgetFilter = { maxPrice: number; surface: number };

/** Each ranking metric and the rows it applies to. These strings go into SQL: never user input. */
const RANKING_SQL = {
  personalized: { value: '', where: 'is_ranked' },
  composite_score: { value: 'composite_score', where: 'is_ranked' },
  social_mix_score: { value: 'social_mix_score', where: 'is_ranked' },
  equipment_score: { value: 'equipment_score', where: 'is_ranked' },
  safety_score: { value: 'safety_score', where: 'is_ranked' },
  median_income_eur: { value: 'median_income_eur', where: 'median_income_eur IS NOT NULL' },
  // 5 sales: same threshold as min_sales_for_ranking in dbt.
  price_median_per_sqm: {
    value: 'price_median_per_sqm',
    where: 'price_median_per_sqm IS NOT NULL AND sale_count >= 5',
  },
} as const;

export type RankingMetric = keyof typeof RANKING_SQL;
export const RANKING_METRICS = Object.keys(RANKING_SQL) as [RankingMetric, ...RankingMetric[]];

/** INSEE density grid. Used to compare similar communes: the score itself is national. */
export const DENSITY_TYPES = ['dense', 'intermediate', 'rural'] as const;
export type DensityType = (typeof DENSITY_TYPES)[number];

/** Share of other communes with a lower score, in France and among communes of the same type. */
export type CommunePositionRow = {
  density_type: DensityType | null;
  national_count: number;
  national_better_than_pct: number | null;
  peer_count: number;
  peer_better_than_pct: number | null;
};

export type CommuneRankingRow = {
  code_commune: string;
  nom_commune: string | null;
  value: string | null;
};

/** SQL of the score with the given weights, scaled so that they sum to 1. */
function personalScoreSql(w: ScoreWeights, add: (val: unknown) => string): string {
  const total = w.price + w.social + w.equipment + w.safety;
  return `(
          price_score * ${add(w.price / total)}::numeric
        + social_mix_score * ${add(w.social / total)}::numeric
        + equipment_score * ${add(w.equipment / total)}::numeric
        + safety_score * ${add(w.safety / total)}::numeric
      )`;
}

function rankingWhere(
  metric: RankingMetric,
  { budget, density }: { budget?: BudgetFilter; density?: DensityType },
  add: (val: unknown) => string,
): string {
  const where: string[] = [RANKING_SQL[metric].where];
  if (density) where.push(`density_type = ${add(density)}`);
  if (budget) {
    where.push(
      `price_median_per_sqm * ${add(budget.surface)}::numeric <= ${add(budget.maxPrice)}::numeric`,
    );
  }
  return where.join(' AND ');
}

export type CitySocialSummaryRow = {
  code_commune: string;
  nom_commune: string | null;
  filosofi_millesime: number | null;
  median_income_eur: string | null;
  poverty_rate: string | null;
  inequality_ratio: string | null;
  caf_beneficiary_share: string | null;
  housing_aid_share: string | null;
  income_d1_eur: string | null;
  income_d9_eur: string | null;
};

export type IrisSocialSummaryRow = {
  code_iris: string;
  code_commune: string;
  nom_commune: string | null;
  nom_iris: string | null;
  filosofi_millesime: number | null;
  median_income_eur: string | null;
  poverty_rate: string | null;
  inequality_ratio: string | null;
  caf_beneficiary_share: string | null;
};

export type OpportunityScoreRow = {
  code_commune: string;
  nom_commune: string | null;
  period_start: string | null;
  period_end: string | null;
  sale_count: string;
  median_valeur_fonciere: string | null;
  price_median_per_sqm: string | null;
  median_income_eur: string | null;
  poverty_rate: string | null;
  csp_diversity_index: string | null;
  qpv_count: string | null;
  population: string | null;
  density_type: DensityType | null;
  gp_visits_per_inhabitant: string | null;
  equipment_count: string | null;
  equipment_per_1000: string | null;
  crime_rate_per_1000: string | null;
  property_tax_rate_pct: string | null;
  assumed_interest_rate: string | null;
  assumed_term_months: number | null;
  assumed_max_dti: string | null;
  borrowing_capacity_eur: string | null;
  price_to_capacity_ratio: string | null;
  is_ranked: boolean;
  missing_data: string[];
  price_score: string | null;
  social_mix_score: string | null;
  equipment_score: string | null;
  safety_score: string | null;
  composite_score: string | null;
};

@Injectable()
export class StatsService {
  constructor(private readonly db: DbService) {}

  async transactionSummary(params: {
    codeCommune?: string;
    codeDepartement?: string;
    natureMutation?: string;
    typeLocal?: string;
    from?: string;
    to?: string;
  }): Promise<{
    transaction_count: string;
    min_date_mutation: string | null;
    max_date_mutation: string | null;
    median_valeur_fonciere: string | null;
    median_price_per_sqm_built: string | null;
  }> {
    if (params.natureMutation && params.natureMutation !== 'Vente') {
      return {
        transaction_count: '0',
        min_date_mutation: null,
        max_date_mutation: null,
        median_valeur_fonciere: null,
        median_price_per_sqm_built: null,
      };
    }

    const where: string[] = [];
    const values: any[] = [];
    const add = (val: any) => {
      values.push(val);
      return `$${values.length}`;
    };

    where.push(...buildMutationPriceWhere('m', params, add));

    const res = await this.db.query<{
      transaction_count: string;
      min_date_mutation: string | null;
      max_date_mutation: string | null;
      median_valeur_fonciere: string | null;
      median_price_per_sqm_built: string | null;
    }>(
      `
      SELECT
        COUNT(*)::text AS transaction_count,
        MIN(m.date_mutation)::timestamptz AS min_date_mutation,
        MAX(m.date_mutation)::timestamptz AS max_date_mutation,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY m.valeur_fonciere)
          FILTER (WHERE m.valeur_fonciere IS NOT NULL) AS median_valeur_fonciere,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY m.price_per_sqm_built)
          FILTER (WHERE m.price_per_sqm_built IS NOT NULL) AS median_price_per_sqm_built
      FROM dvf_mutation_price m
      JOIN dim_location d ON d.code_commune = m.code_commune
      WHERE ${where.join(' AND ')}
      `,
      values,
    );

    return (
      res.rows[0] ?? {
        transaction_count: '0',
        min_date_mutation: null,
        max_date_mutation: null,
        median_valeur_fonciere: null,
        median_price_per_sqm_built: null,
      }
    );
  }

  async cityHousingSummary(params: {
    codeCommune?: string;
    from?: string;
    to?: string;
    limit: number;
    offset: number;
  }): Promise<CityHousingSummaryRow[]> {
    const { codeCommune, from, to, limit, offset } = params;

    const where: string[] = [];
    const values: any[] = [];
    const add = (val: any) => {
      values.push(val);
      return `$${values.length}`;
    };

    if (codeCommune) where.push(`code_commune = ${add(codeCommune)}`);
    if (from) where.push(`period_month >= ${add(from)}::date`);
    if (to) where.push(`period_month <= ${add(to)}::date`);

    const res = await this.db.query<CityHousingSummaryRow>(
      `
      SELECT
        code_commune,
        nom_commune,
        period_month,
        sale_line_count,
        median_valeur_fonciere,
        median_price_per_sqm_built
      FROM app_city_housing_summary
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY period_month DESC, code_commune
      LIMIT ${add(limit)}
      OFFSET ${add(offset)}
      `,
      values,
    );
    return res.rows;
  }

  async cityEquipmentSummary(params: {
    codeCommune?: string;
    limit: number;
    offset: number;
  }): Promise<CityEquipmentSummaryRow[]> {
    const where: string[] = [];
    const values: any[] = [];
    const add = (val: any) => {
      values.push(val);
      return `$${values.length}`;
    };

    if (params.codeCommune) where.push(`code_commune = ${add(params.codeCommune)}`);

    const res = await this.db.query<CityEquipmentSummaryRow>(
      `
      SELECT
        code_commune,
        nom_commune,
        bpe_millesime,
        equipment_total_count::text,
        education_count::text,
        health_count::text,
        commerce_count::text,
        sport_culture_count::text,
        restaurant_count::text
      FROM app_city_equipment_summary
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY code_commune
      LIMIT ${add(params.limit)}
      OFFSET ${add(params.offset)}
      `,
      values,
    );
    return res.rows;
  }

  async citySocialSummary(params: {
    codeCommune?: string;
    sortBy?: 'median_income_eur';
    order?: 'asc' | 'desc';
    limit: number;
    offset: number;
  }): Promise<CitySocialSummaryRow[]> {
    const values: any[] = [];
    const add = (val: any) => {
      values.push(val);
      return `$${values.length}`;
    };

    const where = buildCitySocialSummaryWhere(params, add);

    const orderBy =
      params.sortBy === 'median_income_eur'
        ? `median_income_eur ${params.order === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, code_commune`
        : 'code_commune';

    const res = await this.db.query<CitySocialSummaryRow>(
      `
      SELECT
        code_commune,
        nom_commune,
        filosofi_millesime,
        median_income_eur,
        poverty_rate,
        inequality_ratio,
        caf_beneficiary_share,
        housing_aid_share,
        income_d1_eur,
        income_d9_eur
      FROM app_city_social_summary
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY ${orderBy}
      LIMIT ${add(params.limit)}
      OFFSET ${add(params.offset)}
      `,
      values,
    );
    return res.rows;
  }

  async citySocialSummaryCount(params: {
    codeCommune?: string;
    sortBy?: 'median_income_eur';
  }): Promise<number> {
    const values: any[] = [];
    const add = (val: any) => {
      values.push(val);
      return `$${values.length}`;
    };

    const where = buildCitySocialSummaryWhere(params, add);

    const res = await this.db.query<{ count: number }>(
      `
      SELECT COUNT(*)::int AS count
      FROM app_city_social_summary
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      `,
      values,
    );
    return res.rows[0]?.count ?? 0;
  }

  async irisSocialSummary(params: {
    codeCommune?: string;
    codeIris?: string;
    limit: number;
    offset: number;
  }): Promise<IrisSocialSummaryRow[]> {
    const where: string[] = [];
    const values: any[] = [];
    const add = (val: any) => {
      values.push(val);
      return `$${values.length}`;
    };

    if (params.codeCommune) where.push(`code_commune = ${add(params.codeCommune)}`);
    if (params.codeIris) where.push(`code_iris = ${add(params.codeIris)}`);

    const res = await this.db.query<IrisSocialSummaryRow>(
      `
      SELECT
        code_iris,
        code_commune,
        nom_commune,
        nom_iris,
        filosofi_millesime,
        median_income_eur,
        poverty_rate,
        inequality_ratio,
        caf_beneficiary_share
      FROM app_iris_social_summary
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY code_commune, code_iris
      LIMIT ${add(params.limit)}
      OFFSET ${add(params.offset)}
      `,
      values,
    );
    return res.rows;
  }

  async opportunityScore(params: {
    codeCommune?: string;
    limit: number;
    offset: number;
  }): Promise<OpportunityScoreRow[]> {
    const values: unknown[] = [];
    const add = (val: unknown) => `$${values.push(val)}`;
    const where = params.codeCommune ? `WHERE code_commune = ${add(params.codeCommune)}` : '';

    const res = await this.db.query<OpportunityScoreRow>(
      `
      SELECT
        code_commune,
        nom_commune,
        period_start::text,
        period_end::text,
        sale_count,
        median_valeur_fonciere,
        price_median_per_sqm,
        median_income_eur,
        poverty_rate,
        csp_diversity_index,
        qpv_count,
        population,
        density_type,
        gp_visits_per_inhabitant,
        equipment_count,
        equipment_per_1000,
        crime_rate_per_1000,
        property_tax_rate_pct,
        assumed_interest_rate,
        assumed_term_months,
        assumed_max_dti,
        borrowing_capacity_eur,
        price_to_capacity_ratio,
        is_ranked,
        missing_data,
        price_score,
        social_mix_score,
        equipment_score,
        safety_score,
        composite_score
      FROM app_opportunity_score
      ${where}
      ORDER BY composite_score DESC NULLS LAST, code_commune
      LIMIT ${add(params.limit)}
      OFFSET ${add(params.offset)}
      `,
      values,
    );
    return res.rows;
  }

  async communeRanking(params: {
    metric: RankingMetric;
    order: 'asc' | 'desc';
    limit: number;
    offset: number;
    weights?: ScoreWeights;
    budget?: BudgetFilter;
    density?: DensityType;
  }): Promise<CommuneRankingRow[]> {
    const values: unknown[] = [];
    const add = (val: unknown) => `$${values.push(val)}`;

    let value: string = RANKING_SQL[params.metric].value;
    if (params.metric === 'personalized') {
      value = personalScoreSql(params.weights ?? DEFAULT_WEIGHTS, add);
    }

    const res = await this.db.query<CommuneRankingRow>(
      `
      SELECT code_commune, nom_commune, ${value}::text AS value
      FROM app_opportunity_score
      WHERE ${rankingWhere(params.metric, params, add)}
      ORDER BY ${value} ${params.order === 'asc' ? 'ASC' : 'DESC'}, code_commune
      LIMIT ${add(params.limit)}
      OFFSET ${add(params.offset)}
      `,
      values,
    );
    return res.rows;
  }

  async communeRankingCount(params: {
    metric: RankingMetric;
    budget?: BudgetFilter;
    density?: DensityType;
  }): Promise<number> {
    const values: unknown[] = [];
    const add = (val: unknown) => `$${values.push(val)}`;
    const res = await this.db.query<{ count: number }>(
      `
      SELECT COUNT(*)::int AS count
      FROM app_opportunity_score
      WHERE ${rankingWhere(params.metric, params, add)}
      `,
      values,
    );
    return res.rows[0]?.count ?? 0;
  }

  /** Null when the commune is not ranked. */
  async communePosition(params: {
    codeCommune: string;
    weights?: ScoreWeights;
  }): Promise<CommunePositionRow | null> {
    const values: unknown[] = [];
    const add = (val: unknown) => `$${values.push(val)}`;
    const res = await this.db.query<CommunePositionRow>(
      `
      WITH scored AS (
        SELECT
          code_commune,
          density_type,
          ${personalScoreSql(params.weights ?? DEFAULT_WEIGHTS, add)} AS score
        FROM app_opportunity_score
        WHERE is_ranked
      ),
      target AS (
        SELECT * FROM scored WHERE code_commune = ${add(params.codeCommune)}
      )
      SELECT
        t.density_type,
        COUNT(*)::int AS national_count,
        100.0::float * COUNT(*) FILTER (WHERE s.score < t.score) / NULLIF(COUNT(*) - 1, 0)
          AS national_better_than_pct,
        COUNT(*) FILTER (WHERE s.density_type = t.density_type)::int AS peer_count,
        100.0::float * COUNT(*) FILTER (WHERE s.density_type = t.density_type AND s.score < t.score)
          / NULLIF(COUNT(*) FILTER (WHERE s.density_type = t.density_type) - 1, 0)
          AS peer_better_than_pct
      FROM target t
      CROSS JOIN scored s
      GROUP BY t.density_type
      `,
      values,
    );
    return res.rows[0] ?? null;
  }

  /** First and last day with a usable sale price. */
  async salesPeriod(): Promise<{ min_date: string | null; max_date: string | null }> {
    const res = await this.db.query<{ min_date: string | null; max_date: string | null }>(
      `
      SELECT MIN(date_mutation)::text AS min_date, MAX(date_mutation)::text AS max_date
      FROM dvf_mutation_price
      WHERE price_per_sqm_built IS NOT NULL
      `,
    );
    return res.rows[0] ?? { min_date: null, max_date: null };
  }
}
