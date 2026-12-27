import { expect, it } from "vite-plus/test";

import { resolveDraft, replaceRecord, toRecord } from "./recordDraft";

const date = "2026-04-01";
const record = { date, weight: 60, body_fat: 20, revision: 3 };

it("keeps explicit clears and the original revision after a reload", () => {
  const { form, revision } = resolveDraft({ body_fat: "", base: { date, revision: 2 } }, date, [
    record,
  ]);
  expect(revision).toBe(2);
  expect(toRecord(form)).toEqual({ date, weight: 60, body_fat: null });
});

it("replaces a date once and keeps the newest record first", () => {
  const newer = { ...record, date: "2026-04-02" };
  const saved = { ...record, weight: 61 };
  expect(replaceRecord([newer, record], saved)).toEqual([newer, saved]);
});
