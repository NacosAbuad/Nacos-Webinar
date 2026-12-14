import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { config } from "./config";

export const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const localPath = (key: string) => path.resolve(config.dataDir, "files", path.basename(key));

/** Local development only. On Vercel the browser uploads straight to private Blob storage. */
export async function saveLocal(file: File) {
  if (config.onVercel) throw new Error("BLOB_READ_WRITE_TOKEN is not set");
  const key = crypto.randomUUID();
  await fsp.mkdir(path.dirname(localPath(key)), { recursive: true });
  await fsp.writeFile(localPath(key), Buffer.from(await file.arrayBuffer()));
  return key;
}

export async function readFile(key: string): Promise<ReadableStream | null> {
  if (useBlob()) {
    const { get } = await import("@vercel/blob");
    const result = await get(key, { access: "private" });
    return result?.stream ?? null;
  }
  if (!fs.existsSync(localPath(key))) return null;
  return Readable.toWeb(fs.createReadStream(localPath(key))) as ReadableStream;
}

export async function removeFile(key: string) {
  if (useBlob()) {
    const { del } = await import("@vercel/blob");
    await del(key);
  } else {
    await fsp.rm(localPath(key), { force: true });
  }
}
