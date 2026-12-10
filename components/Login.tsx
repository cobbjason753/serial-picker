"use client";

import { useState } from "react";
import { api } from "./api";

type Props = { supportEmail: string; waitMinutes: number; maxSerial: number };

export default function Login({ supportEmail, waitMinutes, maxSerial }: Props) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api("/api/auth/request", { body: { email } });
    setBusy(false);
    if (!res.ok) return setError(res.data.error ?? "Something went wrong.");
    if (step === "code") setResent(true);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api("/api/auth/verify", { body: { email, code } });
    if (!res.ok) {
      setBusy(false);
      return setError(res.data.error ?? "Something went wrong.");
    }
    window.location.reload();
  }

  return (
    <div className="narrow">
      <h1>Choose your serial number</h1>
      <p className="lead">
        Pick the number from 1 to {maxSerial} that will be engraved on the back of your watch.
      </p>

      <div className="card">
        {step === "email" ? (
          <form className="stack" onSubmit={requestCode}>
            <div>
              <label htmlFor="email">Your registered email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            {error && <div className="notice error">{error}</div>}
            <button className="btn block" disabled={busy || !email}>
              {busy ? "Sending…" : "Email me a sign-in code"}
            </button>
          </form>
        ) : (
          <form className="stack" onSubmit={verify}>
            <div className="notice info">
              <strong>Check your email.</strong> If <strong>{email}</strong> is on the registered list, we've sent it a
              6-digit sign-in code.
            </div>
            <div>
              <label htmlFor="code">Sign-in code</label>
              <input
                id="code"
                className="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                autoFocus
              />
            </div>
            {error && <div className="notice error">{error}</div>}
            {resent && !error && <div className="notice ok">If a new code was due, it's on its way.</div>}
            <button className="btn block" disabled={busy || code.length !== 6}>
              {busy ? "Checking…" : "Continue"}
            </button>
            <p className="fine">
              If you haven't received a message within {waitMinutes} minutes, please check your spam folder, then contact
              support at <a href={`mailto:${supportEmail}`}>{supportEmail}</a>.
            </p>
            <p className="fine">
              <button type="button" className="linkbtn" onClick={() => requestCode()} disabled={busy}>
                Send a new code
              </button>
              {" · "}
              <button
                type="button"
                className="linkbtn"
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setError(null);
                  setResent(false);
                }}
              >
                Use a different email
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
