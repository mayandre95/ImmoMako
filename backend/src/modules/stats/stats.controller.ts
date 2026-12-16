import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseQuery } from '../../lib/http';
import {
  DEFAULT_WEIGHTS,
  DENSITY_TYPES,
  RANKING_METRICS,
  StatsService,
  type BudgetFilter,
  type ScoreWeights,
} from './stats.service';

const weight = z.coerce.number().min(0).max(1).optional();
const weightFields = { w_price: weight, w_social: weight, w_equipment: weight, w_safety: weight };

/** No weight, or all at zero, means no preference: use the defaults. */
function toWeights(q: {
  w_price?: number;
  w_social?: number;
  w_equipment?: number;
  w_safety?: number;
}): ScoreWeights {
  const weights = {
    price: q.w_price ?? 0,
    social: q.w_social ?? 0,
    equipment: q.w_equipment ?? 0,
    safety: q.w_safety ?? 0,
  };
  return Object.values(weights).some((w) => w > 0) ? weights : DEFAULT_WEIGHTS;
}

const density = z.enum(DENSITY_TYPES).optional();

const budgetFields = {
  max_price: z.coerce.number().positive().optional(),
  surface: z.coerce.number().min(9).max(1000).optional(),
};

function toBudget(q: { max_price?: number; surface?: number }): BudgetFilter | undefined {
  return q.max_price !== undefined && q.surface !== undefined
    ? { maxPrice: q.max_price, surface: q.surface }
    : undefined;
}

const bothOrNeither = (q: { max_price?: number; surface?: number }) =>
  (q.max_price === undefined) === (q.surface === undefined);
