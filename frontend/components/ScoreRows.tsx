"use client";

import type { DensityType, MissingData, OpportunityScoreRow, ScoreWeights } from "@/api-client";
import { MetricRow } from "@/components/ui/MetricRow";
import { useCommunePosition } from "@/hooks/use-commune-position";
import { parseNumeric } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useFormat, useLocale } from "@/lib/locale-context";
import { DEFAULT_WEIGHTS, normaliseWeights, weightedScore } from "@/lib/preferences";

const MISSING_DATA_KEYS: Record<MissingData, MessageKey> = {
  split_by_arrondissement: "missing.splitByArrondissement",
  price_not_published: "missing.priceNotPublished",
  no_sales: "missing.noSales",
  too_few_sales: "missing.tooFewSales",
  social_mix: "missing.socialMix",
  equipment: "missing.equipment",
  safety: "missing.safety",
};

const PEERS_KEYS: Record<DensityType, MessageKey> = {
  dense: "density.peersDense",
  intermediate: "density.peersIntermediate",
  rural: "density.peersRural",
};

type Props = {
  row: OpportunityScoreRow | null;
  loading?: boolean;
  /** The user's own weights. Defaults apply when missing. */
  weights?: ScoreWeights;
};

/** Score of a commune with the detail of each criterion, or the reason why it has none. */
export function ScoreRows({ row, loading, weights }: Props) {
  const { t } = useLocale();
  const fmt = useFormat();
  const shares = normaliseWeights(weights ?? DEFAULT_WEIGHTS);
  const position = useCommunePosition(row?.is_ranked ? row.code_commune : undefined, shares);

  if (!loading && row && !row.is_ranked) {
    const split = row.missing_data.includes("split_by_arrondissement");
    return (
      <div
        role="status"
        className="col-span-2 rounded-lg bg-amber-50 px-3 py-3 text-sm text-amber-950 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-100 dark:ring-amber-800/60"
      >
        <p className="font-semibold">{t(split ? "missing.splitTitle" : "missing.title")}</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {row.missing_data.map((reason) => (
            <li key={reason}>{t(MISSING_DATA_KEYS[reason])}</li>
          ))}
        </ul>
      </div>
    );
  }

  const formatValue = (score: number | null) =>
    loading
      ? t("common.ellipsis")
      : score != null
        ? t("opportunity.scoreOutOf", { score: fmt.formatScore(score) })
        : t("common.emDash");
  const share = (key: keyof ScoreWeights) =>
    t("opportunity.share", { share: fmt.formatPercent(shares[key] * 100, 0) });

  const pricePerSqm = parseNumeric(row?.price_median_per_sqm);
  const equipment = parseNumeric(row?.equipment_per_1000);
  const crime = parseNumeric(row?.crime_rate_per_1000);

  return (
    <>
      <MetricRow
        label={t(weights ? "opportunity.compositePersonalized" : "opportunity.composite")}
        value={formatValue(weightedScore(row, shares))}
        info={t("opportunity.infoComposite")}
        hint={t(weights ? "opportunity.hintPersonalized" : "opportunity.hintComposite")}
        loading={loading}
        highlight
      />
      {!loading && position?.density_type && position.peer_better_than_pct != null ? (
        <MetricRow
          label={t("density.similar")}
          value={fmt.formatPercent(position.peer_better_than_pct, 0)}
          info={t("density.infoSimilar", {
            share: fmt.formatPercent(position.national_better_than_pct, 0),
          })}
          hint={t(PEERS_KEYS[position.density_type], {
            count: fmt.formatFrNumber(position.peer_count),
          })}
        />
      ) : null}
      <MetricRow
        label={t("weights.price")}
        value={formatValue(parseNumeric(row?.price_score))}
        info={
          pricePerSqm != null
            ? `${t("opportunity.valuePrice", { price: fmt.formatEuro(pricePerSqm) })} ${t("opportunity.infoPrice")}`
            : t("opportunity.infoPrice")
        }
        hint={share("price")}
        loading={loading}
      />
      <MetricRow
        label={t("weights.social")}
        value={formatValue(parseNumeric(row?.social_mix_score))}
        info={t("opportunity.infoSocialMix")}
        hint={share("social")}
        loading={loading}
      />
      <MetricRow
        label={t("weights.equipment")}
        value={formatValue(parseNumeric(row?.equipment_score))}
        info={
          equipment != null
            ? `${t("opportunity.valueEquipment", { count: fmt.formatFrNumber(equipment, { maximumFractionDigits: 1 }) })} ${t("opportunity.infoEquipment")}`
            : t("opportunity.infoEquipment")
        }
        hint={share("equipment")}
        loading={loading}
      />
      <MetricRow
        label={t("weights.safety")}
        value={formatValue(parseNumeric(row?.safety_score))}
        info={
          crime != null
            ? `${t("opportunity.valueSafety", { rate: fmt.formatFrNumber(crime, { maximumFractionDigits: 1 }) })} ${t("opportunity.infoSafety")}`
            : t("opportunity.infoSafety")
        }
        hint={share("safety")}
        loading={loading}
      />
    </>
  );
}
