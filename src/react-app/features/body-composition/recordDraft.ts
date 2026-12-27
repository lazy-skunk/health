import type { BodyComposition } from "../../../shared/body-composition";
import type { BodyFormState } from "./bodyComposition";

export type Draft = {
  date?: string;
  weight?: string;
  body_fat?: string;
  base?: { date: string; revision: number };
};

export function resolveDraft(draft: Draft, today: string, history: readonly BodyComposition[]) {
  const date = draft.date ?? today;
  const record = history.find((item) => item.date === date);
  const revision = draft.base?.date === date ? draft.base.revision : (record?.revision ?? 0);
  const hasRecord = !!record || revision > 0;
  const form = {
    date,
    body_fat: draft.body_fat ?? record?.body_fat?.toString() ?? "",
    weight: draft.weight ?? record?.weight.toString() ?? "",
  };

  return { form, revision, hasRecord };
}

export function toRecord(form: BodyFormState): BodyComposition {
  return {
    date: form.date,
    weight: Number(form.weight),
    body_fat: form.body_fat === "" ? null : Number(form.body_fat),
  };
}

export function replaceRecord(history: readonly BodyComposition[], saved: BodyComposition) {
  return [saved, ...history.filter((row) => row.date !== saved.date)].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}
