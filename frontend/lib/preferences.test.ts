import { describe, expect, it } from "vitest";
import { fixtureOpportunityScore } from "@/test/fixtures/api";
import {
  DEFAULT_PREFERENCES,
  DEFAULT_WEIGHTS,
  normaliseWeights,
  personalBorrowingCapacity,
  weightedScore,
} from "./preferences";

describe("normaliseWeights", () => {
  it("scales weights to a total of 1", () => {
    const weights = normaliseWeights({ price: 1, social: 1, equipment: 0, safety: 0 });
    expect(weights).toEqual({ price: 0.5, social: 0.5, equipment: 0, safety: 0 });
  });

  it("uses the defaults when everything is at zero", () => {
    expect(normaliseWeights({ price: 0, social: 0, equipment: 0, safety: 0 })).toEqual(
      DEFAULT_WEIGHTS,
    );
  });
});

describe("weightedScore", () => {
  it("ignores a criterion at zero", () => {
    const weights = { price: 1, social: 0, equipment: 0, safety: 0 };
    expect(weightedScore(fixtureOpportunityScore, weights)).toBe(40);
  });

  it("gives no score to a commune that is not ranked", () => {
    const row = { ...fixtureOpportunityScore, is_ranked: false };
    expect(weightedScore(row, DEFAULT_WEIGHTS)).toBeNull();
  });
});

describe("personalBorrowingCapacity", () => {
  it("adds the down payment to the loan", () => {
    const prefs = { ...DEFAULT_PREFERENCES, incomeMonthlyEur: 1700, downPaymentEur: 10000 };
    expect(personalBorrowingCapacity(prefs, 0.035)).toBeCloseTo(112593, -1);
  });

  it("is unknown without an income", () => {
    expect(personalBorrowingCapacity(DEFAULT_PREFERENCES, 0.035)).toBeNull();
  });
});
