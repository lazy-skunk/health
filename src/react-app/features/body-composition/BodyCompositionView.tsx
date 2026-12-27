import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type { User } from "../../../shared/auth";
import type { BodyComposition } from "../../../shared/body-composition";
import { ApiError } from "../../cloudflare";
import { t, type Locale } from "../../translations";
import { useToday } from "../../useToday";
import { defaultDuration, computeStatistics, type Granularity } from "./bodyComposition";
import { BodyCompositionDashboard } from "./BodyCompositionDashboard";
import { BodyCompositionForm } from "./BodyCompositionForm";
import { type Draft, resolveDraft, toRecord, replaceRecord } from "./recordDraft";
import { deleteRecord, loadRecords, saveRecord } from "./records";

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
  const { form, revision, hasRecord } = resolveDraft(
    draft,
    today,
    Array.isArray(history) ? history : [],
  );
  const { date } = form;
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
      if (kind === "deleting") {
        await deleteRecord(user.id, date, revision);
        setHistory(history.filter((row) => row.date !== date));
      } else {
        const saved = await saveRecord(user.id, toRecord(form), revision);
        setHistory(replaceRecord(history, saved));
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
