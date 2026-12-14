"use client";

import { upload } from "@vercel/blob/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { event } from "@/lib/event";
import { ACCEPT, contentType, fileProblem } from "@/lib/files";

type State = {
  registrants: { id: number; full_name: string; email: string; phone: string; created_at: string }[];
  materials: { id: number; file_name: string; size_bytes: number; uploaded_at: string; sent_at: string | null }[];
  broadcast: { id: number; started_at: string; finished_at: string | null; note: string | null } | null;
  deliveries: { id: number; status: "queued" | "sent" | "failed"; error: string | null; full_name: string; email: string }[];
  settings: { maxFileMb: number; linkExpiryDays: number; directUpload: boolean; email: string };
};

const size = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const when = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (response.status === 401) window.location.assign("/admin/login");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "Something went wrong.");
  return result;
}
const postJson = (url: string, body: unknown) =>
  api(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Upload through this server (local development), with progress. */
function sendFile(file: File, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/admin/materials");
    request.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100);
    request.onload = () => {
      if (request.status < 300) return resolve();
      let message = "Upload failed.";
      try {
        message = JSON.parse(request.responseText).error;
      } catch {}
      reject(new Error(message));
    };
    request.onerror = () => reject(new Error("Upload failed. Check your connection."));
    const form = new FormData();
    form.set("file", file);
    request.send(form);
  });
}

