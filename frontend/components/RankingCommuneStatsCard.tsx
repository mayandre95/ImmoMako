"use client";

import { PriorityDistrictsRow } from "@/components/PriorityDistrictsRow";
import { ScoreRows } from "@/components/ScoreRows";
import { DatasetCard } from "@/components/ui/DatasetCard";
import { MetricRow } from "@/components/ui/MetricRow";
import { IconSparkles } from "@/components/ui/icons";
import type {
  CitySocialSummaryRow,
  OpportunityScoreRow,
  ScoreWeights,
  TransactionSummary,
} from "@/api-client";
import { parseNumeric } from "@/lib/format";
import {
  buildInequalityHint,
  buildInequalityInfo,
  formatInequalityRatio,
} from "@/lib/social-metrics";
import { useFormat, useLocale } from "@/lib/locale-context";

type Props = {
  communeName: string;
  social: CitySocialSummaryRow | null;
  irisCount?: number;
  dvf: TransactionSummary | null;
  opportunity: OpportunityScoreRow | null;
  loading?: boolean;
  weights?: ScoreWeights;
};

function SectionLabel({ children }: { children: string }) {
  return (
    <div className="col-span-2 border-t border-ink-200/80 pt-3 first:border-t-0 first:pt-0 dark:border-ink-700/80">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-ink-400">
        {children}
      </h3>
    </div>
  );
}

export function RankingCommuneStatsCard({
  communeName,
  social,
  irisCount = 0,
  dvf,
  opportunity,
  loading = false,
  weights,
}: Props) {
  const { t } = useLocale();
  const fmt = useFormat();
  const inequalityRatio = parseNumeric(social?.inequality_ratio);
  const cafShare = parseNumeric(social?.caf_beneficiary_share);
  const count = parseNumeric(dvf?.transaction_count);
  const medianPrice = parseNumeric(dvf?.median_valeur_fonciere);
  const medianM2 = parseNumeric(dvf?.median_price_per_sqm_built);

  return (
    <DatasetCard
      title={communeName}
      description={t("ranking.communeStatsDescription")}
      sourceInfo={{
        name: t("ranking.communeStatsSourceName"),
        about: t("ranking.communeStatsSourceAbout"),
      }}
      icon={<IconSparkles />}
      tone="opportunity"
    >
      <SectionLabel>{t("ranking.sectionSocial")}</SectionLabel>
      <MetricRow
        label={t("social.medianIncome")}
        value={
          loading
            ? t("common.ellipsis")
            : fmt.formatEuro(parseNumeric(social?.median_income_eur))
        }
        info={t("social.infoMedianIncome")}
        hint={t(!loading && social?.median_income_eur == null ? "social.hintNotPublished" : "social.hintMedianIncome")}
        loading={loading}
      />
      <MetricRow
        label={t("social.povertyRate")}
        value={
          loading
            ? t("common.ellipsis")
            : fmt.formatPercent(parseNumeric(social?.poverty_rate))
        }
        info={t("social.infoPovertyRate")}
        hint={t(!loading && social?.poverty_rate == null ? "social.hintNotPublished" : "social.hintPovertyRate")}
        loading={loading}
      />
      {inequalityRatio == null ? null : (
        <MetricRow
          label={t("social.inequality")}
          value={
            loading
              ? t("common.ellipsis")
              : formatInequalityRatio(inequalityRatio, fmt)
          }
          info={buildInequalityInfo(
            inequalityRatio,
            social?.income_d1_eur,
            social?.income_d9_eur,
            t,
            fmt,
          )}
          hint={buildInequalityHint(
            inequalityRatio,
            social?.income_d1_eur,
            social?.income_d9_eur,
            t,
            fmt,
          )}
          loading={loading}
        />
      )}
      {cafShare == null ? null : (
        <MetricRow
          label={t("social.cafBeneficiaries")}
          value={
            loading
              ? t("common.ellipsis")
              : fmt.formatPercent(cafShare)
          }
          info={
            irisCount > 0
              ? `${t("social.infoCafBeneficiaries")} ${irisCount === 1 ? t("social.infoIrisOne", { count: irisCount }) : t("social.infoIrisMany", { count: irisCount })}`
              : t("social.infoCafBeneficiaries")
          }
          hint={
            irisCount > 0
              ? irisCount === 1
                ? t("social.hintIrisOne", { count: irisCount })
                : t("social.hintIrisMany", { count: irisCount })
              : t("social.hintCafBeneficiaries")
          }
          loading={loading}
        />
      )}

      <PriorityDistrictsRow row={opportunity} loading={loading} />

      <SectionLabel>{t("ranking.sectionHousing")}</SectionLabel>
      <MetricRow
        label={t("dvf.dateRange")}
        value={
          loading
            ? t("common.ellipsis")
            : fmt.formatPeriod(dvf?.min_date_mutation, dvf?.max_date_mutation)
        }
        info={t("dvf.infoDateRange")}
        hint={t("dvf.hintDateRange")}
        loading={loading}
      />
      <MetricRow
        label={t("dvf.transactions")}
        value={
          loading
            ? t("common.ellipsis")
            : count != null
              ? fmt.formatFrNumber(count)
              : t("common.emDash")
        }
        info={t("dvf.infoTransactions")}
        hint={t("dvf.hintTransactions")}
        loading={loading}
      />
      <MetricRow
        label={t("dvf.medianSalePrice")}
        value={loading ? t("common.ellipsis") : fmt.formatEuro(medianPrice)}
        info={t("dvf.infoMedianSalePrice")}
        hint={t("dvf.hintMedianSalePrice")}
        loading={loading}
      />
      <MetricRow
        label={t("dvf.medianPricePerSqm")}
        value={loading ? t("common.ellipsis") : fmt.formatEuro(medianM2)}
        info={t("dvf.infoMedianPricePerSqm")}
        hint={t("dvf.hintMedianPricePerSqm")}
        loading={loading}
      />

      <SectionLabel>{t("ranking.sectionOpportunity")}</SectionLabel>
      <ScoreRows row={opportunity} loading={loading} weights={weights} />
    </DatasetCard>
  );
}