const BUDGET_MESSAGE = { message: 'max_price and surface must be given together' };

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('transaction-summary')
  @ApiOperation({ summary: 'Number of sales and median prices over a period' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'code_departement', required: false })
  @ApiQuery({ name: 'nature_mutation', required: false })
  @ApiQuery({ name: 'type_local', required: false })
  @ApiQuery({ name: 'from', required: false, description: 'YYYY-MM-DD (inclusive)' })
  @ApiQuery({ name: 'to', required: false, description: 'YYYY-MM-DD (inclusive)' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        transaction_count: { type: 'string' },
        min_date_mutation: { type: 'string', nullable: true, format: 'date-time' },
        max_date_mutation: { type: 'string', nullable: true, format: 'date-time' },
        median_valeur_fonciere: { nullable: true },
        median_price_per_sqm_built: { nullable: true },
      },
      required: ['transaction_count'],
    },
  })
  async transactionSummary(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        code_departement: z.string().trim().min(1).optional(),
        nature_mutation: z.string().trim().min(1).optional(),
        type_local: z.string().trim().min(1).optional(),
        from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }),
      query,
    );

    return this.stats.transactionSummary({
      codeCommune: q.code_commune,
      codeDepartement: q.code_departement,
      natureMutation: q.nature_mutation,
      typeLocal: q.type_local,
      from: q.from,
      to: q.to,
    });
  }

  @Get('city-housing-summary')
  @ApiOperation({ summary: 'Monthly prices by commune' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'from', required: false, description: 'YYYY-MM-DD (inclusive)' })
  @ApiQuery({ name: 'to', required: false, description: 'YYYY-MM-DD (inclusive)' })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 500 } })
  @ApiQuery({ name: 'offset', required: false, schema: { type: 'integer', default: 0 } })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code_commune: { type: 'string' },
          nom_commune: { type: 'string', nullable: true },
          period_month: { type: 'string', format: 'date-time' },
          sale_line_count: { type: 'string' },
          median_valeur_fonciere: { nullable: true },
          median_price_per_sqm_built: { nullable: true },
        },
        required: ['code_commune', 'period_month', 'sale_line_count'],
      },
    },
  })
  async cityHousingSummary(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        limit: z.coerce.number().int().min(1).max(2000).default(500),
        offset: z.coerce.number().int().min(0).default(0),
      }),
      query,
    );

    return this.stats.cityHousingSummary({
      codeCommune: q.code_commune,
      from: q.from,
      to: q.to,
      limit: q.limit,
      offset: q.offset,
    });
  }

  @Get('city-equipment-summary')
  @ApiOperation({ summary: 'Everyday services by commune' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 500 } })
  @ApiQuery({ name: 'offset', required: false, schema: { type: 'integer', default: 0 } })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code_commune: { type: 'string' },
          nom_commune: { type: 'string', nullable: true },
          bpe_millesime: { type: 'integer', nullable: true },
          equipment_total_count: { type: 'string' },
          education_count: { type: 'string' },
          health_count: { type: 'string' },
          commerce_count: { type: 'string' },
          sport_culture_count: { type: 'string' },
          restaurant_count: { type: 'string', description: 'Not part of the total nor of the score' },
        },
        required: ['code_commune', 'equipment_total_count'],
      },
    },
  })
  async cityEquipmentSummary(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(2000).default(500),
        offset: z.coerce.number().int().min(0).default(0),
      }),
      query,
    );

    return this.stats.cityEquipmentSummary({
      codeCommune: q.code_commune,
      limit: q.limit,
      offset: q.offset,
    });
  }

  @Get('city-social-summary')
  @ApiOperation({ summary: 'Income and poverty by commune' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'sort_by', required: false, enum: ['median_income_eur'] })
  @ApiQuery({ name: 'order', required: false, enum: ['asc', 'desc'] })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 500 } })
  @ApiQuery({ name: 'offset', required: false, schema: { type: 'integer', default: 0 } })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code_commune: { type: 'string' },
          nom_commune: { type: 'string', nullable: true },
          filosofi_millesime: { type: 'integer', nullable: true },
          median_income_eur: { nullable: true },
          poverty_rate: { nullable: true },
          inequality_ratio: { nullable: true },
          caf_beneficiary_share: { nullable: true },
          housing_aid_share: { nullable: true },
          income_d1_eur: { nullable: true },
          income_d9_eur: { nullable: true },
        },
        required: ['code_commune'],
      },
    },
  })
  async citySocialSummary(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        sort_by: z.enum(['median_income_eur']).optional(),
        order: z.enum(['asc', 'desc']).optional(),
        limit: z.coerce.number().int().min(1).max(2000).default(500),
        offset: z.coerce.number().int().min(0).default(0),
      }),
      query,
    );

    return this.stats.citySocialSummary({
      codeCommune: q.code_commune,
      sortBy: q.sort_by,
      order: q.order,
      limit: q.limit,
      offset: q.offset,
    });
  }

  @Get('city-social-summary/count')
  @ApiOperation({ summary: 'Number of communes with income data' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'sort_by', required: false, enum: ['median_income_eur'] })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { count: { type: 'integer' } },
      required: ['count'],
    },
  })
  async citySocialSummaryCount(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        sort_by: z.enum(['median_income_eur']).optional(),
      }),
      query,
    );

    const count = await this.stats.citySocialSummaryCount({
      codeCommune: q.code_commune,
      sortBy: q.sort_by,
    });

    return { count };
  }

  @Get('iris-social-summary')
  @ApiOperation({ summary: 'Income and poverty by district (IRIS)' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'code_iris', required: false })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 500 } })
  @ApiQuery({ name: 'offset', required: false, schema: { type: 'integer', default: 0 } })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code_iris: { type: 'string' },
          code_commune: { type: 'string' },
          nom_commune: { type: 'string', nullable: true },
          nom_iris: { type: 'string', nullable: true },
          filosofi_millesime: { type: 'integer', nullable: true },
          median_income_eur: { nullable: true },
          poverty_rate: { nullable: true },
          inequality_ratio: { nullable: true },
          caf_beneficiary_share: { nullable: true },
        },
        required: ['code_iris', 'code_commune'],
      },
    },
  })
  async irisSocialSummary(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        code_iris: z.string().trim().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(2000).default(500),
        offset: z.coerce.number().int().min(0).default(0),
      }),
      query,
    );

    return this.stats.irisSocialSummary({
      codeCommune: q.code_commune,
      codeIris: q.code_iris,
      limit: q.limit,
      offset: q.offset,
    });
  }

  @Get('opportunity-score')
  @ApiOperation({ summary: 'Scores and indicators by commune, with default weights' })
  @ApiQuery({ name: 'code_commune', required: false })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 500 } })
  @ApiQuery({ name: 'offset', required: false, schema: { type: 'integer', default: 0 } })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code_commune: { type: 'string' },
          nom_commune: { type: 'string', nullable: true },
          period_start: { type: 'string', nullable: true, format: 'date' },
          period_end: { type: 'string', nullable: true, format: 'date' },
          sale_count: { type: 'string' },
          median_valeur_fonciere: { nullable: true },
          price_median_per_sqm: { nullable: true },
          median_income_eur: { nullable: true },
          poverty_rate: { nullable: true },
          csp_diversity_index: { nullable: true },
          qpv_count: { nullable: true },
          population: { nullable: true },
          density_type: { type: 'string', nullable: true, enum: [...DENSITY_TYPES] },
          gp_visits_per_inhabitant: { nullable: true },
          equipment_count: { nullable: true },
          equipment_per_1000: { nullable: true },
          crime_rate_per_1000: { nullable: true },
          property_tax_rate_pct: { nullable: true },
          assumed_interest_rate: { nullable: true },
          assumed_term_months: { type: 'integer', nullable: true },
          assumed_max_dti: { nullable: true },
          borrowing_capacity_eur: { nullable: true },
          price_to_capacity_ratio: { nullable: true },
          is_ranked: { type: 'boolean' },
          missing_data: {
            type: 'array',
            items: { type: 'string' },
            description: 'Why the commune is not ranked. Empty when it is.',
          },
          price_score: { nullable: true },
          social_mix_score: { nullable: true },
          equipment_score: { nullable: true },
          safety_score: { nullable: true },
          composite_score: { nullable: true },
        },
        required: ['code_commune', 'sale_count', 'is_ranked', 'missing_data'],
      },
    },
  })
  async opportunityScore(@Query() query: unknown) {
    const q = parseQuery(
      z.object({
        code_commune: z.string().trim().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(2000).default(500),
        offset: z.coerce.number().int().min(0).default(0),
      }),
      query,
    );

    return this.stats.opportunityScore({
      codeCommune: q.code_commune,
      limit: q.limit,
      offset: q.offset,
    });
  }

  @Get('commune-ranking/count')
  @ApiOperation({ summary: 'Number of communes in a ranking' })
  @ApiQuery({ name: 'metric', required: true, enum: RANKING_METRICS })
  @ApiQuery({ name: 'density', required: false, enum: DENSITY_TYPES, description: 'Type of commune' })
  @ApiQuery({ name: 'max_price', required: false, description: 'Budget in euros, with surface' })
  @ApiQuery({ name: 'surface', required: false, description: 'Wanted surface in m², with max_price' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { count: { type: 'integer' } },
      required: ['count'],
    },
  })
  async communeRankingCount(@Query() query: unknown) {
    const q = parseQuery(
      z
        .object({ metric: z.enum(RANKING_METRICS), density, ...budgetFields })
        .refine(bothOrNeither, BUDGET_MESSAGE),
      query,
    );

    const count = await this.stats.communeRankingCount({
      metric: q.metric,
      budget: toBudget(q),
      density: q.density,
    });
    return { count };
  }

  @Get('commune-ranking')
  @ApiOperation({ summary: 'Rank communes by metric, budget and own weights' })
  @ApiQuery({ name: 'metric', required: true, enum: RANKING_METRICS })
  @ApiQuery({ name: 'order', required: false, enum: ['asc', 'desc'] })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 500 } })
  @ApiQuery({ name: 'offset', required: false, schema: { type: 'integer', default: 0 } })
  @ApiQuery({ name: 'w_price', required: false, description: 'Weight 0-1, metric=personalized only' })
  @ApiQuery({ name: 'w_social', required: false, description: 'Weight 0-1, metric=personalized only' })
  @ApiQuery({ name: 'w_equipment', required: false, description: 'Weight 0-1, metric=personalized only' })
  @ApiQuery({ name: 'w_safety', required: false, description: 'Weight 0-1, metric=personalized only' })
  @ApiQuery({ name: 'density', required: false, enum: DENSITY_TYPES, description: 'Type of commune' })
  @ApiQuery({ name: 'max_price', required: false, description: 'Budget in euros, with surface' })
  @ApiQuery({ name: 'surface', required: false, description: 'Wanted surface in m², with max_price' })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code_commune: { type: 'string' },
          nom_commune: { type: 'string', nullable: true },
          value: { nullable: true },
        },
        required: ['code_commune'],
      },
    },
  })
  async communeRanking(@Query() query: unknown) {
    const q = parseQuery(
      z
        .object({
          metric: z.enum(RANKING_METRICS),
          order: z.enum(['asc', 'desc']).default('desc'),
          limit: z.coerce.number().int().min(1).max(2000).default(500),
          offset: z.coerce.number().int().min(0).default(0),
          density,
          ...weightFields,
          ...budgetFields,
        })
        .refine(bothOrNeither, BUDGET_MESSAGE),
      query,
    );

    return this.stats.communeRanking({
      metric: q.metric,
      order: q.order,
      limit: q.limit,
      offset: q.offset,
      weights: toWeights(q),
      budget: toBudget(q),
      density: q.density,
    });
  }

  @Get('commune-position')
  @ApiOperation({ summary: 'Compare a commune with France and with similar communes' })
  @ApiQuery({ name: 'code_commune', required: true })
  @ApiQuery({ name: 'w_price', required: false, description: 'Weight 0-1' })
  @ApiQuery({ name: 'w_social', required: false, description: 'Weight 0-1' })
  @ApiQuery({ name: 'w_equipment', required: false, description: 'Weight 0-1' })
  @ApiQuery({ name: 'w_safety', required: false, description: 'Weight 0-1' })
  @ApiOkResponse({
    description: 'Share of other ranked communes with a lower score. Empty list when not ranked.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          density_type: { type: 'string', nullable: true, enum: [...DENSITY_TYPES] },
          national_count: { type: 'integer' },
          national_better_than_pct: { type: 'number', nullable: true },
          peer_count: { type: 'integer' },
          peer_better_than_pct: { type: 'number', nullable: true },
        },
        required: ['national_count', 'peer_count'],
      },
    },
  })
  async communePosition(@Query() query: unknown) {
    const q = parseQuery(
      z.object({ code_commune: z.string().trim().min(1), ...weightFields }),
      query,
    );
    const position = await this.stats.communePosition({
      codeCommune: q.code_commune,
      weights: toWeights(q),
    });
    return position ? [position] : [];
  }

  @Get('sales-period')
  @ApiOperation({ summary: 'First and last sale dates' })
  @ApiOkResponse({
    description: 'First and last day with a usable sale price.',
    schema: {
      type: 'object',
      properties: {
        min_date: { type: 'string', nullable: true, format: 'date' },
        max_date: { type: 'string', nullable: true, format: 'date' },
      },
    },
  })
  salesPeriod() {
    return this.stats.salesPeriod();
  }
}
