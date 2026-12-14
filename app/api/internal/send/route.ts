import crypto from "node:crypto";
import { after } from "next/server";
import { continueBroadcast } from "@/lib/broadcast";
import { config } from "@/lib/config";
import { fail } from "@/lib/security";

export const maxDuration = 60;

const digest = (value: string) => crypto.createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const given = request.headers.get("authorization") ?? "";
  if (!crypto.timingSafeEqual(digest(given), digest(`Bearer ${config.secret}`))) return fail("Not allowed.", 401);
  const { id } = await request.json();
  after(() => continueBroadcast(Number(id)));
  return Response.json({ ok: true });
}
