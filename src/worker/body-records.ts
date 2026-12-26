import { parseRecord, type BodyComposition } from "../shared/body-composition";
import { validDate } from "../shared/date";
import { expectedRevision, latestLocalDate } from "./history";
import { json } from "./http";
import type { Env } from "./index";

export async function handleBodyRecords(request: Request, env: Env, owner: string) {
  const url = new URL(request.url);
  if (request.method === "DELETE") {
    const date = url.searchParams.get("date");
    let revision: number;
    try {
      if (!date || !validDate(date)) throw new Error();
      revision = expectedRevision(request);
      if (revision === 0) throw new Error();
    } catch {
      return json({ error: "Invalid record" }, 400);
    }
    const deleted = await env.DB.prepare(
      "DELETE FROM body_compositions WHERE user_id = ? AND date = ? AND revision = ? RETURNING date",
    )
      .bind(owner, date, revision)
      .first();
    return deleted ? json({ deleted: true }) : json({ error: "Record changed" }, 412);
  }
  if (request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT date, weight, body_fat, revision FROM body_compositions WHERE user_id = ? ORDER BY date DESC",
    )
      .bind(owner)
      .all<BodyComposition>();
    return json(results);
  }
  if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405);
  let record: BodyComposition;
  let revision: number;
  try {
    record = parseRecord(await request.json(), latestLocalDate());
    revision = expectedRevision(request);
  } catch {
    return json({ error: "Invalid record" }, 400);
  }
  try {
    const saved =
      await env.DB.prepare(`INSERT INTO body_compositions(user_id, date, weight, body_fat, revision)
      SELECT ?, ?, ?, ?, ? WHERE ? = 0 OR EXISTS(SELECT 1 FROM body_compositions WHERE user_id = ? AND date = ?)
      ON CONFLICT(user_id, date) DO UPDATE SET weight = excluded.weight, body_fat = excluded.body_fat, revision = excluded.revision
      RETURNING date, weight, body_fat, revision`)
        .bind(
          owner,
          record.date,
          record.weight,
          record.body_fat ?? null,
          revision + 1,
          revision,
          owner,
          record.date,
        )
        .first<BodyComposition>();
    return saved ? json(saved) : json({ error: "Record changed" }, 412);
  } catch (error) {
    const current = await env.DB.prepare(
      "SELECT date, weight, body_fat, revision FROM body_compositions WHERE user_id = ? AND date = ?",
    )
      .bind(owner, record.date)
      .first<BodyComposition>();
    if (current && current.weight === record.weight && current.body_fat === record.body_fat)
      return json(current);
    if ((current?.revision ?? 0) !== revision) return json({ error: "Record changed" }, 412);
    throw error;
  }
}
