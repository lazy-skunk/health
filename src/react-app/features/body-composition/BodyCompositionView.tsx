import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type { User } from "../../../shared/auth";
import type { BodyComposition } from "../../../shared/body-composition";
import { ApiError } from "../../cloudflare";
import { t, type Locale } from "../../translations";
import { useToday } from "../../useToday";
import { defaultDuration, computeStatistics, type Granularity } from "./bodyComposition";
import { BodyCompositionDashboard } from "./BodyCompositionDashboard";
import { BodyCompositionForm } from "./BodyCompositionForm";
import { deleteRecord, loadRecords, saveRecord } from "./records";

// An omitted field still follows the loaded record. An empty string is an explicit edit.
type Draft = {
  date?: string;
  weight?: string;
  body_fat?: string;
  base?: { date: string; revision: number };
};
type Action = "saving" | "deleting" | "reloading" | null;
type Notice =
  | "body.load_failed"
  | "body.save_failed"
  | "body.delete_failed"
  | "records.conflict"
  | "body.deleted"
  | "flash.body_composition_saved";

export function BodyCompositionView({ user, locale }: { locale: Locale; user: User }) {
  const today = useToday();
  const [granularity, setGranularity] = useState<Granularity>("daily");
  const [duration, setDuration] = useState(defaultDuration.daily);
  const [history, setHistory] = useState<BodyComposition[] | "loading" | "failed">("loading");

  const loading = history === "loading";
  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    loadRecords(user.id, controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setHistory(rows);
      },
      () => {
        if (!controller.signal.aborted) setHistory("failed");
      },
    );
    return () => controller.abort();
  }, [loading, user.id]);

  const [draft, setDraft] = useState<Draft>({});
  const [action, setAction] = useState<Action>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const inputVersion = useRef(0);
  const date = draft.date ?? today;
  const record = Array.isArray(history) ? history.find((item) => item.date === date) : undefined;
  const revision = draft.base?.date === date ? draft.base.revision : (record?.revision ?? 0);
  const hasRecord = !!record || revision > 0;
  const form = {
    date,
    body_fat: draft.body_fat ?? record?.body_fat?.toString() ?? "",
    weight: draft.weight ?? record?.weight.toString() ?? "",
  };
  const success =
    notice === "flash.body_composition_saved" || notice === "body.deleted" ? notice : null;
  const error = (!success && notice) || (history === "failed" ? "body.load_failed" : null);

  const visibleRecords = useMemo(() => {
    if (!Array.isArray(history)) return [];
    return computeStatistics(history, granularity, today, duration);
  }, [history, granularity, duration, today]);

  function changeGranularity(next: Granularity) {
    if (next === granularity) return;
    setGranularity(next);
    setDuration(defaultDuration[next]);
  }

  function changeMeasurement(field: "weight" | "body_fat", value: string) {
    inputVersion.current++;
    setDraft({
      ...draft,
      [field]: value,
      base: { date, revision },
    });
    if (success) setNotice(null);
  }

  function changeDate(value: string) {
    inputVersion.current++;
    setDraft({ date: value === today ? undefined : value });
    setNotice(null);
  }

  async function reloadRecord() {
    const version = ++inputVersion.current;
    setAction("reloading");
    try {
      const rows = await loadRecords(user.id);
      setHistory(rows);
      if (version === inputVersion.current) {
        setDraft({ date: draft.date });
        setNotice(null);
      }
    } catch {
      if (version === inputVersion.current) setNotice("body.load_failed");
    } finally {
      setAction(null);
    }
  }

  async function write(kind: "saving" | "deleting") {
    if (action || !Array.isArray(history)) return;
    if (kind === "deleting") {
      if (!hasRecord || !window.confirm(date + " — " + t(locale, "body.confirm_delete"))) return;
    } else if (hasRecord && !window.confirm(t(locale, "body.confirm_overwrite"))) return;
    const version = ++inputVersion.current;
    setAction(kind);
    setNotice(null);
    try {
      const remaining = history.filter((row) => row.date !== date);
      if (kind === "deleting") {
        await deleteRecord(user.id, date, revision);
        setHistory(remaining);
      } else {
        const saved = await saveRecord(
          user.id,
          {
            date,
            weight: Number(form.weight),
            body_fat: form.body_fat === "" ? null : Number(form.body_fat),
          },
          revision,
        );
        setHistory([saved, ...remaining].sort((a, b) => b.date.localeCompare(a.date)));
      }
      if (version !== inputVersion.current) return;
      setDraft({ date: draft.date });
      setNotice(kind === "saving" ? "flash.body_composition_saved" : "body.deleted");
    } catch (error) {
      if (version !== inputVersion.current) return;
      if (error instanceof ApiError && error.status === 412) {
        setNotice("records.conflict");
      } else setNotice(kind === "saving" ? "body.save_failed" : "body.delete_failed");
    } finally {
      setAction(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void write("saving");
  }

  return (
    <div className="grid gap-6">
      <BodyCompositionForm
        locale={locale}
        today={today}
        form={form}
        hasRecord={hasRecord}
        action={Array.isArray(history) ? action : "reloading"}
        error={error}
        success={success}
        onDateChange={changeDate}
        onMeasurementChange={changeMeasurement}
        onSubmit={submit}
        onDelete={() => void write("deleting")}
        onRetryHistory={() => (history === "failed" ? setHistory("loading") : void reloadRecord())}
        onReloadRecord={reloadRecord}
      />
      <BodyCompositionDashboard
        duration={duration}
        granularity={granularity}
        isLoading={loading}
        locale={locale}
        records={visibleRecords}
        onDurationChange={setDuration}
        onGranularityChange={changeGranularity}
      />
    </div>
  );
}
