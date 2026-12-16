import { DEFAULT_WEIGHTS, StatsService } from './stats.service';

function mockDb(rows: any[] = []) {
  return {
    query: jest.fn(async () => ({ rows })),
  };
}

describe('StatsService', () => {
  it('builds transaction summary query', async () => {
    const db = mockDb([
      {
        transaction_count: '3',
        min_date_mutation: '2020-01-01',
        max_date_mutation: '2020-12-31',
        median_valeur_fonciere: '100000',
        median_price_per_sqm_built: '5000',
      },
    ]);
    const svc = new StatsService(db as any);

    const out = await svc.transactionSummary({
      codeCommune: '75056',
      codeDepartement: '75',
      natureMutation: 'Vente',
      typeLocal: 'Appartement',
      from: '2020-01-01',
      to: '2020-12-31',
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('FROM dvf_mutation_price');
    expect(sql).toContain('JOIN dim_location');
    expect(sql).toContain('m.has_apartment');
    expect(params).toEqual(['75056', '75', '2020-01-01', '2020-12-31']);
    expect(out.transaction_count).toBe('3');
  });

  it('returns zeroed transaction summary for non-Vente nature', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    const out = await svc.transactionSummary({ natureMutation: 'Echange' });

    expect(db.query).not.toHaveBeenCalled();
    expect(out.transaction_count).toBe('0');
  });

  it('returns zeroed transaction summary when no rows', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    const out = await svc.transactionSummary({});

    expect(out).toEqual({
      transaction_count: '0',
      min_date_mutation: null,
      max_date_mutation: null,
      median_valeur_fonciere: null,
      median_price_per_sqm_built: null,
    });
  });

  it('builds filtered city housing summary query', async () => {
    const db = mockDb([{ code_commune: '75056' }]);
    const svc = new StatsService(db as any);

    const out = await svc.cityHousingSummary({
      codeCommune: '75056',
      from: '2020-01-01',
      to: '2020-12-31',
      limit: 10,
      offset: 0,
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('FROM app_city_housing_summary');
    expect(sql).toContain('WHERE');
    expect(params).toEqual(['75056', '2020-01-01', '2020-12-31', 10, 0]);
    expect(out[0].code_commune).toBe('75056');
  });

  it('builds unfiltered city housing summary query', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.cityHousingSummary({ limit: 5, offset: 0 });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('FROM app_city_housing_summary');
    expect(sql).not.toContain('WHERE');
    expect(params).toEqual([5, 0]);
  });

  it('builds filtered city equipment summary query', async () => {
    const db = mockDb([{ code_commune: '75056', equipment_total_count: '10' }]);
    const svc = new StatsService(db as any);

    const out = await svc.cityEquipmentSummary({
      codeCommune: '75056',
      limit: 10,
      offset: 0,
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('FROM app_city_equipment_summary');
    expect(sql).toContain('equipment_total_count::text');
    expect(params).toEqual(['75056', 10, 0]);
    expect(out[0].equipment_total_count).toBe('10');
  });

  it('builds unfiltered city equipment summary query', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.cityEquipmentSummary({ limit: 20, offset: 5 });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).not.toContain('WHERE');
    expect(params).toEqual([20, 5]);
  });

  it('builds filtered city social summary query', async () => {
    const db = mockDb([{ code_commune: '75056', median_income_eur: '30000' }]);
    const svc = new StatsService(db as any);

    const out = await svc.citySocialSummary({ codeCommune: '75056', limit: 5, offset: 0 });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('FROM app_city_social_summary');
    expect(sql).toContain('housing_aid_share');
    expect(params).toEqual(['75056', 5, 0]);
    expect(out[0].median_income_eur).toBe('30000');
  });

  it('builds unfiltered city social summary query', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.citySocialSummary({ limit: 5, offset: 0 });

    const [sql] = (db.query as any).mock.calls[0];
    expect(sql).not.toContain('WHERE');
  });

  it('sorts city social summary by median income descending', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.citySocialSummary({
      sortBy: 'median_income_eur',
      order: 'desc',
      limit: 100,
      offset: 0,
    });

    const [sql] = (db.query as any).mock.calls[0];
    expect(sql).toContain('median_income_eur IS NOT NULL');
    expect(sql).toContain('ORDER BY median_income_eur DESC NULLS LAST, code_commune');
  });

  it('counts city social summary rows with income filter', async () => {
    const db = mockDb([{ count: 34875 }]);
    const svc = new StatsService(db as any);
    const count = await svc.citySocialSummaryCount({
      sortBy: 'median_income_eur',
    });

    const [sql] = (db.query as any).mock.calls[0];
    expect(sql).toContain('SELECT COUNT(*)::int AS count');
    expect(sql).toContain('median_income_eur IS NOT NULL');
    expect(count).toBe(34875);
  });

  it('ranks communes by default score among ranked communes only', async () => {
    const db = mockDb([{ code_commune: '75101', nom_commune: 'Paris', value: '72' }]);
    const svc = new StatsService(db as any);
    const rows = await svc.communeRanking({
      metric: 'composite_score',
      order: 'desc',
      limit: 50,
      offset: 100,
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('composite_score::text AS value');
    expect(sql).toContain('WHERE is_ranked');
    expect(sql).toContain('ORDER BY composite_score DESC, code_commune');
    expect(params).toEqual([50, 100]);
    expect(rows[0].value).toBe('72');
  });

  it('normalises personal weights so that they sum to 1', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.communeRanking({
      metric: 'personalized',
      order: 'desc',
      limit: 10,
      offset: 0,
      weights: { price: 1, social: 0, equipment: 1, safety: 0 },
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('safety_score * $4');
    expect(params).toEqual([0.5, 0, 0.5, 0, 10, 0]);
  });

  it('uses the default weights when none are given', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.communeRanking({ metric: 'personalized', order: 'desc', limit: 10, offset: 0 });

    const [, params] = (db.query as any).mock.calls[0];
    expect(params.slice(0, 4)).toEqual(Object.values(DEFAULT_WEIGHTS));
  });

  it('keeps only communes within budget, in the list and in the count', async () => {
    const db = mockDb([{ count: 12 }]);
    const svc = new StatsService(db as any);
    const budget = { maxPrice: 150000, surface: 50 };
    await svc.communeRanking({
      metric: 'social_mix_score',
      order: 'asc',
      limit: 10,
      offset: 0,
      budget,
    });
    const count = await svc.communeRankingCount({ metric: 'social_mix_score', budget });

    const [[listSql, listParams], [countSql, countParams]] = (db.query as any).mock.calls;
    for (const sql of [listSql, countSql]) {
      expect(sql).toContain('price_median_per_sqm * $1::numeric <= $2::numeric');
    }
    expect(listParams).toEqual([50, 150000, 10, 0]);
    expect(countParams).toEqual([50, 150000]);
    expect(count).toBe(12);
  });

  it('filters by type of commune, in the list and in the count', async () => {
    const db = mockDb([{ count: 741 }]);
    const svc = new StatsService(db as any);
    await svc.communeRanking({
      metric: 'composite_score',
      order: 'desc',
      limit: 10,
      offset: 0,
      density: 'dense',
    });
    await svc.communeRankingCount({ metric: 'composite_score', density: 'dense' });

    const [[listSql, listParams], [countSql, countParams]] = (db.query as any).mock.calls;
    expect(listSql).toContain('density_type = $1');
    expect(countSql).toContain('density_type = $1');
    expect(listParams).toEqual(['dense', 10, 0]);
    expect(countParams).toEqual(['dense']);
  });

  it('compares a commune with France and with its peers, using personal weights', async () => {
    const db = mockDb([{ density_type: 'dense', peer_count: 741, peer_better_than_pct: 63 }]);
    const svc = new StatsService(db as any);
    const out = await svc.communePosition({
      codeCommune: '31555',
      weights: { price: 1, social: 1, equipment: 0, safety: 0 },
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('WHERE is_ranked');
    expect(params).toEqual([0.5, 0.5, 0, 0, '31555']);
    expect(out?.peer_better_than_pct).toBe(63);
  });

  it('gives no position to a commune that is not ranked', async () => {
    const svc = new StatsService(mockDb([]) as any);
    expect(await svc.communePosition({ codeCommune: '75056' })).toBeNull();
  });

  it('gives the period covered by sales', async () => {
    const period = { min_date: '2021-01-01', max_date: '2025-12-31' };
    expect(await new StatsService(mockDb([period]) as any).salesPeriod()).toEqual(period);
    expect(await new StatsService(mockDb([]) as any).salesPeriod()).toEqual({
      min_date: null,
      max_date: null,
    });
  });

  it('lists income and prices even for communes that are not ranked', async () => {
    const db = mockDb([{ count: 1 }]);
    const svc = new StatsService(db as any);
    await svc.communeRankingCount({ metric: 'median_income_eur' });
    await svc.communeRankingCount({ metric: 'price_median_per_sqm' });

    const [[incomeSql], [priceSql]] = (db.query as any).mock.calls;
    expect(incomeSql).toContain('median_income_eur IS NOT NULL');
    expect(priceSql).toContain('sale_count >= 5');
    expect(incomeSql + priceSql).not.toContain('is_ranked');
  });

  it('builds iris social summary query with both filters', async () => {
    const db = mockDb([{ code_iris: '751010101' }]);
    const svc = new StatsService(db as any);

    await svc.irisSocialSummary({
      codeCommune: '75056',
      codeIris: '751010101',
      limit: 5,
      offset: 0,
    });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('FROM app_iris_social_summary');
    expect(params).toEqual(['75056', '751010101', 5, 0]);
  });

  it('builds iris social summary query with commune filter only', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.irisSocialSummary({ codeCommune: '75056', limit: 5, offset: 0 });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(params).toEqual(['75056', 5, 0]);
    expect(sql).not.toContain('code_iris = $2');
  });

  it('builds the opportunity score query of one commune', async () => {
    const db = mockDb([{ code_commune: '75101', missing_data: [] }]);
    const svc = new StatsService(db as any);
    const out = await svc.opportunityScore({ codeCommune: '75101', limit: 1, offset: 0 });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).toContain('missing_data');
    expect(params).toEqual(['75101', 1, 0]);
    expect(out[0].missing_data).toEqual([]);
  });

  it('builds unfiltered opportunity score query', async () => {
    const db = mockDb([]);
    const svc = new StatsService(db as any);
    await svc.opportunityScore({ limit: 10, offset: 0 });

    const [sql, params] = (db.query as any).mock.calls[0];
    expect(sql).not.toContain('WHERE');
    expect(params).toEqual([10, 0]);
  });
});
