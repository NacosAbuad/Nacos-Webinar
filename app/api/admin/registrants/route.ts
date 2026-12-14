import { adminRoute } from "@/lib/auth";
import { query } from "@/lib/db";

// Deletion requests (see the privacy note). Delivery rows for the person are removed with them.
export const DELETE = adminRoute(async (request) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  await query("DELETE FROM registrants WHERE id = $1", [id]);
  return Response.json({ ok: true });
});
