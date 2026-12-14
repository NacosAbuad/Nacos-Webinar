import { login } from "@/lib/auth";
import { allow, clientIp, fail, sameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request blocked.", 403);
  const body = await request.json().catch(() => ({}));
  const ok =
    (await allow(`login:${clientIp(request)}`, 20, 15)) &&
    (await login(String(body.email ?? ""), String(body.password ?? "")));
  if (!ok) return fail("Sign in failed. Check your details, or wait 15 minutes if you've tried several times.", 401);
  return Response.json({ ok: true });
}
