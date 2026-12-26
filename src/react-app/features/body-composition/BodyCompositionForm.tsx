import type { FormEventHandler } from "react";

import { TextInput } from "../../FormControls";
import { t, type Locale } from "../../translations";
import type { BodyFormState } from "./bodyComposition";

export function BodyCompositionForm({
  locale,
  today,
  form,
  hasRecord,
  action,
  error,
  success,
  onDateChange,
  onMeasurementChange,
  onSubmit,
  onDelete,
  onRetryHistory,
  onReloadRecord,
}: {
  locale: Locale;
  today: string;
  form: BodyFormState;
  hasRecord: boolean;
  action: "saving" | "deleting" | "reloading" | null;
  error: string | null;
  success: string | null;
  onDateChange: (date: string) => void;
  onMeasurementChange: (field: "weight" | "body_fat", value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onDelete: () => void;
  onRetryHistory: () => void;
  onReloadRecord: () => void;
}) {
  const busy = action !== null;
  return (
    <form className="bg-foreground/3 grid gap-4 self-start rounded p-4" onSubmit={onSubmit}>
      <h2 className="font-semibold">{t(locale, "body.record")}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextInput
          label={t(locale, "form.date")}
          type="date"
          step="1"
          max={today}
          value={form.date}
          onChange={onDateChange}
        />
        <TextInput
          label={t(locale, "form.weight_kg")}
          max="300"
          min="0.1"
          step="0.1"
          type="number"
          value={form.weight}
          onChange={(value) => onMeasurementChange("weight", value)}
        />
        <TextInput
          label={t(locale, "form.body_fat_percent")}
          type="number"
          required={false}
          min="0.1"
          max="99.9"
          value={form.body_fat}
          onChange={(value) => onMeasurementChange("body_fat", value)}
        />
      </div>
      <div className="flex items-center gap-3">
        <button
          className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer justify-self-start rounded bg-green-100 px-4 py-2 text-green-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-green-900 dark:text-green-100"
          disabled={busy}
          type="submit"
        >
          {action === "saving" ? t(locale, "form.saving") : t(locale, "form.submit")}
        </button>
        <button
          type="button"
          disabled={busy || !hasRecord}
          onClick={onDelete}
          className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer justify-self-start rounded bg-red-100 px-4 py-2 text-red-900 disabled:cursor-not-allowed dark:bg-red-900 dark:text-red-100"
        >
          {action === "deleting" ? t(locale, "body.deleting") : t(locale, "form.remove")}
        </button>
      </div>
      <div role="alert" className="empty:absolute">
        {error && (
          <p className="text-red-500 motion-safe:transition-opacity motion-safe:starting:opacity-0">
            {t(locale, error)}
          </p>
        )}
      </div>
      {error === "body.load_failed" && (
        <button
          type="button"
          className="bg-foreground/3 disabled:text-foreground/50 cursor-pointer justify-self-start rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
          onClick={onRetryHistory}
        >
          {t(locale, "records.reload")}
        </button>
      )}
      {error === "records.conflict" && (
        <button
          type="button"
          className="bg-foreground/3 disabled:text-foreground/50 cursor-pointer justify-self-start rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
          disabled={busy}
          onClick={onReloadRecord}
        >
          {t(locale, "records.reload_latest")}
        </button>
      )}
      <div role="status" className="empty:absolute">
        {success && (
          <p className="text-green-500 motion-safe:transition-opacity motion-safe:starting:opacity-0">
            {t(locale, success)}
          </p>
        )}
      </div>
    </form>
  );
}
