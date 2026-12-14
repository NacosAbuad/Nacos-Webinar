import { after } from "next/server";
import { adminRoute } from "@/lib/auth";
import { continueBroadcast } from "@/lib/broadcast";
import { query } from "@/lib/db";
import { fail } from "@/lib/security";

export const maxDuration = 60;

export const POST = adminRoute(async () => {
  const [latest] = await query("SELECT id, finished_at, note FROM broadcasts ORDER BY id DESC LIMIT 1");
  if (!latest) return fail("Nothing has been sent yet.");

  if (latest.finished_at) {
    // Only failed rows go back in the queue, so nobody who got the email gets it twice.
    const retried = await query(
      "UPDATE deliveries SET status = 'queued', error = NULL WHERE broadcast_id = $1 AND status = 'failed' RETURNING id",
      [latest.id],
    );
    if (!retried.length) return fail("There are no failed emails to retry.");
    await query("UPDATE broadcasts SET finished_at = NULL, locked_until = NULL, note = NULL WHERE id = $1", [latest.id]);
  } else if (latest.note) {
    await query("UPDATE broadcasts SET locked_until = NULL, note = NULL WHERE id = $1", [latest.id]);
  }
  after(() => continueBroadcast(latest.id));
  return Response.json({ ok: true }, { status: 202 });
});
