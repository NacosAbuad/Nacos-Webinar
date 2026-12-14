import { after } from "next/server";
import { adminRoute } from "@/lib/auth";
import { continueBroadcast, createBroadcast } from "@/lib/broadcast";
import { query } from "@/lib/db";
import { emailProvider } from "@/lib/email";
import { fail } from "@/lib/security";

export const maxDuration = 60;

export const POST = adminRoute(async (request, admin) => {
  const body = await request.json().catch(() => ({}));
  const subject = String(body.subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 150);
  const message = String(body.message ?? "").trim().slice(0, 2000);
  if (!subject) return fail("Add an email subject.");
  if (emailProvider() === "none") return fail("Email is not configured on the server yet.");

  const materials = await query<{ id: number }>("SELECT id FROM materials ORDER BY id");
  if (!materials.length) return fail("Upload at least one file first.");
  const [{ total }] = await query<{ total: number }>("SELECT count(*)::int AS total FROM registrants");
  if (!total) return fail("Nobody has registered yet.");
  const [previous] = await query("SELECT id FROM broadcasts LIMIT 1");
  if (previous && body.confirmResend !== true) return fail("Materials were already sent. Confirm to send again.", 409);

  let id: number;
  try {
    id = await createBroadcast({ subject, message, materialIds: materials.map((m) => m.id), sentBy: admin.email });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return fail("A send is already running.", 409);
    throw error;
  }
  after(() => continueBroadcast(id));
  return Response.json({ ok: true, recipients: total }, { status: 202 });
});
