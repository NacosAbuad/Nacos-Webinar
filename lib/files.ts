export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

export const ACCEPT = Object.keys(FILE_TYPES).map((ext) => `.${ext}`).join(",");

export const contentType = (name: string) => FILE_TYPES[name.split(".").pop()?.toLowerCase() ?? ""];

export function fileProblem(name: string, size: number, maxMb: number) {
  if (!contentType(name)) return `${name}: only PDF, PPTX, DOCX, XLSX, ZIP and image files are allowed.`;
  if (size <= 0) return `${name}: the file is empty.`;
  if (size > maxMb * 1024 * 1024) return `${name}: larger than the ${maxMb} MB limit.`;
  return null;
}
