"use client";

import { inputClassName, labelClassName } from "@/components/ui/field-styles";
import { useFormat, useLocale } from "@/lib/locale-context";
import {
  changeEnd,
  changeStart,
  listMonths,
  MIN_MONTHS,
  shiftMonth,
  type Period,
} from "@/lib/period";

type Props = {
  /** Months covered by the data. */
  available: Period;
  value: Period;
  onChange: (period: Period) => void;
};

/** Two month lists. They only offer choices that leave at least 12 months. */
export function SalesPeriodPicker({ available, value, onChange }: Props) {
  const { t } = useLocale();
  const fmt = useFormat();
  const options = (start: string, end: string) =>
    listMonths(start, end).map((month) => (
      <option key={month} value={month}>
        {fmt.formatMonthLabel(`${month}-01`)}
      </option>
    ));

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t("period.title")}</legend>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className={labelClassName}>{t("period.from")}</span>
          <select
            className={inputClassName}
            value={value.start}
            onChange={(e) => onChange(changeStart(value, e.target.value))}
          >
            {options(available.start, shiftMonth(available.end, 1 - MIN_MONTHS))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className={labelClassName}>{t("period.to")}</span>
          <select
            className={inputClassName}
            value={value.end}
            onChange={(e) => onChange(changeEnd(value, e.target.value))}
          >
            {options(shiftMonth(available.start, MIN_MONTHS - 1), available.end)}
          </select>
        </label>
        <p className="max-w-md text-xs leading-snug text-ink-600 dark:text-ink-300">
          {t("period.help")}
        </p>
      </div>
    </fieldset>
  );
}
