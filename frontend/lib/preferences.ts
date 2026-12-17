import type { OpportunityScoreRow, ScoreWeights, SearchPreferences } from "@/api-client";
import { parseNumeric } from "@/lib/format";

/** Same defaults as the API and the dbt model. */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  price: 0.5,
  social: 0.25,
  equipment: 0.15,
  safety: 0.1,
};

export const DEFAULT_PREFERENCES: SearchPreferences = {
  incomeMonthlyEur: null,
  downPaymentEur: null,
  maxDti: 0.35,
  termYears: 20,
  propertyType: "",
  surfaceM2: 50,
  weights: DEFAULT_WEIGHTS,
};

/**
 * Personal borrowing capacity = affordable loan principal + down payment.
 * Uses the annuity formula with a monthly rate; `annualRate` is a fraction
 * (e.g. 0.031). Returns null when the user's income is unknown.
 */
export function personalBorrowingCapacity(
  prefs: SearchPreferences,
  annualRate: number,
): number | null {
  if (prefs.incomeMonthlyEur == null || prefs.incomeMonthlyEur <= 0) return null;
  const payment = prefs.incomeMonthlyEur * prefs.maxDti;
  const n = prefs.termYears * 12;
  const r = annualRate / 12;
  const principal =
    r > 0 ? (payment * (1 - Math.pow(1 + r, -n))) / r : payment * n;
  return principal + (prefs.downPaymentEur ?? 0);
}

/** Scale weights so they sum to 1. All at zero means no preference: use the defaults. */
export function normaliseWeights(raw: ScoreWeights): ScoreWeights {
  const sum = raw.price + raw.social + raw.equipment + raw.safety;
  if (sum <= 0) return DEFAULT_WEIGHTS;
  return {
    price: raw.price / sum,
    social: raw.social / sum,
    equipment: raw.equipment / sum,
    safety: raw.safety / sum,
  };
}

/** 0-100 score of a commune with the given weights. Null when the commune is not ranked. */
export function weightedScore(
  row: OpportunityScoreRow | null,
  weights: ScoreWeights,
): number | null {
  if (!row?.is_ranked) return null;
  const w = normaliseWeights(weights);
  return (
    (parseNumeric(row.price_score) ?? 0) * w.price +
    (parseNumeric(row.social_mix_score) ?? 0) * w.social +
    (parseNumeric(row.equipment_score) ?? 0) * w.equipment +
    (parseNumeric(row.safety_score) ?? 0) * w.safety
  );
}
