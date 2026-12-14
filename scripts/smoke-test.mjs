// End-to-end check of the main flows. Run `npm run build` first, then `npm test`.
// Uses a temporary data folder and a fake email provider: nothing real is sent.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const PORT = 3217;
const BASE = `http://localhost:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), "webinar-test-"));

// Fake email provider: rejects any address containing "bounce" until told otherwise.
const inbox = [];
let rejecting = true;
const mail = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    const message = JSON.parse(body);
    if (rejecting && message.to[0].email.includes("bounce")) return res.writeHead(400).end("mailbox unavailable");
    inbox.push(message);
    res.writeHead(201).end("{}");
  });
});
await new Promise((resolve) => mail.listen(PORT + 1, resolve));

const env = {
  ...process.env,
  DATA_DIR: data,
  DATABASE_URL: "",
  BLOB_READ_WRITE_TOKEN: "",
  RESEND_API_KEY: "",
  VERCEL: "",
  APP_URL: BASE,
  APP_SECRET: "test-secret",
  BREVO_API_KEY: "test-key",
  BREVO_API_URL: `http://localhost:${PORT + 1}`,
  EMAIL_FROM: "webinar@example.com",
  REGISTER_LIMIT_PER_10_MIN: "10",
};

const password = "correct-horse-battery";
execFileSync(process.execPath, ["scripts/create-admin.mjs", "admin@example.com"], {
  env: { ...env, ADMIN_PASSWORD: password },
});

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env });
let log = "";
server.stdout.on("data", (chunk) => (log += chunk));
server.stderr.on("data", (chunk) => (log += chunk));

let cookie = "";
const call = (url, { json, headers, ...init } = {}) =>
  fetch(BASE + url, {
    redirect: "manual",
    ...init,
    method: init.method ?? (json || init.body ? "POST" : "GET"),
    headers: { origin: BASE, cookie, ...(json && { "content-type": "application/json" }), ...headers },
    body: json ? JSON.stringify(json) : init.body,
  });
const state = async () => (await call("/api/admin/state")).json();
const wait = async (check) => {
  for (let i = 0; i < 100; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Timed out waiting");
};
const finished = () => wait(async () => {
  const s = await state();
  return s.broadcast?.finished_at && s;
});

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log("ok  ", name);
}

const person = { fullName: "Ada Obi", email: "Ada@Example.com", phone: "+234 801 234 5678", consent: true };

