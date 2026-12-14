import "server-only";
import { config } from "./config";
import { query } from "./db";
import { materialsEmail, sendEmail, SendError } from "./email";
import { downloadLink } from "./links";

const BATCH = 10;
const PAUSE_MS = 1000;
const BUDGET_MS = 45_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function createBroadcast(input: { subject: string; message: string; materialIds: number[]; sentBy: string }) {
  // One statement, so the batch and its recipient rows are created together or not at all.
  // The unique index on unfinished broadcasts rejects a second press while one is running.
  const [row] = await query<{ id: number }>(
    `WITH b AS (
       INSERT INTO broadcasts (subject, message, material_ids, sent_by, recipient_count)
       SELECT $1, $2, $3::int[], $4, count(*)::int FROM registrants
       RETURNING id
     ), d AS (
       INSERT INTO deliveries (broadcast_id, registrant_id)
       SELECT b.id, r.id FROM b CROSS JOIN registrants r
     )
     SELECT id FROM b`,
    [input.subject, input.message, input.materialIds, input.sentBy],
  );
  await query("UPDATE materials SET sent_at = now() WHERE id = ANY($1::int[])", [input.materialIds]);
  return row.id;
}

/** Sends queued messages until done or out of time. Returns true if another run should follow. */
export async function runBroadcast(id: number): Promise<boolean> {
  const [broadcast] = await query(
    `UPDATE broadcasts SET locked_until = now() + interval '90 seconds', note = NULL
     WHERE id = $1 AND finished_at IS NULL AND (locked_until IS NULL OR locked_until < now())
     RETURNING subject, message, material_ids, started_at`,
    [id],
  );
  if (!broadcast) return false;

  const materials = await query<{ id: number; file_name: string }>(
    "SELECT id, file_name FROM materials WHERE id = ANY($1::int[]) ORDER BY id",
    [broadcast.material_ids],
  );
  const pause = (note: string) =>
    query("UPDATE broadcasts SET note = $2, locked_until = now() + interval '5 minutes' WHERE id = $1", [id, note]);
  if (!materials.length) {
    await query(
      "UPDATE deliveries SET status = 'failed', error = 'The files were deleted' WHERE broadcast_id = $1 AND status = 'queued'",
      [id],
    );
  }

  const expires = Math.floor(Date.now() / 1000) + config.linkExpiryDays * 86400;
  const files = materials.map((m) => ({ name: m.file_name, url: downloadLink(m.id, expires) }));
  const started = Date.now();

  while (Date.now() - started < BUDGET_MS) {
    const batch = await query<{ id: number; email: string; full_name: string }>(
      `SELECT d.id, r.email, r.full_name FROM deliveries d JOIN registrants r ON r.id = d.registrant_id
       WHERE d.broadcast_id = $1 AND d.status = 'queued' ORDER BY d.id LIMIT $2`,
      [id, BATCH],
    );
    if (!batch.length) {
      await query("UPDATE broadcasts SET finished_at = now(), locked_until = NULL WHERE id = $1", [id]);
      return false;
    }
    for (const person of batch) {
      try {
        await sendEmail(
          materialsEmail({
            to: person.email,
            name: person.full_name,
            subject: broadcast.subject,
            message: broadcast.message,
            files,
          }),
        );
        await query("UPDATE deliveries SET status = 'sent', sent_at = now(), error = NULL WHERE id = $1", [person.id]);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Unknown error";
        if (error instanceof SendError && error.pause) {
          await pause(reason);
          return false;
        }
        await query("UPDATE deliveries SET status = 'failed', error = $2 WHERE id = $1", [person.id, reason]);
      }
      await query("UPDATE broadcasts SET locked_until = now() + interval '90 seconds' WHERE id = $1", [id]);
    }
    await sleep(PAUSE_MS);
  }

  await query("UPDATE broadcasts SET locked_until = NULL WHERE id = $1", [id]);
  return true;
}

/** Runs one stretch of sending, then asks a fresh server invocation to continue. */
export async function continueBroadcast(id: number) {
  if (!(await runBroadcast(id))) return;
  await fetch(`${config.appUrl}/api/internal/send`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.secret}` },
    body: JSON.stringify({ id }),
  }).catch((error) => console.error("Could not continue the send", error.message));
}
