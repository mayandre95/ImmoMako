"use client";

import type { ScoreWeights } from "@/api-client";
import type { MessageKey } from "@/lib/i18n";
import { useFormat, useLocale } from "@/lib/locale-context";
import { DEFAULT_WEIGHTS, normaliseWeights } from "@/lib/preferences";

const CRITERIA: { key: keyof ScoreWeights; label: MessageKey; help: MessageKey }[] = [
  { key: "price", label: "weights.price", help: "weights.priceHelp" },
  { key: "social", label: "weights.social", help: "weights.socialHelp" },
  { key: "equipment", label: "weights.equipment", help: "weights.equipmentHelp" },
  { key: "safety", label: "weights.safety", help: "weights.safetyHelp" },
];

type Props = {
  value: ScoreWeights;
  onChange: (weights: ScoreWeights) => void;
};

/** The four score criteria. Shares always add up to 100 %, whatever the slider positions. */
export function ScoreWeightSliders({ value, onChange }: Props) {
  const { t } = useLocale();
  const fmt = useFormat();
  const shares = normaliseWeights(value);
  const allZero = Object.values(value).every((w) => w === 0);

  return (
    <div className="space-y-3">
      <p className="text-xs leading-snug text-ink-500 dark:text-ink-400">{t("weights.intro")}</p>
      {CRITERIA.map(({ key, label, help }) => (
        <label key={key} className="block text-sm">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-medium text-ink-700 dark:text-ink-200">{t(label)}</span>
            <span className="tabular-nums text-ink-600 dark:text-ink-300">
              {fmt.formatPercent(shares[key] * 100, 0)}
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(value[key] * 100)}
            aria-label={t(label)}
            onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) / 100 })}
            className="w-full accent-brand-600"
          />
          <span className="block text-xs leading-snug text-ink-500 dark:text-ink-400">
            {t(help)}
          </span>
        </label>
      ))}
      {allZero ? (
        <p className="text-xs text-amber-800 dark:text-amber-300" role="status">
          {t("weights.allZero")}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => onChange(DEFAULT_WEIGHTS)}
        className="text-sm font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300"
      >
        {t("weights.reset")}
      </button>
    </div>
  );
}
