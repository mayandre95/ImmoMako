"use client";

import { useEffect, useState } from "react";
import { fetchCommunePosition } from "@/api-client";
import type { CommunePosition, ScoreWeights } from "@/api-client";

/** Rank of a commune among all communes and among similar ones. Null when unknown. */
export function useCommunePosition(
  codeCommune: string | undefined,
  weights: ScoreWeights,
): CommunePosition | null {
  const [position, setPosition] = useState<CommunePosition | null>(null);
  const { price, social, equipment, safety } = weights;

  useEffect(() => {
    setPosition(null);
    if (!codeCommune) return;
    let cancelled = false;
    void fetchCommunePosition({
      code_commune: codeCommune,
      w_price: price,
      w_social: social,
      w_equipment: equipment,
      w_safety: safety,
    })
      .then(([found]) => {
        if (!cancelled) setPosition(found ?? null);
      })
      .catch(() => {
        // The score itself is still shown: this comparison is a complement.
      });
    return () => {
      cancelled = true;
    };
  }, [codeCommune, price, social, equipment, safety]);

  return position;
}
