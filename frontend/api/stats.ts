import type { RankingMetric } from "@/lib/ranking";
import { apiGet } from "./client";
import type {
  CityEquipmentSummaryRow,
  CityHousingSummaryRow,
  CitySocialSummaryRow,
  CommunePosition,
  CommuneRankingRow,
  DensityType,
  IrisSocialSummaryRow,
  OpportunityScoreRow,
  SalesPeriod,
  TransactionSummary,
} from "./types";

export function fetchTransactionSummary(params: {
  code_commune?: string;
  from?: string;
  to?: string;
  type_local?: string;
}): Promise<TransactionSummary> {
  return apiGet<TransactionSummary>("/stats/transaction-summary", params);
}

export function fetchCityHousingSummary(params: {
  code_commune?: string;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<CityHousingSummaryRow[]> {
  return apiGet<CityHousingSummaryRow[]>("/stats/city-housing-summary", params);
}

export function fetchCityEquipmentSummary(params: {
  code_commune?: string;
  limit?: number;
}): Promise<CityEquipmentSummaryRow[]> {
  return apiGet<CityEquipmentSummaryRow[]>("/stats/city-equipment-summary", params);
}

export function fetchCitySocialSummary(params: {
  code_commune?: string;
  sort_by?: "median_income_eur";
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
}): Promise<CitySocialSummaryRow[]> {
  return apiGet<CitySocialSummaryRow[]>("/stats/city-social-summary", params);
}

export function fetchCitySocialSummaryCount(params: {
  code_commune?: string;
  sort_by?: "median_income_eur";
}): Promise<{ count: number }> {
  return apiGet<{ count: number }>("/stats/city-social-summary/count", params);
}

export function fetchIrisSocialSummary(params: {
  code_commune?: string;
  code_iris?: string;
  limit?: number;
}): Promise<IrisSocialSummaryRow[]> {
  return apiGet<IrisSocialSummaryRow[]>("/stats/iris-social-summary", params);
}

export function fetchOpportunityScore(params: {
  code_commune?: string;
  limit?: number;
  offset?: number;
}): Promise<OpportunityScoreRow[]> {
  return apiGet<OpportunityScoreRow[]>("/stats/opportunity-score", params);
}

type RankingQuery = {
  metric: RankingMetric;
  /** Budget in euros for a home of `surface` m². Both or neither. */
  max_price?: number;
  surface?: number;
  density?: DensityType;
};

export function fetchCommuneRanking(
  params: RankingQuery & {
    order?: "asc" | "desc";
    limit?: number;
    offset?: number;
    /** Weights 0-1, used by the "personalized" metric only. */
    w_price?: number;
    w_social?: number;
    w_equipment?: number;
    w_safety?: number;
  },
): Promise<CommuneRankingRow[]> {
  return apiGet<CommuneRankingRow[]>("/stats/commune-ranking", params);
}

export function fetchCommuneRankingCount(params: RankingQuery): Promise<{ count: number }> {
  return apiGet<{ count: number }>("/stats/commune-ranking/count", params);
}

/** Empty when the commune is not ranked. */
export function fetchCommunePosition(params: {
  code_commune: string;
  w_price?: number;
  w_social?: number;
  w_equipment?: number;
  w_safety?: number;
}): Promise<CommunePosition[]> {
  return apiGet<CommunePosition[]>("/stats/commune-position", params);
}

export function fetchSalesPeriod(): Promise<SalesPeriod> {
  return apiGet<SalesPeriod>("/stats/sales-period");
}
