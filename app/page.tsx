"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AGENTS } from "./agents-info";
import { myReports, type SavedReport } from "./my-reports";

type Stats = { openLost: number; openFound: number; returned: number; ai: boolean; db: boolean };

export default function Home() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [mine, setMine] = useState<SavedReport[]>([]);

  useEffect(() => {
    setMine(myReports());
    const load = () => fetch("/api/stats").then((r) => r.json()).then(setStats).catch(() => {});
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="stack">
      <h1>Lost something on campus? Found something?</h1>
      <p className="sub">
        Report it in a minute. Five AI agents analyse the photo, find the match, check who the real owner is, and arrange the
        handover. No sign-up needed.
      </p>

      <div className="row">
        <Link className="btn big lost" href="/report/lost">😟 I lost something</Link>
        <Link className="btn big found" href="/report/found">🙌 I found something</Link>
      </div>

      {mine.length > 0 && (
        <div className="notice">
          <b>Your reports on this device</b>
          <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
            {mine.map((r) => (
              <li key={r.token}>
                <Link href={`/track/${r.token}`}>{r.kind === "lost" ? "Lost" : "Found"}: {r.title}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid">
        <div className="card stat"><b>{stats?.openLost ?? "–"}</b><span>items being searched for</span></div>
        <div className="card stat"><b>{stats?.openFound ?? "–"}</b><span>found items waiting for owners</span></div>
        <div className="card stat"><b>{stats?.returned ?? "–"}</b><span>items returned</span></div>
      </div>

      <h2>Meet the agents</h2>
      <div className="agents">
        {AGENTS.map((a) => (
          <div key={a.name} className="card agent" style={{ ["--a" as string]: a.colour }}>
            <b>{a.icon} {a.name} Agent</b>
            <p>{a.job}</p>
          </div>
        ))}
      </div>
      <p>
        <Link href="/control-room">Watch them work live in the Agent Control Room →</Link>
      </p>
      {stats && !stats.db && (
        <p className="hint">⚠️ The database isn't connected (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY), so reports are only kept temporarily.</p>
      )}
      {stats && !stats.ai && (
        <p className="hint">⚠️ The AI key isn't configured, so the agents are using their rule-based backup logic.</p>
      )}
    </div>
  );
}
