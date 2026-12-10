"use client";

import { useState } from "react";
import { api } from "./api";

export default function AdminLogin() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api("/api/admin/login", { body: { password } });
    if (!res.ok) {
      setBusy(false);
      return setError(res.data.error ?? "Sign-in failed.");
    }
    window.location.reload();
  }

  return (
    <div className="narrow">
      <h1>Admin</h1>
      <form className="card stack" onSubmit={submit}>
        <div>
          <label htmlFor="pw">Admin password</label>
          <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && <div className="notice error">{error}</div>}
        <button className="btn block" disabled={busy || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