try {
  await wait(() => fetch(BASE).then((r) => r.ok).catch(() => false));

  await test("pages load", async () => {
    for (const url of ["/", "/thanks", "/privacy", "/admin/login"]) assert.equal((await call(url)).status, 200, url);
  });
  await test("admin is closed without a login", async () => {
    assert.equal((await call("/admin")).status, 307);
    for (const url of ["/api/admin/state", "/api/admin/export"]) assert.equal((await call(url)).status, 401, url);
    assert.equal((await call("/api/admin/send", { json: { subject: "x" } })).status, 401);
  });
  await test("register, then reject the duplicate regardless of capitals", async () => {
    assert.equal((await call("/api/register", { json: person })).status, 201);
    const again = await call("/api/register", { json: { ...person, email: "ada@example.com" } });
    assert.equal(again.status, 409);
    assert.match((await again.json()).error, /already registered/);
  });
  await test("bad input and other sites are rejected; bots are ignored", async () => {
    const bad = await call("/api/register", { json: { fullName: "A", email: "nope", phone: "08012345678" } });
    assert.equal(bad.status, 422);
    assert.deepEqual(Object.keys((await bad.json()).errors).sort(), ["consent", "email", "fullName", "phone"]);
    const foreign = await call("/api/register", { json: person, headers: { origin: "https://evil.example" } });
    assert.equal(foreign.status, 403);
    assert.equal((await call("/api/register", { json: { ...person, email: "bot@x.com", company_url: "spam" } })).status, 200);
    assert.equal((await call("/api/register", { json: { ...person, email: "bounce@example.com", fullName: "=cmd" } })).status, 201);
  });
  await test("wrong password is refused, right one signs in", async () => {
    assert.equal((await call("/api/admin/login", { json: { email: "admin@example.com", password: "wrong" } })).status, 401);
    const response = await call("/api/admin/login", { json: { email: "admin@example.com", password } });
    assert.equal(response.status, 200);
    cookie = response.headers.get("set-cookie").split(";")[0];
    assert.equal((await state()).registrants.length, 2);
  });
  const file = (name, bytes) => {
    const form = new FormData();
    form.set("file", new File([bytes], name));
    return call("/api/admin/materials", { body: form });
  };
  await test("upload accepts allowed files and rejects the rest", async () => {
    assert.equal((await file("slides.pdf", "PDF-CONTENT")).status, 201);
    assert.equal((await file("virus.exe", "MZ")).status, 400);
    assert.equal((await file("huge.zip", new Uint8Array(26 * 1024 * 1024))).status, 400);
    assert.equal((await state()).materials.length, 1);
  });
  let link;
  await test("send records sent and failed, with working links", async () => {
    inbox.length = 0;
    const response = await call("/api/admin/send", { json: { subject: "Materials", message: "Thank you" } });
    assert.equal(response.status, 202);
    const s = await finished();
    assert.deepEqual(s.deliveries.map((d) => d.status).sort(), ["failed", "sent"]);
    assert.match(s.deliveries.find((d) => d.status === "failed").error, /mailbox unavailable/);
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].to.length, 1);
    link = inbox[0].textContent.match(/http\S+\/api\/download\S+/)[0].slice(BASE.length);
    const download = await fetch(BASE + link);
    assert.equal(await download.text(), "PDF-CONTENT");
    assert.match(download.headers.get("content-disposition"), /attachment; filename="slides.pdf"/);
    assert.equal((await fetch(BASE + link.replace(/e=\d+/, "e=9999999999"))).status, 403);
  });
  await test("retry reaches only the failed person", async () => {
    rejecting = false;
    inbox.length = 0;
    assert.equal((await call("/api/admin/retry", { json: {} })).status, 202);
    const s = await wait(async () => {
      const now = await state();
      return now.broadcast.finished_at && now.deliveries.every((d) => d.status === "sent") && now;
    });
    assert.equal(s.deliveries.length, 2);
    assert.deepEqual(inbox.map((m) => m.to[0].email), ["bounce@example.com"]);
  });
  await test("sending again needs confirmation", async () => {
    assert.equal((await call("/api/admin/send", { json: { subject: "Materials" } })).status, 409);
    inbox.length = 0;
    assert.equal((await call("/api/admin/send", { json: { subject: "Materials", confirmResend: true } })).status, 202);
    await finished();
    assert.equal(inbox.length, 2);
  });
  await test("CSV export neutralises formulas", async () => {
    const csv = await (await call("/api/admin/export")).text();
    assert.match(csv, /"'=cmd","bounce@example.com","\+2348012345678"/);
  });
  await test("deleting a file and a person works", async () => {
    let s = await state();
    await call(`/api/admin/materials?id=${s.materials[0].id}`, { method: "DELETE" });
    assert.equal((await fetch(BASE + link)).status, 404);
    await call(`/api/admin/registrants?id=${s.registrants[0].id}`, { method: "DELETE" });
    s = await state();
    assert.equal(s.registrants.length, 1);
    assert.equal(s.deliveries.length, 1);
  });
  await test("sign out ends the session", async () => {
    await call("/api/admin/logout", { json: {} });
    assert.equal((await call("/api/admin/state")).status, 401);
    cookie = "";
  });
  await test("five wrong passwords lock the account", async () => {
    const attempt = (value) => call("/api/admin/login", { json: { email: "admin@example.com", password: value } });
    for (let i = 0; i < 5; i++) assert.equal((await attempt("wrong")).status, 401);
    assert.equal((await attempt(password)).status, 401);
  });
  await test("sign-ups are rate limited per network", async () => {
    let status;
    for (let i = 0; i < 12; i++) status = (await call("/api/register", { json: { ...person, email: `p${i}@example.com` } })).status;
    assert.equal(status, 429);
  });
  console.log(`\n${passed} checks passed`);
} catch (error) {
  console.error(error);
  console.error(log.slice(-3000));
  process.exitCode = 1;
} finally {
  server.kill();
  mail.close();
  await new Promise((resolve) => server.once("exit", resolve));
  fs.rmSync(data, { recursive: true, force: true });
}
