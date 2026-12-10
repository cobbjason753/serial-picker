"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Invitee, Reserved } from "@/lib/admin";
import type { Window } from "@/lib/serials";
import { api } from "./api";

type State = { maxSerial: number; invitees: Invitee[]; reserved: Reserved[]; window: Window };
type Flash = { kind: "ok" | "error"; text: string } | null;

/** ISO string -> value for <input type="datetime-local"> in the admin's local time. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";
}

export default function AdminDashboard() {
  const [state, setState] = useState<State | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [filter, setFilter] = useState("");
  const [inviteText, setInviteText] = useState("");
  const [reserveSpec, setReserveSpec] = useState("");
  const [reserveNote, setReserveNote] = useState("");
  const [deadline, setDeadline] = useState("");

  const load = useCallback(async () => {
    const res = await api<State>("/api/admin/state");
    if (res.status === 401) return window.location.reload();
    if (res.ok) {
      setState(res.data);
      setDeadline(toLocalInput(res.data.window.deadline));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const say = (kind: "ok" | "error", text: string) => {
    setFlash({ kind, text });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!state) return [];
    return q
      ? state.invitees.filter((i) => i.email.includes(q) || (i.name ?? "").toLowerCase().includes(q) || String(i.serial) === q)
      : state.invitees;
  }, [state, filter]);

  if (!state) return <p className="lead">Loading…</p>;

  const chosen = state.invitees.filter((i) => i.serial !== null).length;
  const available = state.maxSerial - chosen - state.reserved.length;

  async function uploadFile(file: File) {
    setInviteText(await file.text());
  }

  async function addInvitees() {
    const res = await api<{ added: number; alreadyListed: number; invalid: string[] }>("/api/admin/invitees", {
      body: { text: inviteText },
    });
    if (!res.ok) return say("error", res.data.error ?? "Upload failed.");
    const { added, alreadyListed, invalid } = res.data;
    say(
      invalid.length ? "error" : "ok",
      `Added ${added} email${added === 1 ? "" : "s"}. ${alreadyListed} already on the list.` +
        (invalid.length ? ` Skipped ${invalid.length} line(s) without a valid email: ${invalid.slice(0, 5).join(" | ")}` : ""),
    );
    setInviteText("");
    load();
  }

  async function removeInvitee(i: Invitee) {
    const extra = i.serial ? ` Their number (No. ${i.serial}) will become available.` : "";
    if (!confirm(`Remove ${i.email} from the list?${extra}`)) return;
    const res = await api("/api/admin/invitees", { method: "DELETE", body: { email: i.email } });
    if (!res.ok) return say("error", res.data.error ?? "Remove failed.");
    say("ok", `Removed ${i.email}.`);
    load();
  }

  async function assign(i: Invitee) {
    const input = prompt(
      `Set the serial number for ${i.email}.\nEnter a number from 1 to ${state!.maxSerial}, or leave blank to clear it.`,
      i.serial ? String(i.serial) : "",
    );
    if (input === null) return;
    const serial = input.trim() === "" ? null : Number(input.trim());
    const notify = serial !== null && confirm(`Email ${i.email} a confirmation for No. ${serial}?`);
    const res = await api<{ emailSent?: boolean }>("/api/admin/assign", { body: { email: i.email, serial, notify } });
    if (!res.ok) return say("error", res.data.error ?? "Update failed.");
    say("ok", serial === null ? `Cleared the number for ${i.email}.` : `${i.email} now has No. ${serial}.${res.data.emailSent ? " Confirmation emailed." : ""}`);
    load();
  }

  async function addReserved() {
    const res = await api<{ added: number[]; alreadyTaken: number[]; invalid: string[] }>("/api/admin/reserved", {
      body: { spec: reserveSpec, note: reserveNote },
    });
    if (!res.ok) return say("error", res.data.error ?? "Failed.");
    const { added, alreadyTaken, invalid } = res.data;
    const parts = [`Reserved ${added.length} number${added.length === 1 ? "" : "s"}.`];
    if (alreadyTaken.length) parts.push(`Already chosen by someone, not reserved: ${alreadyTaken.join(", ")}.`);
    if (invalid.length) parts.push(`Not understood: ${invalid.join(", ")}.`);
    say(alreadyTaken.length || invalid.length ? "error" : "ok", parts.join(" "));
    setReserveSpec("");
    setReserveNote("");
    load();
  }

  async function unreserve(serial: number) {
    const res = await api("/api/admin/reserved", { method: "DELETE", body: { serial } });
    if (!res.ok) return say("error", res.data.error ?? "Failed.");
    load();
  }

  async function saveSettings(body: { deadline?: string | null; closed?: boolean }) {
    const res = await api("/api/admin/settings", { body });
    if (!res.ok) return say("error", res.data.error ?? "Failed.");
    say("ok", "Saved.");
    load();
  }

  async function signOut() {
    await api("/api/admin/logout", { method: "POST" });
    window.location.reload();
  }

  const w = state.window;
  const pastDeadline = w.deadline ? new Date(w.deadline).getTime() <= Date.now() : false;

  return (
    <div className="stack">
      <div>
        <h1>Serial number admin</h1>
        <p className="lead">
          <button className="linkbtn" onClick={signOut}>Sign out</button>
        </p>
      </div>

      {flash && <div className={`notice ${flash.kind}`} role="status">{flash.text}</div>}

      <div className="card">
        <div className="stats">
          <div className="stat"><b>{chosen}</b><span>numbers chosen</span></div>
          <div className="stat"><b>{available}</b><span>still available</span></div>
          <div className="stat"><b>{state.reserved.length}</b><span>reserved</span></div>
          <div className="stat"><b>{state.invitees.length}</b><span>people on the list</span></div>
          <div className="stat"><b>{state.invitees.length - chosen}</b><span>haven't chosen yet</span></div>
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <a className="btn" href="/api/admin/export?kind=master">Download master list (CSV)</a>
          <a className="btn ghost" href="/api/admin/export?kind=history">Download change log (CSV)</a>
        </div>
      </div>

      <div className="admin-grid">
        <div className="card stack">
          <h2>Selection window</h2>
          <div className={`notice ${w.open ? "ok" : "error"}`}>
            {w.open
              ? "Open: people can choose and change numbers."
              : w.closedManually
                ? "Closed by you. Numbers are final."
                : "Closed: the deadline has passed. Numbers are final."}
          </div>
          <div>
            <label htmlFor="deadline">Deadline (your local time)</label>
            <input id="deadline" type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            <p className="fine">
              {w.deadline ? `Currently: ${fmt(w.deadline)}${pastDeadline ? " (passed)" : ""}` : "No deadline set. Selection stays open until you close it."}
            </p>
          </div>
          <div className="row">
            <button className="btn" onClick={() => saveSettings({ deadline: deadline ? new Date(deadline).toISOString() : null })}>
              Save deadline
            </button>
            {w.deadline && (
              <button className="btn ghost" onClick={() => saveSettings({ deadline: null })}>Remove deadline</button>
            )}
          </div>
          <div className="row">
            {w.closedManually ? (
              <button className="btn ghost" onClick={() => saveSettings({ closed: false })}>Reopen selection</button>
            ) : (
              <button
                className="btn danger"
                onClick={() => confirm("Close selection now? People will no longer be able to choose or change numbers.") && saveSettings({ closed: true })}
              >
                Close selection now
              </button>
            )}
          </div>
        </div>

        <div className="card stack">
          <h2>Reserved numbers</h2>
          <p className="fine">Reserved numbers show as unavailable and can't be picked. Enter numbers or ranges, e.g. 1, 50, 100-105.</p>
          <div className="row">
            <div className="grow">
              <label htmlFor="rs">Numbers</label>
              <input id="rs" type="text" value={reserveSpec} onChange={(e) => setReserveSpec(e.target.value)} placeholder="1, 300" />
            </div>
            <div className="grow">
              <label htmlFor="rn">Note (optional)</label>
              <input id="rn" type="text" value={reserveNote} onChange={(e) => setReserveNote(e.target.value)} placeholder="Founder's watch" />
            </div>
            <button className="btn" onClick={addReserved} disabled={!reserveSpec.trim()}>Reserve</button>
          </div>
          <div className="chips">
            {state.reserved.length === 0 && <span className="fine">None reserved.</span>}
            {state.reserved.map((r) => (
              <span className="chip" key={r.serial} title={r.note ?? ""}>
                No. {r.serial}{r.note ? ` · ${r.note}` : ""}
                <button aria-label={`Release number ${r.serial}`} onClick={() => unreserve(r.serial)}>×</button>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="card stack">
        <h2>Add people</h2>
        <p className="fine">
          Upload a CSV or text file, or paste emails below, one per line. A name can go in another column (e.g. <code>email,name</code>).
          People already on the list are skipped.
        </p>
        <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0])} />
        <textarea value={inviteText} onChange={(e) => setInviteText(e.target.value)} placeholder={"jane@example.com,Jane Smith\nsam@example.com"} />
        <button className="btn" onClick={addInvitees} disabled={!inviteText.trim()}>Add to list</button>
      </div>

      <div className="card stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>People ({state.invitees.length})</h2>
          <input type="text" placeholder="Search email, name or number" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ maxWidth: 280 }} />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Serial</th><th>Email</th><th>Name</th><th>Chosen</th><th /></tr>
            </thead>
            <tbody>
              {visible.map((i) => (
                <tr key={i.email}>
                  <td>{i.serial ? `No. ${i.serial}` : "—"}</td>
                  <td>{i.email}</td>
                  <td>{i.name ?? ""}</td>
                  <td>{fmt(i.chosen_at)}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => assign(i)}>Set number</button>
                    <button className="btn danger small" onClick={() => removeInvitee(i)}>Remove</button>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr><td colSpan={5} className="fine">{state.invitees.length ? "No matches." : "No one on the list yet. Add people above."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
