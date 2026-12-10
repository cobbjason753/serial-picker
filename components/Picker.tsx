"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PublicState } from "@/lib/serials";
import { api } from "./api";

type Props = { email: string; initial: PublicState };
type Message = { kind: "ok" | "error" | "info"; text: string } | null;

function fmtDeadline(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });
}

export default function Picker({ email, initial }: Props) {
  const [state, setState] = useState<PublicState>(initial);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const unavailable = useMemo(() => new Set(state.unavailable), [state.unavailable]);
  const open = state.window.open;
  const available = state.maxSerial - state.unavailable.length - (state.mine ? 1 : 0);

  const refresh = useCallback(async () => {
    const res = await api<PublicState>("/api/serials");
    if (res.status === 401) return window.location.reload();
    if (res.ok) setState(res.data);
  }, []);

  // Keep the grid current while the page is open, so taken numbers appear without reloading.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  // If the number being considered gets taken by someone else, drop the selection.
  useEffect(() => {
    if (selected !== null && unavailable.has(selected)) {
      setSelected(null);
      setMessage({ kind: "error", text: `No. ${selected} was just taken by someone else. Please pick another.` });
    }
  }, [selected, unavailable]);

  async function confirm() {
    if (selected === null) return;
    setBusy(true);
    setMessage(null);
    const res = await api<{ state?: PublicState; emailSent?: boolean; serial?: number }>("/api/serials", {
      body: { serial: selected },
    });
    setBusy(false);
    if (res.status === 401) return window.location.reload();
    if (res.data.state) setState(res.data.state);
    if (!res.ok) {
      setSelected(null);
      return setMessage({ kind: "error", text: res.data.error ?? "Something went wrong." });
    }
    setSelected(null);
    setMessage({
      kind: "ok",
      text: res.data.emailSent
        ? `You're set: No. ${res.data.serial} is yours. We've emailed you a confirmation.`
        : `You're set: No. ${res.data.serial} is yours. (We couldn't send the confirmation email just now, but your number is saved.)`,
    });
  }

  async function signOut() {
    await api("/api/auth/logout", { method: "POST" });
    window.location.reload();
  }

  return (
    <>
      <h1>Choose your serial number</h1>
      <p className="lead">
        Signed in as {email} ·{" "}
        <button className="linkbtn" onClick={signOut}>
          Sign out
        </button>
      </p>

      <div className="summary">
        <div className="card">
          <div className="fine">Your serial number</div>
          <div className="mine-number">{state.mine ? `No. ${state.mine}` : "Not chosen yet"}</div>
        </div>
        <div className="card">
          {open ? (
            <>
              <div className="fine">Selection is open</div>
              <div>
                {state.window.deadline
                  ? `You can choose or change your number until ${fmtDeadline(state.window.deadline)}.`
                  : "You can choose or change your number until selection closes."}
              </div>
              <div className="fine" style={{ marginTop: 6 }}>
                {available} of {state.maxSerial} numbers still available
              </div>
            </>
          ) : (
            <>
              <div className="fine">Selection is closed</div>
              <div>
                {state.mine
                  ? `Your number is final: No. ${state.mine}.`
                  : "Selection has closed. Please contact support if you still need a number."}
              </div>
            </>
          )}
        </div>
      </div>

      {message && (
        <div className={`notice ${message.kind}`} style={{ marginBottom: 16 }} role="status">
          {message.text}
        </div>
      )}

      <div className="legend" aria-hidden="true">
        <span><i className="swatch avail" /> Available</span>
        <span><i className="swatch taken" /> Unavailable</span>
        <span><i className="swatch mine" /> Yours</span>
      </div>

      <div className={`grid${open ? "" : " locked"}`}>
        {Array.from({ length: state.maxSerial }, (_, i) => i + 1).map((n) => {
          const isMine = n === state.mine;
          const isTaken = unavailable.has(n);
          const cls = ["num", isMine && "mine", isTaken && "taken", n === selected && "selected"]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={n}
              className={cls}
              disabled={isTaken || !open || busy}
              aria-pressed={n === selected}
              aria-label={`Number ${n}${isMine ? ", yours" : isTaken ? ", unavailable" : ""}`}
              onClick={() => {
                setMessage(null);
                setSelected(isMine ? null : n);
              }}
            >
              {n}
            </button>
          );
        })}
      </div>

      {selected !== null && open && (
        <div className="confirmbar">
          <div className="inner">
            <div>
              {state.mine ? (
                <>
                  Change from <strong>No. {state.mine}</strong> to <strong>No. {selected}</strong>?
                  <div className="fine">No. {state.mine} will become available to others.</div>
                </>
              ) : (
                <>
                  Choose <strong>No. {selected}</strong> as your serial number?
                </>
              )}
            </div>
            <div className="actions">
              <button className="btn ghost" onClick={() => setSelected(null)} disabled={busy}>
                Cancel
              </button>
              <button className="btn" onClick={confirm} disabled={busy}>
                {busy ? "Saving…" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
