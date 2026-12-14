import { adminRoute } from "@/lib/auth";
import { config } from "@/lib/config";
import { query } from "@/lib/db";
import { fileProblem } from "@/lib/files";
import { fail } from "@/lib/security";
import { removeFile, saveLocal, useBlob } from "@/lib/storage";

async function record(name: string, key: string, size: number) {
  await query("INSERT INTO materials (file_name, storage_key, size_bytes) VALUES ($1, $2, $3)", [name, key, size]);
  return Response.json({ ok: true }, { status: 201 });
}

export const POST = adminRoute(async (request) => {
  if (useBlob()) {
    // The file is already in Blob storage; check what actually arrived before listing it.
    const { key, name } = await request.json();
    if (typeof key !== "string" || !key.startsWith("materials/")) return fail("Invalid file.");
    const { head } = await import("@vercel/blob");
    const blob = await head(key);
    const problem = fileProblem(String(name), blob.size, config.maxFileMb);
    if (problem) {
      await removeFile(key);
      return fail(problem);
    }
    return record(String(name).slice(0, 200), blob.pathname, blob.size);
  }

  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return fail("Choose a file.");
  const problem = fileProblem(file.name, file.size, config.maxFileMb);
  if (problem) return fail(problem);
  return record(file.name.slice(0, 200), await saveLocal(file), file.size);
});

export const DELETE = adminRoute(async (request) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  const [running] = await query("SELECT id FROM broadcasts WHERE finished_at IS NULL");
  if (running) return fail("Wait for the current send to finish before deleting files.", 409);
  const [file] = await query("DELETE FROM materials WHERE id = $1 RETURNING storage_key", [id]);
  if (file) await removeFile(file.storage_key);
  return Response.json({ ok: true });
});
