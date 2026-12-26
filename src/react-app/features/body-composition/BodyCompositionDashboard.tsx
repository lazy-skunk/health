import {
  CategoryScale,
  Chart,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
} from "chart.js";
import { useEffect, useRef, useState } from "react";
import colors from "tailwindcss/colors";

import { TextInput } from "../../FormControls";
import { t } from "../../translations";
import type { Locale } from "../../translations";
import { type Granularity, type PeriodStatistics } from "./bodyComposition";
import { BodyRecordsTable } from "./BodyRecordsTable";

Chart.register(
  CategoryScale,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
  Legend,
);

function granularityButtonClass(isSelected: boolean) {
  return isSelected
    ? "cursor-pointer rounded px-4 py-2 motion-safe:transition motion-safe:active:translate-y-px bg-foreground text-background"
    : "cursor-pointer rounded px-4 py-2 motion-safe:transition motion-safe:active:translate-y-px bg-foreground/3";
}

export function BodyCompositionDashboard(props: {
  duration: number;
  granularity: Granularity;
  isLoading: boolean;
  locale: Locale;
  records: PeriodStatistics[];
  onDurationChange: (duration: number) => void;
  onGranularityChange: (granularity: Granularity) => void;
}) {
  if (props.isLoading) {
    return (
      <div className="bg-foreground/3 grid min-w-0 gap-6 overflow-x-auto rounded p-4">
        <p role="status" className="text-foreground/50 flex items-center gap-2">
          <span className="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
          {t(props.locale, "status.loading")}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-foreground/3 grid min-w-0 gap-6 overflow-x-auto rounded p-4">
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <div className="flex flex-wrap gap-2">
          {(["daily", "weekly", "monthly", "yearly"] as const).map((item) => (
            <button
              key={item}
              className={granularityButtonClass(props.granularity === item)}
              onClick={() => props.onGranularityChange(item)}
              type="button"
              aria-pressed={props.granularity === item}
            >
              {t(props.locale, `granularity.${item}`)}
            </button>
          ))}
        </div>
        <DurationInput key={props.granularity} {...props} />
      </div>
      <BodyCompositionChart
        granularity={props.granularity}
        locale={props.locale}
        records={props.records}
      />
      <BodyRecordsTable
        key={props.granularity + props.duration}
        records={props.records}
        granularity={props.granularity}
        locale={props.locale}
      />
    </div>
  );
}

function DurationInput(props: {
  duration: number;
  granularity: Granularity;
  locale: Locale;
  onDurationChange: (duration: number) => void;
}) {
  const [draft, setDraft] = useState(String(props.duration));
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);
  function applyDuration(value: string) {
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 1 || amount > 1000) return false;
    if (amount !== props.duration) props.onDurationChange(amount);
    return true;
  }
  return (
    <div
      onBlur={() => {
        clearTimeout(pending.current);
        if (!applyDuration(draft)) setDraft(String(props.duration));
      }}
    >
      <TextInput
        label={t(props.locale, `dashboard.duration_${props.granularity}`)}
        type="number"
        min="1"
        max="1000"
        step="1"
        value={draft}
        onChange={(value) => {
          setDraft(value);
          clearTimeout(pending.current);
          pending.current = setTimeout(() => applyDuration(value), 500);
        }}
      />
    </div>
  );
}

function BodyCompositionChart(props: {
  granularity: Granularity;
  locale: Locale;
  records: PeriodStatistics[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sortedRecords = props.records;

  useEffect(() => {
    if (!canvasRef.current || sortedRecords.length === 0) {
      return;
    }

    const canvas = canvasRef.current;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const createChart = () => {
      const foreground = getComputedStyle(canvas).color;
      const lineColor = colors.blue[500];
      const hasFat = sortedRecords.some((row) => row.body_fat !== null);
      const themeColors = {
        text: foreground,
        title: foreground,
        grid: `color-mix(in oklab, ${foreground} 9%, transparent)`,
      };
      return new Chart(canvas, {
        type: "line",
        data: {
          labels: sortedRecords.map((record) => record.date),
          datasets: [
            {
              borderColor: lineColor,
              backgroundColor: lineColor,
              pointHoverBackgroundColor: lineColor,
              pointHoverBorderColor: lineColor,
              pointStyle: "circle",
              data: sortedRecords.map((record) => record.weight),
              label:
                props.granularity === "daily"
                  ? t(props.locale, "form.weight")
                  : t(props.locale, "dashboard.average_weight"),
              spanGaps: true,
              yAxisID: "y",
            },
            ...(hasFat
              ? [
                  {
                    label: t(
                      props.locale,
                      props.granularity === "daily"
                        ? "form.body_fat"
                        : "dashboard.average_body_fat",
                    ),
                    data: sortedRecords.map((row) => row.body_fat),
                    borderColor: colors.yellow[500],
                    backgroundColor: colors.yellow[500],
                    yAxisID: "fat",
                    spanGaps: true,
                  },
                ]
              : []),
          ],
        },
        options: {
          interaction: {
            mode: "index",
            intersect: false,
          },
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: { color: themeColors.text, usePointStyle: true },
            },
            title: {
              color: themeColors.title,
              display: true,
              text: t(props.locale, "dashboard.trends_title"),
            },
          },
          scales: {
            fat: {
              display: hasFat,
              position: "right",
              grid: { drawOnChartArea: false },
              ticks: { color: foreground },
              title: {
                display: true,
                color: foreground,
                text: t(props.locale, "form.body_fat") + " (%)",
              },
            },
            x: {
              grid: { color: themeColors.grid },
              ticks: { color: themeColors.text },
            },
            y: {
              grid: { color: themeColors.grid },
              ticks: { color: themeColors.text },
              title: {
                color: themeColors.text,
                display: true,
                text: t(props.locale, "form.weight_kg"),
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
    system.addEventListener("change", updateTheme);

    return () => {
      system.removeEventListener("change", updateTheme);
      chart.destroy();
    };
  }, [props.granularity, props.locale, sortedRecords]);

  return (
    <div className="bg-foreground/3 grid min-w-0 gap-4 rounded p-4">
      {sortedRecords.length === 0 ? (
        <p className="text-foreground/50">{t(props.locale, "dashboard.no_chart_data")}</p>
      ) : (
        <div className="h-80 min-w-0">
          <canvas ref={canvasRef} />
        </div>
      )}
    </div>
  );
}
