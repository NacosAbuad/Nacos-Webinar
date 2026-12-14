import "server-only";
import crypto from "node:crypto";
import { config } from "./config";

const sign = (value: string) => crypto.createHmac("sha256", config.secret).update(value).digest("base64url");

export function downloadLink(materialId: number, expires: number) {
  const signature = sign(`${materialId}.${expires}`);
  return `${config.appUrl}/api/download?f=${materialId}&e=${expires}&s=${signature}`;
}

export function verifyLink(materialId: number, expires: number, signature: string) {
  const expected = Buffer.from(sign(`${materialId}.${expires}`));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return "invalid";
  return expires * 1000 < Date.now() ? "expired" : "ok";
}
