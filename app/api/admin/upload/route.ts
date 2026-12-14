import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { currentAdmin } from "@/lib/auth";
import { config } from "@/lib/config";
import { FILE_TYPES } from "@/lib/files";
import { fail, sameOrigin } from "@/lib/security";

// Issues a short-lived token so the browser can upload straight to private storage.
export async function POST(request: Request) {
  if (!sameOrigin(request) || !(await currentAdmin())) return fail("Sign in again.", 401);
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith("materials/")) throw new Error("Invalid upload path");
        return {
          allowedContentTypes: [...new Set(Object.values(FILE_TYPES))],
          maximumSizeInBytes: config.maxFileMb * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Upload failed.");
  }
}
