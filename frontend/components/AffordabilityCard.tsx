"use client";

import { DatasetCard } from "@/components/ui/DatasetCard";
import { MetricRow } from "@/components/ui/MetricRow";
import { IconBuilding } from "@/components/ui/icons";
import type { OpportunityScoreRow, SearchPreferences } from "@/api-client";
import { parseNumeric } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useFormat, useLocale } from "@/lib/locale-context";
import { personalBorrowingCapacity } from "@/lib/preferences";

type Props = {
  row: OpportunityScoreRow | null;
  loading?: boolean;
  /** When present with an income, capacity is computed for THIS user. */
  preferences?: SearchPreferences | null;
};

const VERDICT_HINTS: Record<"affordable" | "tight" | "outOfReach", MessageKey> = {
  affordable: "affordability.hintAffordable",
  tight: "affordability.hintTight",
  outOfReach: "affordability.hintOutOfReach",
};

/**
 * Affordability card, the heart of the project: can the buyer afford to
 * buy here? When the user set a borrowing profile at onboarding, the capacity
 * and ratio are computed for THEM (income × DTI + down payment, at the real
 * ECB/BdF monthly rate); otherwise it falls back to the local-median estimate.
 */
export function AffordabilityCard({ row, loading, preferences }: Props) {
  const { t } = useLocale();
  const fmt = useFormat();
  const rate = parseNumeric(row?.assumed_interest_rate); // fraction, e.g. 0.031
  const medianSale = parseNumeric(row?.median_valeur_fonciere);

  const personalCapacity =
    preferences && rate != null
      ? personalBorrowingCapacity(preferences, rate)
      : null;
  const personal = personalCapacity != null;

  const capacity = personal
    ? personalCapacity
    : parseNumeric(row?.borrowing_capacity_eur);
  // Compare with the surface the user wants, not with the median home sold here.
  const pricePerSqm = parseNumeric(row?.price_median_per_sqm);
  const targetPrice =
    preferences && pricePerSqm != null ? pricePerSqm * preferences.surfaceM2 : null;
  const ratio = personal
    ? targetPrice != null && (personalCapacity as number) > 0
      ? targetPrice / (personalCapacity as number)
      : null
    : parseNumeric(row?.price_to_capacity_ratio);

  const termYears = personal
    ? (preferences as SearchPreferences).termYears
    : row?.assumed_term_months != null
      ? Math.round(row.assumed_term_months / 12)
      : null;
  const dti = personal
    ? (preferences as SearchPreferences).maxDti
    : parseNumeric(row?.assumed_max_dti);

  const verdict =
    ratio == null ? null : ratio <= 1 ? "affordable" : ratio <= 1.5 ? "tight" : "outOfReach";

  const items = [
    {
      label: t("affordability.ratio"),
      value: loading
        ? t("common.ellipsis")
        : ratio != null
          ? `${fmt.formatScore(ratio)}×`
          : t("common.emDash"),
      hint: t(verdict ? VERDICT_HINTS[verdict] : "affordability.hintUnknown"),
      highlight: true,
    },
    {
      label: t(personal ? "affordability.capacityPersonal" : "affordability.capacity"),
      value: loading ? t("common.ellipsis") : fmt.formatEuro(capacity),
      hint:
        rate != null && termYears != null && dti != null
          ? t("affordability.hintRate", {
              who: t(personal ? "affordability.whoPersonal" : "affordability.whoLocal"),
              rate: fmt.formatPercent(rate * 100, 2),
              years: termYears,
              dti: fmt.formatPercent(dti * 100, 0),
            })
          : t("affordability.hintNoRate"),
    },
    {
      label: personal
        ? t("affordability.targetPrice", { surface: preferences?.surfaceM2 ?? 0 })
        : t("affordability.medianPrice"),
      value: loading ? t("common.ellipsis") : fmt.formatEuro(personal ? targetPrice : medianSale),
      hint: t(personal ? "affordability.hintTargetPrice" : "affordability.hintMedianPrice"),
    },
    {
      label: t("affordability.propertyTax"),
      value: loading
        ? t("common.ellipsis")
        : fmt.formatPercent(parseNumeric(row?.property_tax_rate_pct), 2),
      hint: t("affordability.hintPropertyTax"),
    },
  ];

  return (
    <DatasetCard
      title={t("affordability.title")}
      description={t(personal ? "affordability.descriptionPersonal" : "affordability.description")}
      icon={<IconBuilding />}
      tone="dvf"
      badge={verdict && !loading ? t(`affordability.${verdict}`) : undefined}
    >
      {items.map((item) => (
        <MetricRow
          key={item.label}
          label={item.label}
          value={item.value}
          hint={item.hint}
          loading={loading}
          highlight={item.highlight}
        />
      ))}
    </DatasetCard>
  );
}
