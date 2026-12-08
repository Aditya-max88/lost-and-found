"use client";

import { useEffect, useState } from "react";
import type { LogEntry } from "@/lib/types";
import { AGENTS, agentColour, agentIcon, timeAgo } from "../agents-info";

export default function ControlRoom() {
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    const load = () => fetch("/api/log").then((r) => r.json()).then((d) => Array.isArray(d) && setLog(d)).catch(() => {});
    load();
    const t = setInterval(() => { load(); tick((n) => n + 1); }, 3000);
    return () => clearInterval(t);
  }, []);

  const counts = Object.fromEntries(AGENTS.map((a) => [a.name, (log ?? []).filter((e) => e.agent === a.name).length]));
  // An agent glows while it has acted in the last 12 seconds.
  const active = new Set((log ?? []).filter((e) => Date.now() - Date.parse(e.createdAt) < 12_000).map((e) => e.agent));

  return (
    <div className="stack">
      <h1><span className="live-dot" /> Agent Control Room</h1>
      <p className="sub">Every step the agents take, live, as reports come in from across campus. Personal details are never shown here.</p>

      <div className="agents">
        {AGENTS.map((a) => (
          <div key={a.name} className={`card agent${active.has(a.name) ? " active" : ""}`} style={{ ["--a" as string]: a.colour }}>
            <b>{a.icon} {a.name}</b>
            <p>{active.has(a.name) ? "⚡ working…" : `${counts[a.name] ?? 0} recent actions`}</p>
          </div>
        ))}
      </div>

      <div className="card">
        {log === null && <p className="muted">Connecting…</p>}
        {log && log.length === 0 && <p className="muted">Quiet so far. Submit a report and watch the agents get to work.</p>}
        <ul className="feed">
          {(log ?? []).map((e) => (
            <li key={e.id} style={{ ["--a" as string]: agentColour(e.agent) }}>
              <div>
                <div className="who">{agentIcon(e.agent)} {e.agent}</div>
                <div className="when">{timeAgo(e.createdAt)}</div>
              </div>
              <div>
                <div className="what">
                  {e.action} {e.fallback && <span className="pill warn" title="AI was unavailable, so rule-based backup logic was used">rule-based</span>}
                </div>
                <div className="detail">{e.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
