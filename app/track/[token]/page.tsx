"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import type { TrackMatch, TrackView } from "@/lib/api";
import { timeAgo } from "../../agents-info";

function SaveLinkBanner() {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.href.split("?")[0] : "";
  return (
    <div className="success stack">
      <b>✅ Report received! This is your private tracking page.</b>
      <div>Save this link. It&apos;s the only way back to your report (there are no accounts). It&apos;s also saved on this device.</div>
      <div className="row">
        <button className="btn" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}>
          {copied ? "Copied!" : "📋 Copy link"}
        </button>
        <a className="btn found" href={`https://wa.me/?text=${encodeURIComponent("My Lost & Found tracking link: " + url)}`} target="_blank" rel="noreferrer">
          💬 Save to WhatsApp
        </a>
      </div>
    </div>
  );
}

function Quiz({ m, token, onDone }: { m: TrackMatch; token: string; onDone: () => void }) {
  const [answers, setAnswers] = useState<string[]>((m.questions ?? []).map(() => ""));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const res = await fetch(`/api/matches/${m.id}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, answers }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setMsg(body.error || "Something went wrong");
    else if (!body.passed) setMsg(body.attemptsLeft > 0 ? `Some answers didn't match. ${body.attemptsLeft} attempt left.` : "Answers didn't match. This claim is closed.");
    onDone();
  }

  return (
    <form className="stack" onSubmit={submit}>
      <b><span aria-hidden="true">🛡️ </span>Prove it&apos;s yours</b>
      <div className="hint">The Verifier Agent wrote these from details only the real owner would know. {m.attemptsLeft} attempt(s) left.</div>
      {(m.questions ?? []).map((q, n) => (
        <div key={n}>
          <label htmlFor={`a${n}`}>{n + 1}. {q}</label>
          <input id={`a${n}`} required maxLength={300} value={answers[n]} onChange={(e) => setAnswers(answers.map((a, k) => (k === n ? e.target.value : a)))} />
        </div>
      ))}
      {msg && <div role="alert" className="error">{msg}</div>}
      <button className="btn" disabled={busy}>{busy ? "Verifier is checking…" : "Submit answers"}</button>
    </form>
  );
}

function Handoff({ m, token, onDone }: { m: TrackMatch; token: string; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/matches/${m.id}/handoff`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, code }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? "" : body.error || "Something went wrong");
    onDone();
  }
  return (
    <form className="stack" onSubmit={submit}>
      <b>🤝 Hand it over</b>
      <div className="hint">When the owner comes to collect it, ask for their 6-character code and enter it here.</div>
      <label htmlFor={`code-${m.id}`} className="sr-only">Owner&apos;s 6-character handoff code</label>
      <div className="row">
        <input id={`code-${m.id}`} autoComplete="off" autoCapitalize="characters" style={{ maxWidth: 200, textTransform: "uppercase", letterSpacing: "0.2em" }} required maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC123" />
        <button className="btn found" disabled={busy}>Confirm handover</button>
      </div>
      {msg && <div role="alert" className="error">{msg}</div>}
    </form>
  );
}

const STATUS_LABEL: Record<TrackMatch["status"], [string, string]> = {
  pending_verification: ["awaiting verification", "warn"],
  verified: ["verified", "ok"],
  failed: ["claim rejected", "lost"],
  closed: ["closed", ""],
  returned: ["returned 🎉", "ok"],
};

function MatchCard({ m, role, token, reload }: { m: TrackMatch; role: TrackView["role"]; token: string; reload: () => void }) {
  const [label, cls] = STATUS_LABEL[m.status];
  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <b>{role === "owner" ? "Possible match: " : "Claim on your item: "}{m.otherTitle}</b>
        <span className={`pill ${cls}`}>{label}</span>
      </div>
      <div>
        <div className="row" style={{ justifyContent: "space-between", fontSize: 14 }}>
          <span>Match confidence</span><b>{m.score}%</b>
        </div>
        <div className="meter" role="meter" aria-valuenow={m.score} aria-valuemin={0} aria-valuemax={100} aria-label="Match confidence"><i style={{ width: `${m.score}%` }} /></div>
      </div>
      <ul className="hint" style={{ margin: 0, paddingLeft: 18 }}>
        {m.reasons.map((r, n) => <li key={n}>{r}</li>)}
      </ul>

      {role === "owner" && m.status === "pending_verification" && <Quiz m={m} token={token} onDone={reload} />}
      {role === "owner" && (m.status === "verified" || m.status === "returned") && (
        <div className="stack">
          {m.canSeePhoto && m.otherItemId && (
            <img className="photo" alt="The found item" src={`/api/photo?item=${m.otherItemId}&token=${encodeURIComponent(token)}`} />
          )}
          <div><b>📍 Pickup plan</b><div>{m.pickupPlan}</div></div>
          {m.status === "verified" && (
            <div><b>Your handoff code</b><div className="hint">Show this to the person handing it over.</div><span className="code" aria-label={`Handoff code ${m.handoffCode?.split("").join(" ")}`}>{m.handoffCode}</span></div>
          )}
        </div>
      )}
      {role === "finder" && m.status === "verified" && <Handoff m={m} token={token} onDone={reload} />}
    </div>
  );
}

function Track() {
  const { token } = useParams<{ token: string }>();
  const isNew = useSearchParams().get("new") === "1";
  const [data, setData] = useState<TrackView | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/track/${token}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) setError(body.error || "Could not load");
    else {
      setError("");
      setData(body);
    }
  }, [token]);

  useEffect(() => {
    // First load on the next tick, then poll; state only changes inside fetch callbacks.
    const first = setTimeout(load, 0);
    const t = setInterval(load, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  if (error && !data) return <div role="alert" className="error">{error}</div>;
  if (!data) return <p className="muted">Loading your report…</p>;
  const { item, role, notes, matches } = data;

  return (
    <div className="stack">
      {isNew && <SaveLinkBanner />}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ margin: 0 }}>{item.title}</h1>
        <span className={`pill ${item.kind}`}>{item.kind}</span>
      </div>
      <div className="muted">
        📍 {item.location} · reported {timeAgo(item.createdAt)}
        {item.factsPublic && <> · Intake Agent sees: <b>{[item.factsPublic.colour, item.factsPublic.brand, item.factsPublic.category].filter(Boolean).join(" ")}</b></>}
      </div>
      {item.hasPhoto && (
        <img className="photo" alt="Your photo" src={`/api/photo?item=${item.id}&token=${encodeURIComponent(token)}`} />
      )}

      {item.status === "rejected" && (
        <div role="alert" className="error">This report wasn&apos;t listed because it doesn&apos;t look like a personal belonging.</div>
      )}
      {matches.length === 0 && item.status !== "rejected" && (
        <div className="notice">
          <span className="live-dot" aria-hidden="true" /> {item.factsPublic ? "No match yet. The agents re-check automatically whenever a new report arrives." : "The agents are analysing your report…"}
        </div>
      )}
      {matches.map((m) => <MatchCard key={m.id} m={m} role={role} token={token} reload={load} />)}

      <h2>Updates</h2>
      <ul className="timeline" aria-live="polite">
        {[...notes].reverse().map((n) => (
          <li key={n.id}>{n.text}<small>{timeAgo(n.createdAt)}</small></li>
        ))}
      </ul>
      <p><Link href="/control-room">See the agents working in the Control Room →</Link></p>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Track />
    </Suspense>
  );
}
