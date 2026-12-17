"use client";

import { useEffect, useState } from "react";
import { fetchCommuneRanking, fetchCommuneRankingCount } from "@/api-client";
import type { CommuneRankingRow, DensityType, ScoreWeights } from "@/api-client";
import type { PageSize, RankingMetric } from "@/lib/ranking";
import type { MessageKey } from "@/lib/i18n";

export type { PageSize } from "@/lib/ranking";

type UseCommuneRankingParams = {
  page: number;
  pageSize: PageSize;
  metric: RankingMetric;
  /** Weights applied when metric === "personalized". */
  weights?: ScoreWeights;
  /** Keep only communes where a home of `surface` m² costs at most `maxPrice`. */
  budget?: { maxPrice: number; surface: number };
  /** Keep only communes of this type. */
  density?: DensityType;
};

export function useCommuneRanking({
  page,
  pageSize,
  metric,
  weights,
  budget,
  density,
}: UseCommuneRankingParams) {
  const [rows, setRows] = useState<CommuneRankingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MessageKey | null>(null);

  // Objects are compared by content: callers may rebuild them on each render.
  const queryKey = JSON.stringify([weights, budget]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const offset = (page - 1) * pageSize;
    const filterParams = {
      ...(budget ? { max_price: budget.maxPrice, surface: budget.surface } : {}),
      ...(density ? { density } : {}),
    };
    const weightParams =
      metric === "personalized" && weights
        ? {
            w_price: weights.price,
            w_social: weights.social,
            w_equipment: weights.equipment,
            w_safety: weights.safety,
          }
        : {};

    void Promise.all([
      fetchCommuneRanking({
        metric,
        order: "desc",
        limit: pageSize,
        offset,
        ...weightParams,
        ...filterParams,
      }),
      fetchCommuneRankingCount({ metric, ...filterParams }),
    ])
      .then(([data, { count }]) => {
        if (cancelled) return;
        setRows(data);
        setTotal(count);
      })
      .catch(() => {
        if (!cancelled) {
          setRows([]);
          setTotal(0);
          setError("ranking.loadError");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, pageSize, metric, density, queryKey]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;

  return { rows, total, totalPages, offset, loading, error };
}
