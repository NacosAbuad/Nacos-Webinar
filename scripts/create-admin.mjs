// Usage: npm run create-admin -- you@example.com
// Creates the admin, or resets the password if the email already exists.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import bcrypt from "bcryptjs";
import { schema } from "../lib/schema.mjs";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const email = (process.argv[2] ?? (await rl.question("Admin email: "))).trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || (await rl.question("Password (12+ characters, shown as you type): "));
rl.close();

if (!email.includes("@")) throw new Error("Enter a valid email address.");
if (password.length < 12) throw new Error("Use at least 12 characters.");

const sql = `INSERT INTO admins (email, password_hash) VALUES ($1, $2)
  ON CONFLICT (email) DO UPDATE SET password_hash = $2, failed_attempts = 0, locked_until = NULL`;
const values = [email, await bcrypt.hash(password, 12)];

if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(schema);
  await client.query(sql, values);
  await client.end();
} else {
  console.log("No DATABASE_URL: using the local database. Stop `npm run dev` first.");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.resolve(process.env.DATA_DIR || ".data", "db");
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.exec(schema);
  await db.query(sql, values);
  await db.close();
}
console.log(`Admin ready: ${email}`);
