"use client";

import { useEffect, useState } from "react";
import { fetchSalesPeriod } from "@/api-client";
import type { Period } from "@/lib/period";

/** Months covered by the sales data. Null until known, or when the API cannot tell. */
export function useAvailablePeriod(): Period | null {
  const [available, setAvailable] = useState<Period | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchSalesPeriod()
      .then(({ min_date, max_date }) => {
        if (!cancelled && min_date && max_date) {
          setAvailable({ start: min_date.slice(0, 7), end: max_date.slice(0, 7) });
        }
      })
      .catch(() => {
        // Without it the API uses every sale it has, and no period can be picked.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return available;
}
