"use client";

import { useEffect, useState } from "react";

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
    }).catch(() => null);
    if (response?.ok) return window.location.assign("/admin");
    const result = await response?.json().catch(() => null);
    setError(result?.error ?? "Could not reach the server.");
    setBusy(false);
  }

  return (
    <div className="wrap page" style={{ maxWidth: 420 }}>
      <h1>Admin sign in</h1>
      <form className="stack" method="post" onSubmit={submit} style={{ marginTop: 24 }}>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" required />
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button wide" disabled={!ready || busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
