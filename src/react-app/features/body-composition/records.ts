import { parseRecord, type BodyComposition } from "../../../shared/body-composition";
import { api } from "../../cloudflare";

export function loadRecords(userId: string, signal?: AbortSignal) {
  return api<BodyComposition[]>("records", {
    headers: { "X-Expected-User": userId },
    signal,
  });
}

export async function saveRecord(
  userId: string,
  record: BodyComposition,
  revision = record.revision ?? 0,
) {
  return api<BodyComposition>("records", {
    method: "PUT",
    body: JSON.stringify(parseRecord(record)),
    headers: { "X-Expected-User": userId, "If-Match": String(revision) },
  });
}

export async function deleteRecord(userId: string, date: string, revision: number) {
  await api(`records?${new URLSearchParams({ date })}`, {
    method: "DELETE",
    headers: { "X-Expected-User": userId, "If-Match": String(revision) },
  });
}
