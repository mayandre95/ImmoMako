"use client";

import type { ScoreWeights } from "@/api-client";
import { ScoreWeightSliders } from "@/components/ScoreWeightSliders";
import { inputClassName } from "@/components/ui/field-styles";
import { useFormat, useLocale } from "@/lib/locale-context";

export type RankingSettingsValue = {
  weights: ScoreWeights;
  surfaceM2: number;
  withinBudget: boolean;
};

type Props = {
  value: RankingSettingsValue;
  onChange: (value: RankingSettingsValue) => void;
  /** Null when the user has not given an income. */
  capacity: number | null;
  showWeights: boolean;
  onSave: () => void;
  saving: boolean;
};

export const MIN_SURFACE = 9;
export const MAX_SURFACE = 1000;

/** Budget filter and score weights. Every change updates the ranking next to it. */
export function RankingSettings({
  value,
  onChange,
  capacity,
  showWeights,
  onSave,
  saving,
}: Props) {
  const { t } = useLocale();
  const fmt = useFormat();

  return (
    <section
      aria-label={t("settings.title")}
      className="grid gap-6 rounded-2xl border border-ink-200/70 bg-white p-5 shadow-sm dark:border-ink-700/70 dark:bg-ink-900 lg:grid-cols-2"
    >
      <div className="space-y-3">
        <h2 className="font-display text-base font-semibold text-ink-900 dark:text-ink-50">
          {t("settings.budgetTitle")}
        </h2>
        {capacity == null ? (
          <p className="text-sm text-ink-600 dark:text-ink-300">{t("settings.noIncome")}</p>
        ) : (
          <>
            <label className="flex items-center gap-2 text-sm text-ink-700 dark:text-ink-200">
              <input
                type="checkbox"
                checked={value.withinBudget}
                onChange={(e) => onChange({ ...value, withinBudget: e.target.checked })}
                className="h-4 w-4 accent-brand-600"
              />
              {t("settings.withinBudget")}
            </label>
            <label className="flex items-center gap-3 text-sm text-ink-700 dark:text-ink-200">
              {t("settings.surface")}
              <input
                type="number"
                min={MIN_SURFACE}
                max={MAX_SURFACE}
                value={value.surfaceM2 || ""}
                onChange={(e) => onChange({ ...value, surfaceM2: Number(e.target.value) })}
                className={`${inputClassName} max-w-24`}
              />
            </label>
            <p className="text-sm text-ink-600 dark:text-ink-300">
              {value.surfaceM2 >= MIN_SURFACE
                ? t("settings.budgetExplained", {
                    budget: fmt.formatEuro(capacity),
                    surface: value.surfaceM2,
                    price: fmt.formatEuro(capacity / value.surfaceM2),
                  })
                : t("settings.surfaceTooSmall", { min: MIN_SURFACE })}
            </p>
          </>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {saving ? t("onboarding.saving") : t("settings.save")}
        </button>
      </div>
      {showWeights ? (
        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-ink-900 dark:text-ink-50">
            {t("settings.weightsTitle")}
          </h2>
          <ScoreWeightSliders
            value={value.weights}
            onChange={(weights) => onChange({ ...value, weights })}
          />
        </div>
      ) : null}
    </section>
  );
}
