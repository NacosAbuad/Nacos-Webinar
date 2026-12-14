import { adminRoute, logout } from "@/lib/auth";

export const POST = adminRoute(async () => {
  await logout();
  return Response.json({ ok: true });
});
