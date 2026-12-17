"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { useAuth } from "@/lib/auth-context";
import { isGuestOnly } from "@/lib/guest-only";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { useTheme } from "@/lib/theme-context";

export default function LoginPage() {
  const { user, ready, login, startGuest } = useAuth();
  const { locale, t } = useLocale();
  const { theme } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/");
  }, [ready, user, router]);

  async function submit(action: () => Promise<MessageKey | null>) {
    setMessage(null);
    setSubmitting(true);
    const error = await action();
    setSubmitting(false);
    if (error) {
      setMessage(t(error));
      return;
    }
    router.replace("/");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit(() => login(email, password));
  }

  if (!ready) {
    return <LoadingScreen />;
  }

  if (user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-ink-700 dark:text-ink-300">
        {t("common.redirecting")}
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center px-4 py-12">
      <h1 className="text-xl font-semibold text-ink-900 dark:text-ink-50">
        {t(isGuestOnly() ? "login.welcome" : "login.title")}
      </h1>
      <div className="mt-8 rounded-xl border border-ink-200 bg-surface p-6 shadow-sm dark:border-ink-700 dark:bg-ink-900/90">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submit(() => startGuest({ locale, theme }))}
          className="w-full rounded-lg bg-accent py-2.5 font-medium text-white transition hover:bg-blue-600 disabled:opacity-60"
        >
          {submitting ? t("common.loading") : t("login.guest")}
        </button>
        <p className="mt-3 text-center text-sm text-ink-600 dark:text-ink-300">{t("login.guestHint")}</p>
      </div>
      {message ? (
        <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">
          {message}
        </p>
      ) : null}
      {isGuestOnly() ? null : (
        <form
          onSubmit={onSubmit}
          className="mt-4 space-y-4 rounded-xl border border-ink-200 bg-surface p-6 shadow-sm dark:border-ink-700 dark:bg-ink-900/90"
        >
          <label className="block text-sm font-medium text-ink-700 dark:text-ink-300">
            {t("login.email")}
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="hp-input mt-1"
              required
            />
          </label>
          <label className="block text-sm font-medium text-ink-700 dark:text-ink-300">
            {t("login.password")}
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="hp-input mt-1"
              required
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg border border-ink-300 py-2.5 font-medium text-ink-800 transition hover:bg-ink-50 disabled:opacity-60 dark:border-ink-600 dark:text-ink-100 dark:hover:bg-ink-800"
          >
            {t("login.submit")}
          </button>
          <p className="text-center text-sm text-ink-600 dark:text-ink-300">
            {t("login.noAccount")}{" "}
            <Link href="/signup" className="font-medium text-brand-600 hover:underline dark:text-brand-300">
              {t("login.signUpLink")}
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
