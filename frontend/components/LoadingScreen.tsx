"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/lib/locale-context";

const SLOW_AFTER_MS = 4000;

/** Full-page wait for the API. Free hosting puts it to sleep: say so when it takes long. */
export function LoadingScreen() {
  const { t } = useLocale();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-ink-700 dark:text-ink-300"
    >
      <p>{t("common.loading")}</p>
      {slow ? <p className="max-w-sm">{t("common.wakingUp")}</p> : null}
    </div>
  );
}
