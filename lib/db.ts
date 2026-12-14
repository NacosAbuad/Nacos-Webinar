import "server-only";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config";
import { schema } from "./schema.mjs";

type Row = Record<string, any>;
type Runner = (text: string, params: unknown[]) => Promise<Row[]>;

const store = globalThis as unknown as { dbRunner?: Promise<Runner> };

async function connect(): Promise<Runner> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 5 });
    pool.on("error", (error) => console.error("Database pool error", error.message));
    await pool.query(schema);
    return async (text, params) => (await pool.query(text, params)).rows;
  }
  if (config.onVercel) throw new Error("DATABASE_URL is not set");

  // Local development without a Postgres server: an embedded database in .data/
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.resolve(config.dataDir, "db");
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.exec(schema);
  return async (text, params) => (await db.query<Row>(text, params)).rows;
}

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  store.dbRunner ??= connect().catch((error) => {
    store.dbRunner = undefined;
    throw error;
  });
  return (await store.dbRunner)(text, params) as Promise<T[]>;
}
