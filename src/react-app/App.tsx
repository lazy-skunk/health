import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router";

import { AuthErrorView } from "./features/auth/AuthErrorView";
import { AuthView } from "./features/auth/AuthView";
import { useSession } from "./features/auth/session";
import { BodyCompositionView } from "./features/body-composition/BodyCompositionView";
import { NutritionOptimizerView } from "./features/nutrition-optimizer/NutritionOptimizerView";
import { readLocalValue, writeLocalValue } from "./storage";
import { t } from "./translations";
import type { Locale } from "./translations";

const navLinkClass =
  "py-2 underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline";

const storedLocaleKey = "health.locale";

function readStoredLocale(): Locale {
  const locale =
    readLocalValue(storedLocaleKey) ?? readLocalValue("health-progress-tracker.locale");
  return locale === "en" ? "en" : "ja";
}

export function App() {
  const [locale, setLocale] = useState<Locale>(readStoredLocale);
  const { status, user } = useSession();
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t(locale, "app.title");
  }, [locale]);
  const languageSelect = (
    <select
      aria-label={t(locale === "ja" ? "en" : "ja", "app.language")}
      className="bg-foreground/3 hover:bg-foreground/6 rounded p-2 motion-safe:transition-colors"
      value=""
      onChange={(event) => {
        const next = event.target.value === "en" ? "en" : "ja";
        setLocale(next);
        writeLocalValue(storedLocaleKey, next);
      }}
    >
      <option value="" disabled hidden>
        {t(locale === "ja" ? "en" : "ja", "app.language")}
      </option>
      <option value="ja" className="bg-background text-foreground">
        日本語
      </option>
      <option value="en" className="bg-background text-foreground">
        English
      </option>
    </select>
  );

  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col gap-6 p-6">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4">
        <h1 className="text-lg font-bold">{t(locale, "app.title")}</h1>
        {user && (
          <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <NavLink to="/body" className={navLinkClass}>
              {t(locale, "body.title")}
            </NavLink>
            <NavLink to="/nutrition" className={navLinkClass}>
              {t(locale, "nutrition.title")}
            </NavLink>
          </nav>
        )}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-4">
          {languageSelect}
          {user && <AuthView key={user.id} user={user} locale={locale} />}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1">
        {status === "error" && (
          <p
            role="alert"
            className="text-red-500 motion-safe:transition-opacity motion-safe:starting:opacity-0"
          >
            {t(locale, "auth.failed")}
          </p>
        )}
        <Routes key={user?.id}>
          <Route path="/auth/error" element={<AuthErrorView locale={locale} />} />
          {user ? (
            <>
              <Route path="/" element={<Navigate to="/body" replace />} />
              <Route path="/body" element={<BodyCompositionView user={user} locale={locale} />} />
              <Route path="/nutrition" element={<NutritionOptimizerView locale={locale} />} />
              <Route path="*" element={<p role="status">{t(locale, "app.not_found")}</p>} />
            </>
          ) : (
            <Route
              path="*"
              element={
                status === "loading" ? (
                  <p role="status" className="text-foreground/50 flex items-center gap-2">
                    <span className="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
                    {t(locale, "status.loading")}
                  </p>
                ) : (
                  <div className="grid justify-items-start gap-4">
                    <p>{t(locale, "auth.description")}</p>
                    <AuthView user={null} locale={locale} />
                  </div>
                )
              }
            />
          )}
        </Routes>
      </main>
    </div>
  );
}
