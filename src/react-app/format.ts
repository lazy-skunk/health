export function formatOptional(value: number | null, unit: string) {
  if (value == null) {
    return "—";
  }
  const suffix = unit ? ` ${unit}` : "";
  return `${value.toFixed(1)}${suffix}`;
}
