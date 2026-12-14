import "server-only";

const onVercel = Boolean(process.env.VERCEL);

function number(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  onVercel,
  // Where local development keeps its database, files and test emails.
  dataDir: process.env.DATA_DIR || ".data",
  maxFileMb: number("MAX_FILE_MB", 25),
  linkExpiryDays: number("LINK_EXPIRY_DAYS", 30),
  sessionMinutes: number("SESSION_MINUTES", 30),
  registerLimit: number("REGISTER_LIMIT_PER_10_MIN", 30),

  get appUrl() {
    const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const url = process.env.APP_URL || (vercel ? `https://${vercel}` : "");
    if (url) return url.replace(/\/$/, "");
    if (onVercel) throw new Error("APP_URL is not set");
    return "http://localhost:3000";
  },

  get secret() {
    if (process.env.APP_SECRET) return process.env.APP_SECRET;
    if (onVercel) throw new Error("APP_SECRET is not set");
    return "local-development-secret";
  },
};
