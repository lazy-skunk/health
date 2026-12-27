import { ArcElement, Chart, DoughnutController, Legend, Tooltip } from "chart.js";
import { useEffect, useRef } from "react";

import { t } from "../../translations";
import type { Locale } from "../../translations";
import type { Macro, NutrientKey } from "./nutrition";
import { kcalPerGram } from "./pfc";
import { pfcNutrients } from "./pfcColors";

Chart.register(DoughnutController, ArcElement, Legend, Tooltip);

export function PfcChart({
  ratios,
  totals,
  locale,
}: {
  ratios: Record<Macro, number>;
  totals: Record<NutrientKey, number>;
  locale: Locale;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const nutrients = pfcNutrients.map(({ nutrient }) => nutrient);
    const colors = pfcNutrients.map(({ color }) => color);
    const amountLabel = (nutrient: Macro) => {
      const grams = totals[nutrient];
      return `${grams.toFixed(1)} g / ${(grams * kcalPerGram[nutrient]).toFixed(1)} kcal`;
    };
    const createChart = () => {
      return new Chart(canvas, {
        type: "doughnut",
        data: {
          labels: nutrients.map((nutrient) => t(locale, `nutrient.${nutrient}`)),
          datasets: [
            {
              data: nutrients.map((nutrient) => ratios[nutrient]),
              backgroundColor: colors,
              hoverBackgroundColor: colors,
              hoverOffset: 4,
              borderWidth: 0,
              spacing: 2,
            },
          ],
        },
        plugins: [
          {
            id: "totalEnergy",
            afterDraw(chart) {
              const arc = chart.getDatasetMeta(0).data[0] as ArcElement | undefined;
              if (!arc) return;
              const { ctx } = chart;
              const size = Math.min(24, Math.max(12, arc.innerRadius / 4));
              ctx.save();
              ctx.fillStyle = getComputedStyle(canvas).color;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.font = "12px sans-serif";
              ctx.fillText(
                t(locale, "nutrition.total_energy"),
                arc.x,
                arc.y - 16,
                arc.innerRadius * 1.7,
              );
              ctx.font = `600 ${size}px sans-serif`;
              ctx.fillText(
                `${totals.energy.toFixed(1)} kcal`,
                arc.x,
                arc.y + 10,
                arc.innerRadius * 1.7,
              );
              ctx.restore();
            },
          },
        ],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "70%",
          animation: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? false
            : { duration: 400 },
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                color: getComputedStyle(canvas).color,
                boxWidth: 12,
                padding: 16,
                font: { size: 11 },
                generateLabels(chart) {
                  return Chart.overrides.doughnut.plugins.legend.labels
                    .generateLabels(chart)
                    .map((item) => {
                      const nutrient = nutrients[item.index ?? 0];
                      return {
                        ...item,
                        text:
                          t(locale, `nutrient.${nutrient}`) +
                          "  " +
                          amountLabel(nutrient) +
                          " / " +
                          ratios[nutrient].toFixed(1) +
                          "%",
                      };
                    });
                },
              },
            },
            tooltip: {
              callbacks: {
                label: (context) => [
                  `${context.label}: ${Number(context.raw).toFixed(1)} %`,
                  amountLabel(nutrients[context.dataIndex]),
                ],
              },
            },
          },
        },
      });
    };
    let chart = createChart();
    const updateTheme = () => {
      chart.destroy();
      chart = createChart();
    };
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", updateTheme);
    return () => {
      system.removeEventListener("change", updateTheme);
      chart.destroy();
    };
  }, [ratios, totals, locale]);
  return (
    <div className="mx-auto h-96 w-full max-w-2xl">
      <canvas ref={canvasRef} role="img" aria-label={t(locale, "nutrition.pfc_ratio")} />
    </div>
  );
}
