"use client";

import type { OpportunityScoreRow, ScoreWeights } from "@/api-client";
import { ScoreRows } from "@/components/ScoreRows";
import { DatasetCard } from "@/components/ui/DatasetCard";
import { IconSparkles } from "@/components/ui/icons";
import { useFormat, useLocale } from "@/lib/locale-context";

type Props = {
  row: OpportunityScoreRow | null;
  loading?: boolean;
  weights?: ScoreWeights;
};

export function OpportunityScoreCards({ row, loading, weights }: Props) {
  const { t } = useLocale();
  const fmt = useFormat();

  return (
    <DatasetCard
      title={t("opportunity.title")}
      description={t("opportunity.description")}
      sourceInfo={{
        name: t("opportunity.sourceName"),
        about: t("opportunity.sourceAbout"),
        detail:
          row?.period_start && row.period_end
            ? t("opportunity.sourcePeriod", {
                from: fmt.formatMonthLabel(row.period_start),
                to: fmt.formatMonthLabel(row.period_end),
              })
            : undefined,
      }}
      icon={<IconSparkles />}
      tone="opportunity"
    >
      <ScoreRows row={row} loading={loading} weights={weights} />
    </DatasetCard>
  );
}
