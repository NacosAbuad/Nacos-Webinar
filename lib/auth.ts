import "server-only";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { config } from "./config";
import { query } from "./db";
import { fail, sameOrigin } from "./security";

const COOKIE = "admin_session";
const DUMMY_HASH = bcrypt.hashSync("no-such-account", 12);
const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export async function login(email: string, password: string) {
  // Count the attempt before checking it, so parallel guesses cannot slip past the lock.
  const [admin] = await query<{ id: number; password_hash: string; failed_attempts: number }>(
    `UPDATE admins SET failed_attempts = failed_attempts + 1
     WHERE email = $1 AND (locked_until IS NULL OR locked_until < now())
     RETURNING id, password_hash, failed_attempts`,
    [email.trim().toLowerCase()],
  );
  const matches = await bcrypt.compare(password, admin?.password_hash ?? DUMMY_HASH);

  if (!admin || !matches || admin.failed_attempts > 5) {
    if (admin && admin.failed_attempts >= 5) {
      await query(
        "UPDATE admins SET locked_until = now() + interval '15 minutes', failed_attempts = 0 WHERE id = $1",
        [admin.id],
      );
    }
    return false;
  }

  const token = crypto.randomBytes(32).toString("base64url");
  await query("UPDATE admins SET failed_attempts = 0, locked_until = NULL WHERE id = $1", [admin.id]);
  await query("DELETE FROM sessions WHERE expires_at < now()");
  await query(
    "INSERT INTO sessions (token_hash, admin_id, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))",
    [hash(token), admin.id, config.sessionMinutes],
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: config.onVercel,
    path: "/",
  });
  return true;
}

export async function currentAdmin() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  // Every authenticated request pushes the inactivity timeout forward.
  const [admin] = await query<{ email: string }>(
    `UPDATE sessions s SET expires_at = now() + make_interval(mins => $2)
     FROM admins a
     WHERE s.token_hash = $1 AND s.expires_at > now() AND a.id = s.admin_id
     RETURNING a.email`,
    [hash(token), config.sessionMinutes],
  );
  return admin ?? null;
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hash(token)]);
  jar.delete(COOKIE);
}

/** Wraps an admin API route: requires a session, and a same-origin request for anything but GET. */
export function adminRoute(handler: (request: Request, admin: { email: string }) => Promise<Response>) {
  return async (request: Request) => {
    if (request.method !== "GET" && !sameOrigin(request)) return fail("Request blocked.", 403);
    const admin = await currentAdmin();
    if (!admin) return fail("Your session has ended. Sign in again.", 401);
    return handler(request, admin);
  };
}
