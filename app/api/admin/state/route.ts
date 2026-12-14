import { after } from "next/server";
import { adminRoute } from "@/lib/auth";
import { continueBroadcast } from "@/lib/broadcast";
import { config } from "@/lib/config";
import { query } from "@/lib/db";
import { emailProvider } from "@/lib/email";
import { useBlob } from "@/lib/storage";

export const maxDuration = 60;

export const GET = adminRoute(async () => {
  const registrants = await query(
    "SELECT id, full_name, email, phone, created_at FROM registrants ORDER BY id DESC",
  );
  const materials = await query(
    "SELECT id, file_name, size_bytes, uploaded_at, sent_at FROM materials ORDER BY id",
  );
  const [broadcast] = await query(
    `SELECT id, subject, started_at, finished_at, recipient_count, note,
            (finished_at IS NULL AND (locked_until IS NULL OR locked_until < now())) AS stalled
     FROM broadcasts ORDER BY id DESC LIMIT 1`,
  );
  const deliveries = broadcast
    ? await query(
        `SELECT d.id, d.status, d.error, d.sent_at, r.full_name, r.email
         FROM deliveries d JOIN registrants r ON r.id = d.registrant_id
         WHERE d.broadcast_id = $1 ORDER BY (d.status = 'failed') DESC, d.id`,
        [broadcast.id],
      )
    : [];
  // If a send was interrupted (restart, timeout), having the dashboard open picks it up again.
  if (broadcast?.stalled) after(() => continueBroadcast(broadcast.id));

  return Response.json({
    registrants,
    materials,
    broadcast: broadcast ?? null,
    deliveries,
    settings: {
      maxFileMb: config.maxFileMb,
      linkExpiryDays: config.linkExpiryDays,
      directUpload: useBlob(),
      email: emailProvider(),
    },
  });
});
