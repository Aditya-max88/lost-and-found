"use client";

import { useEffect, useState } from "react";
import type { LogEntry } from "@/lib/types";
import { AGENTS, agentColour, agentIcon, timeAgo } from "../agents-info";

export default function ControlRoom() {
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const load = () =>
      fetch("/api/log")
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d)) setLog(d);
          setNow(Date.now());
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const counts = Object.fromEntries(AGENTS.map((a) => [a.name, (log ?? []).filter((e) => e.agent === a.name).length]));
  // An agent glows while it has acted in the last 12 seconds.
  const active = new Set((log ?? []).filter((e) => now - Date.parse(e.createdAt) < 12_000).map((e) => e.agent));

  return (
    <div className="stack">
      <h1><span className="live-dot" aria-hidden="true" /> Agent Control Room</h1>
      <p className="sub">Every step the agents take, live, as reports come in from across campus. Personal details are never shown here.</p>

      <div className="agents agents-strip">
        {AGENTS.map((a) => (
          <div key={a.name} className={`card agent${active.has(a.name) ? " active" : ""}`} style={{ ["--a" as string]: a.colour }}>
            <b><span aria-hidden="true">{a.icon} </span>{a.name}</b>
            <p>{active.has(a.name) ? "⚡ working…" : `${counts[a.name] ?? 0} recent actions`}</p>
          </div>
        ))}
      </div>

      <div className="card">
        {log === null && <p className="muted">Connecting…</p>}
        {log && log.length === 0 && <p className="muted">Quiet so far. Submit a report and watch the agents get to work.</p>}
        <h2 className="sr-only">Live activity log</h2>
        <div role="log" aria-live="polite" aria-relevant="additions">
        <ul className="feed">
          {(log ?? []).map((e) => (
            <li key={e.id} style={{ ["--a" as string]: agentColour(e.agent) }}>
              <div>
                <div className="who"><span aria-hidden="true">{agentIcon(e.agent)} </span>{e.agent}</div>
                <time className="when" dateTime={e.createdAt}>{timeAgo(e.createdAt)}</time>
              </div>
              <div>
                <div className="what">
                  {e.action}
                </div>
                <div className="detail">{e.detail}</div>
              </div>
            </li>
          ))}
        </ul>
        </div>
      </div>
    </div>
  );
}
