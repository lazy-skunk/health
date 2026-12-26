import type { BodyComposition } from "../../../shared/body-composition";

export type Granularity = "daily" | "weekly" | "monthly" | "yearly";

export const defaultDuration: Record<Granularity, number> = {
  daily: 30,
  weekly: 12,
  monthly: 12,
  yearly: 5,
};

export type BodyFormState = {
  date: string;
  weight: string;
  body_fat: string;
};

export type PeriodStatistics = {
  date: string;
  end_date?: string;
  partial?: boolean;
  weight: number | null;
  body_fat: number | null;
  weight_change_rate: number | null;
};

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function round(value: number | null) {
  return value === null ? null : Math.round(value * 100) / 100;
}

function periodStart(date: string, unit: Granularity) {
  if (unit === "daily") return date;
  if (unit === "monthly") return date.slice(0, 7) + "-01";
  if (unit === "yearly") return date.slice(0, 4) + "-01-01";
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() - day.getUTCDay());
  return day.toISOString().slice(0, 10);
}

function shift(start: string, unit: Granularity, count: number) {
  const day = new Date(start);
  if (unit === "yearly") day.setUTCFullYear(day.getUTCFullYear() + count);
  else if (unit === "monthly") day.setUTCMonth(day.getUTCMonth() + count);
  else day.setUTCDate(day.getUTCDate() + count * (unit === "weekly" ? 7 : 1));
  return day.toISOString().slice(0, 10);
}

export function computeStatistics(
  records: BodyComposition[],
  unit: Granularity,
  today: string,
  duration = defaultDuration[unit],
): PeriodStatistics[] {
  const current = periodStart(today, unit);
  const comparisonStart = shift(current, unit, -duration);
  const groups = new Map<string, BodyComposition[]>();
  for (const record of records) {
    if (record.date > today) continue;
    if (record.date < comparisonStart) {
      if (!groups.has(comparisonStart)) groups.set(comparisonStart, []);
      continue;
    }
    const start = periodStart(record.date, unit);
    const rows = groups.get(start);
    if (rows) rows.push(record);
    else groups.set(start, [record]);
  }

  const starts = [...groups.keys()].sort();
  if (!starts.length) return [];
  const result: PeriodStatistics[] = [];
  let previous: number | null = null;
  for (let start = starts[0]; start <= starts[starts.length - 1]; start = shift(start, unit, 1)) {
    const rows = groups.get(start) ?? [];
    const weight = average(rows.map((row) => row.weight));
    if (start !== comparisonStart && (unit !== "daily" || rows.length)) {
      const period: PeriodStatistics = {
        date: start.slice(0, unit === "yearly" ? 4 : unit === "monthly" ? 7 : 10),
        weight: round(weight),
        body_fat: round(average(rows.map((row) => row.body_fat).filter((value) => value != null))),
        weight_change_rate:
          weight === null || previous === null
            ? null
            : round(((weight - previous) / previous) * 100),
      };
      if (unit === "weekly") period.end_date = shift(start, "daily", 6);
      if (unit === "weekly" || unit === "yearly") period.partial = start === current;
      result.push(period);
    }
    previous = weight;
  }
  return result;
}
