import "server-only";
import { query } from "./db";

// CSRF protection: state-changing requests must come from this site's own pages.
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function clientIp(request: Request) {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "local"
  );
}

export async function allow(bucket: string, limit: number, minutes: number) {
  await query("DELETE FROM rate_hits WHERE at < now() - interval '1 day'");
  await query("INSERT INTO rate_hits (bucket) VALUES ($1)", [bucket]);
  const [row] = await query<{ hits: number }>(
    "SELECT count(*)::int AS hits FROM rate_hits WHERE bucket = $1 AND at > now() - make_interval(mins => $2)",
    [bucket, minutes],
  );
  return row.hits <= limit;
}

export const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
