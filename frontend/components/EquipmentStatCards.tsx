"use client";

import { DatasetCard } from "@/components/ui/DatasetCard";
import { MetricRow } from "@/components/ui/MetricRow";
import { IconBuilding } from "@/components/ui/icons";
import type { CityEquipmentSummaryRow, OpportunityScoreRow } from "@/api-client";
import { parseNumeric } from "@/lib/format";
import { useFormat, useLocale } from "@/lib/locale-context";

type Props = {
  row: CityEquipmentSummaryRow | null;
  opportunity?: OpportunityScoreRow | null;
  loading?: boolean;
};

export function EquipmentStatCards({ row, opportunity, loading }: Props) {
  const { t } = useLocale();
  const fmt = useFormat();
  const gpVisits = parseNumeric(opportunity?.gp_visits_per_inhabitant);

  const items = [
    {
      label: t("equipment.total"),
      value: loading ? t("common.ellipsis") : formatCount(row?.equipment_total_count, fmt),
      info: t("equipment.infoTotal"),
      hint: t("equipment.hintTotal"),
    },
    {
      label: t("equipment.education"),
      value: loading ? t("common.ellipsis") : formatCount(row?.education_count, fmt),
      info: t("equipment.infoEducation"),
      hint: t("equipment.hintEducation"),
    },
    {
      label: t("equipment.health"),
      value: loading ? t("common.ellipsis") : formatCount(row?.health_count, fmt),
      info: t("equipment.infoHealth"),
      hint: t("equipment.hintHealth"),
    },
    {
      label: t("equipment.commerce"),
      value: loading ? t("common.ellipsis") : formatCount(row?.commerce_count, fmt),
      info: t("equipment.infoCommerce"),
      hint: t("equipment.hintCommerce"),
    },
    {
      label: t("equipment.sportCulture"),
      value: loading ? t("common.ellipsis") : formatCount(row?.sport_culture_count, fmt),
      info: t("equipment.infoSportCulture"),
      hint: t("equipment.hintSportCulture"),
    },
    {
      label: t("equipment.restaurants"),
      value: loading ? t("common.ellipsis") : formatCount(row?.restaurant_count, fmt),
      info: t("equipment.infoRestaurants"),
      hint: t("equipment.hintNotScored"),
    },
    {
      label: t("equipment.gpAccess"),
      value: loading
        ? t("common.ellipsis")
        : gpVisits != null
          ? t("equipment.gpVisits", {
              count: fmt.formatFrNumber(gpVisits, { maximumFractionDigits: 1 }),
            })
          : t("common.emDash"),
      info: t("equipment.infoGpAccess"),
      hint: t("equipment.hintNotScored"),
    },
  ];

  return (
    <DatasetCard
      title={t("equipment.title")}
      description={t("equipment.description")}
      sourceInfo={{
        name: t("equipment.sourceName"),
        about: t("equipment.sourceAbout"),
        detail: row?.bpe_millesime
          ? t("equipment.sourceVintage", { year: row.bpe_millesime })
          : undefined,
      }}
      icon={<IconBuilding />}
      tone="equipment"
    >
      {items.map((item) => (
        <MetricRow
          key={item.label}
          label={item.label}
          value={item.value}
          hint={item.hint}
          info={item.info}
          loading={loading}
        />
      ))}
    </DatasetCard>
  );
}

function formatCount(
  value: string | null | undefined,
  fmt: ReturnType<typeof useFormat>,
): string {
  const n = parseNumeric(value);
  return n != null ? fmt.formatFrNumber(n) : fmt.formatFrNumber(null);
}
