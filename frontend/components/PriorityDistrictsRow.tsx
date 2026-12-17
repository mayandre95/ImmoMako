"use client";

import type { OpportunityScoreRow } from "@/api-client";
import { MetricRow } from "@/components/ui/MetricRow";
import { useLocale } from "@/lib/locale-context";

type Props = { row: OpportunityScoreRow | null; loading?: boolean };

/** Shown for information only: priority districts never count in the score. */
export function PriorityDistrictsRow({ row, loading }: Props) {
  const { t } = useLocale();
  return (
    <MetricRow
      label={t("social.priorityDistricts")}
      value={loading ? t("common.ellipsis") : (row?.qpv_count ?? t("common.emDash"))}
      hint={t(
        row && row.qpv_count == null
          ? "social.hintPriorityDistrictsMissing"
          : "social.hintPriorityDistricts",
      )}
      info={t("social.infoPriorityDistricts")}
      loading={loading}
    />
  );
}
