import { query } from "@/lib/db";
import { contentType } from "@/lib/files";
import { verifyLink } from "@/lib/links";
import { readFile } from "@/lib/storage";

export const maxDuration = 60;

const message = (text: string, status: number) =>
  new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = Number(params.get("f"));
  const check = verifyLink(id, Number(params.get("e")), params.get("s") ?? "");
  if (check === "expired") return message("This download link has expired. Ask the organizers for a new one.", 410);
  if (check !== "ok") return message("This download link is not valid.", 403);

  const [file] = await query("SELECT file_name, storage_key FROM materials WHERE id = $1", [id]);
  const stream = file && (await readFile(file.storage_key));
  if (!stream) return message("This file is no longer available.", 404);

  const ascii = file.file_name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new Response(stream, {
    headers: {
      "content-type": contentType(file.file_name) ?? "application/octet-stream",
      "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.file_name)}`,
      "cache-control": "private, no-store",
    },
  });
}
