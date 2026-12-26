import { formatLocalDate, validDate } from "./date";

export type BodyComposition = {
  revision?: number;
  date: string;
  weight: number;
  body_fat?: number | null;
};

export function parseRecord(value: unknown, today = formatLocalDate(new Date())): BodyComposition {
  if (
    !value ||
    typeof value !== "object" ||
    !("date" in value) ||
    !("weight" in value) ||
    !validDate(value.date) ||
    value.date > today ||
    typeof value.weight !== "number" ||
    !Number.isFinite(value.weight) ||
    value.weight < 0.1 ||
    value.weight > 300
  ) {
    throw new Error("Invalid body composition record.");
  }
  const body_fat = "body_fat" in value ? value.body_fat : null;
  if (
    body_fat !== null &&
    (typeof body_fat !== "number" ||
      !Number.isFinite(body_fat) ||
      body_fat < 0.1 ||
      body_fat > 99.9)
  )
    throw new Error("Invalid body fat percentage.");
  return { date: value.date, weight: value.weight, body_fat };
}
