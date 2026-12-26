import { useState } from "react";

import { formatOptional } from "../../format";
import { t } from "../../translations";
import type { Locale } from "../../translations";
import { type Granularity, type PeriodStatistics } from "./bodyComposition";

const pageSize = 10;
const cell = "p-2 text-left";

export function BodyRecordsTable({
  records,
  granularity,
  locale,
}: {
  records: PeriodStatistics[];
  granularity: Granularity;
  locale: Locale;
}) {
  const [page, setPage] = useState(0);
  const sorted = [...records].reverse();
  const currentPage = Math.min(page, Math.max(0, Math.ceil(sorted.length / pageSize) - 1));
  const start = currentPage * pageSize;
  const daily = granularity === "daily";
  const weekly = granularity === "weekly";
  const yearly = granularity === "yearly";
  const title = t(
    locale,
    daily
      ? "dashboard.daily_records"
      : weekly
        ? "dashboard.weekly_statistics"
        : yearly
          ? "dashboard.yearly_statistics"
          : "dashboard.monthly_statistics",
  );
  const headers = [
    t(
      locale,
      daily
        ? "form.date"
        : weekly
          ? "dashboard.week"
          : yearly
            ? "dashboard.year"
            : "dashboard.month",
    ),
    t(locale, daily ? "form.weight" : "dashboard.average_weight"),
    t(locale, `dashboard.${granularity}_rate`),
    t(locale, daily ? "form.body_fat" : "dashboard.average_body_fat"),
  ];
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(date + "T00:00:00Z"));
  const signed = (value: number | null) =>
    value === null ? "—" : (value > 0 ? "+" : "") + value.toFixed(2) + " %";
  return (
    <section className="grid min-w-0 gap-4">
      <h2 className="font-semibold">{title}</h2>
      <div className="overflow-x-auto rounded">
        <table className="bg-foreground/3 w-full min-w-xl border-collapse">
          <caption className="sr-only">{title}</caption>
          <thead className="bg-foreground/3">
            <tr>
              {headers.map((header) => (
                <th key={header} scope="col" className={`font-semibold ${cell} `}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr className="even:bg-foreground/3 hover:bg-foreground/6 motion-safe:transition-colors">
                <td colSpan={headers.length} className={cell}>
                  {t(locale, "dashboard.no_records")}
                </td>
              </tr>
            ) : (
              sorted.slice(start, start + pageSize).map((record) => {
                return (
                  <tr
                    key={record.date}
                    className="even:bg-foreground/3 hover:bg-foreground/6 motion-safe:transition-colors"
                  >
                    <td className={cell}>
                      {record.end_date ? (
                        <span className="whitespace-nowrap">
                          {formatDate(record.date)} – {formatDate(record.end_date)}
                        </span>
                      ) : (
                        record.date
                      )}
                      {record.partial && (
                        <span className="text-foreground/50 block">
                          {t(locale, "dashboard.partial")}
                        </span>
                      )}
                    </td>
                    <td className={cell}>{formatOptional(record.weight, "kg")}</td>
                    <td className={cell}>{signed(record.weight_change_rate)}</td>
                    <td className={cell}>{formatOptional(record.body_fat, "%")}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {sorted.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p role="status" className="text-foreground/50">
            {t(locale, "dashboard.range")
              .replace("{total}", String(sorted.length))
              .replace("{start}", String(start + 1))
              .replace("{end}", String(Math.min(start + pageSize, sorted.length)))}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="bg-foreground/3 disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              {t(locale, "pagination.previous")}
            </button>
            <button
              type="button"
              className="bg-foreground/3 disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
              disabled={start + pageSize >= sorted.length}
              onClick={() => setPage(currentPage + 1)}
            >
              {t(locale, "pagination.next")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
