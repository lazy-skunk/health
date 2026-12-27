import { t } from "../../translations";
import type { Locale } from "../../translations";
import type { OptimizeResponse } from "./nutrition";
import { PfcChart } from "./PfcChart";
import { pfcNutrients } from "./pfcColors";

export function NutritionResult({
  locale,
  result,
}: {
  locale: Locale;
  result: OptimizeResponse | null;
}) {
  const solution = result?.status === "Optimal" ? result : null;
  const intake = Object.entries(solution?.foodIntakeGrams ?? {});
  const pfc = pfcNutrients.map(({ nutrient, color }) => ({
    nutrient,
    value: solution?.pfcCompositionRatio[nutrient] ?? 0,
    color,
  }));
  const totalRatio = pfc.reduce((sum, item) => sum + item.value, 0);
  return (
    <div className="bg-foreground/3 grid gap-4 rounded p-4" aria-live="polite">
      <div role="alert" className="empty:absolute">
        {result && result.status !== "Optimal" && (
          <p className="text-red-500 motion-safe:transition-opacity motion-safe:starting:opacity-0">
            {t(locale, result.errorCode)}
          </p>
        )}
      </div>
      {!result ? (
        <p>{t(locale, "nutrition.no_result")}</p>
      ) : result.status !== "Optimal" ? null : (
        <>
          <h2 className="font-semibold">{t(locale, "nutrition.optimal")}</h2>
          <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
            <div className="grid min-w-0 gap-4">
              <h3 className="font-semibold">{t(locale, "nutrition.food_intake")}</h3>
              <dl className="grid gap-4">
                {intake.map(([name, grams]) => (
                  <div key={name} className="flex min-w-0 items-baseline justify-between gap-4">
                    <dt className="break-words">{name}</dt>
                    <dd className="shrink-0 tabular-nums">{grams.toFixed(1)} g</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="grid min-w-0 gap-4">
              <dl className={totalRatio > 0 ? "sr-only" : "bg-foreground/3 rounded p-4"}>
                <dt>{t(locale, "nutrition.total_energy")}</dt>
                <dd className="text-2xl font-semibold tabular-nums">
                  {result.totalNutrientValues.energy.toFixed(1)} kcal
                </dd>
              </dl>
              <h3 className="font-semibold">{t(locale, "nutrition.pfc_ratio")}</h3>
              {totalRatio > 0 && (
                <PfcChart
                  ratios={result.pfcCompositionRatio}
                  totals={result.totalNutrientValues}
                  locale={locale}
                />
              )}
              <dl className={totalRatio > 0 ? "sr-only" : "grid gap-2 sm:grid-cols-3"}>
                {pfc.map(({ nutrient, value, color }) => (
                  <div key={nutrient}>
                    <dt className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-3 rounded-sm"
                        style={{ backgroundColor: color }}
                      />
                      {t(locale, `nutrient.${nutrient}`)}
                    </dt>
                    <dd>
                      {result.totalNutrientValues[nutrient].toFixed(1)} g / {value.toFixed(1)} %
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