export function Dashboard({ email }: { email: string }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState(`Materials: ${event.title}`);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<{ name: string; percent: number } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const load = useCallback(
    () => api("/api/admin/state", { cache: "no-store" }).then(setState).catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const sending = Boolean(state?.broadcast && !state.broadcast.finished_at);
  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [sending, load]);

  async function run(action: () => Promise<unknown>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
    await load();
    setBusy(false);
  }

  const signOut = () =>
    run(async () => {
      await postJson("/api/admin/logout", {});
      window.location.assign("/admin/login");
    });

  async function uploadFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!state || !files.length) return;
    const problems: string[] = [];
    setError("");
    for (const file of files) {
      const problem = fileProblem(file.name, file.size, state.settings.maxFileMb);
      if (problem) {
        problems.push(problem);
        continue;
      }
      const report = (percent: number) => setProgress({ name: file.name, percent });
      report(0);
      try {
        if (state.settings.directUpload) {
          const blob = await upload(`materials/${file.name}`, file, {
            access: "private",
            handleUploadUrl: "/api/admin/upload",
            contentType: contentType(file.name),
            onUploadProgress: (e) => report(e.percentage),
          });
          await postJson("/api/admin/materials", { key: blob.pathname, name: file.name });
        } else {
          await sendFile(file, report);
        }
      } catch (e) {
        problems.push(`${file.name}: ${(e as Error).message}`);
      }
      await load();
    }
    setProgress(null);
    setError(problems.join(" "));
  }

  if (!state) {
    return (
      <div className="wrap page">
        <p role="status">{error || "Loading…"}</p>
      </div>
    );
  }

  const { registrants, materials, broadcast, deliveries, settings } = state;
  const term = search.trim().toLowerCase();
  const shown = registrants.filter((r) => `${r.full_name} ${r.email} ${r.phone}`.toLowerCase().includes(term));
  const count = (status: string) => deliveries.filter((d) => d.status === status).length;
  const canSend = materials.length > 0 && registrants.length > 0 && !sending && !busy && !progress;
  const people = `${registrants.length} ${registrants.length === 1 ? "person" : "people"}`;

  return (
    <div className="wrap admin">
      <div className="row">
        <div>
          <h1 style={{ fontSize: 32 }}>Webinar admin</h1>
          <p className="muted small">Signed in as {email}</p>
        </div>
        <button className="button secondary small" onClick={signOut}>Sign out</button>
      </div>

      {settings.email === "outbox" && (
        <p className="notice">Test mode: no email key is set, so messages are saved to <code>.data/outbox</code> and nothing is delivered.</p>
      )}
      {settings.email === "none" && <p className="notice">Email is not configured. Set an API key and EMAIL_FROM before sending.</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <section className="section" aria-labelledby="people">
        <div className="row">
          <h2 id="people">{registrants.length} registered</h2>
          <a className="button secondary small" href="/api/admin/export">Export CSV</a>
        </div>
        <input type="search" aria-label="Search registrants" placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        {shown.length ? (
          <div className="scroll" tabIndex={0}>
            <table>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Phone</th><th>Registered</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>{r.full_name}</td>
                    <td>{r.email}</td>
                    <td>{r.phone}</td>
                    <td>{when(r.created_at)}</td>
                    <td>
                      <button
                        className="link-button"
                        disabled={busy || sending}
                        onClick={() => {
                          if (confirm(`Delete ${r.full_name}'s record? This cannot be undone.`))
                            run(() => api(`/api/admin/registrants?id=${r.id}`, { method: "DELETE" }));
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{registrants.length ? "No matches." : "Nobody has registered yet."}</p>
        )}
      </section>

      <section className="section" aria-labelledby="files">
        <h2 id="files">Materials</h2>
        <p className="muted small">PDF, PPTX, DOCX, XLSX, ZIP or images, up to {settings.maxFileMb} MB each.</p>
        {materials.length > 0 && (
          <ul className="list">
            {materials.map((m) => (
              <li key={m.id}>
                <div>
                  {m.file_name}
                  <p className="muted small">{size(m.size_bytes)} · uploaded {when(m.uploaded_at)}{m.sent_at ? " · sent" : ""}</p>
                </div>
                <button
                  className="link-button"
                  disabled={busy || sending}
                  onClick={() => {
                    const question = m.sent_at
                      ? `${m.file_name} has already been emailed. Deleting it breaks the links in those emails. Delete anyway?`
                      : `Delete ${m.file_name}?`;
                    if (confirm(question)) run(() => api(`/api/admin/materials?id=${m.id}`, { method: "DELETE" }));
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <label htmlFor="upload">Add files</label>
          <input id="upload" type="file" multiple accept={ACCEPT} disabled={Boolean(progress)} onChange={(e) => uploadFiles(e.currentTarget)} />
        </div>
        {progress && (
          <div role="status">
            <p className="small">Uploading {progress.name}</p>
            <progress max={100} value={progress.percent} />
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="send">
        <h2 id="send">Send</h2>
        <div>
          <label htmlFor="subject">Email subject</label>
          <input id="subject" type="text" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div>
          <label htmlFor="message">Message (optional)</label>
          <textarea id="message" rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Thank you for joining us…" />
        </div>
        <div>
          <button
            className="button"
            disabled={!canSend || !subject.trim()}
            onClick={() => {
              setAgreed(false);
              dialog.current?.showModal();
            }}
          >
            {sending ? "Sending…" : broadcast ? "Send again" : "Send materials to all registrants"}
          </button>
          {!materials.length && <p className="hint">Upload at least one file to enable sending.</p>}
        </div>
      </section>

      {broadcast && (
        <section className="section" aria-labelledby="report">
          <div className="row">
            <h2 id="report">Send report</h2>
            {(broadcast.note || (!sending && count("failed") > 0)) && (
              <button className="button secondary small" disabled={busy} onClick={() => run(() => postJson("/api/admin/retry", {}))}>
                {broadcast.note ? "Resume now" : "Retry failed"}
              </button>
            )}
          </div>
          <p role="status">
            {count("sent")} sent, {count("failed")} failed, {count("queued")} queued.
            <span className="muted"> Started {when(broadcast.started_at)}{broadcast.finished_at ? `, finished ${when(broadcast.finished_at)}` : ""}.</span>
          </p>
          {broadcast.note && <p className="notice">Sending is paused and will try again in a few minutes. {broadcast.note}</p>}
          {sending && !broadcast.note && <p className="muted small">Keep this page open until the queue reaches zero.</p>}
          <div className="scroll" tabIndex={0}>
            <table>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Status</th><th>Reason</th></tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td>{d.full_name}</td>
                    <td>{d.email}</td>
                    <td className={d.status === "failed" ? "error" : undefined}>{d.status}</td>
                    <td className="wrap-text">{d.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <dialog ref={dialog} aria-labelledby="confirm-title">
        <div className="stack">
          <h2 id="confirm-title">Send to {people}?</h2>
          <p><span className="muted">Subject:</span> {subject}</p>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {materials.map((m) => <li key={m.id}>{m.file_name}</li>)}
          </ul>
          <p className="muted small">Each person gets a separate email with download links that work for {settings.linkExpiryDays} days.</p>
          {broadcast && (
            <label className="check">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>Materials were already sent. Email everyone again.</span>
            </label>
          )}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="button secondary" onClick={() => dialog.current?.close()}>Cancel</button>
            <button
              className="button"
              disabled={busy || Boolean(broadcast && !agreed)}
              onClick={() => {
                dialog.current?.close();
                run(() => postJson("/api/admin/send", { subject, message, confirmResend: agreed }));
              }}
            >
              Send
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
