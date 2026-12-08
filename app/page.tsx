"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AGENTS } from "./agents-info";
import { parseReports, savedReportsRaw, subscribeReports } from "./my-reports";

type Stats = { openLost: number; openFound: number; returned: number };

export default function Home() {
  const [stats, setStats] = useState<Stats | null>(null);
  // This device's saved links, read without a hydration mismatch (the server renders none).
  const raw = useSyncExternalStore(subscribeReports, savedReportsRaw, () => "[]");
  const mine = useMemo(() => parseReports(raw), [raw]);

  useEffect(() => {
    const load = () => fetch("/api/stats").then((r) => r.json()).then(setStats).catch(() => {});
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="stack">
      <section className="hero">
        <div className="eyebrow"><span className="live-dot" aria-hidden="true" /> 5 AI agents on duty right now</div>
        <h1>
          Lost it? <span className="grad-text">We&apos;ll find it.</span>
        </h1>
        <p className="sub">
          Snap a photo, drop a pin. Our AI agents analyse it, hunt for the match across campus, check who the real
          owner is, and arrange the handover. No sign-up.
        </p>
        <div className="row">
          <Link className="btn big lost" href="/report/lost"><span aria-hidden="true">😟</span> I lost something</Link>
          <Link className="btn big found" href="/report/found"><span aria-hidden="true">🙌</span> I found something</Link>
        </div>
      </section>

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

      <div className="grid stats" aria-live="polite">
        <div className="card stat"><b>{stats?.openLost ?? "–"}</b><span>being searched for</span></div>
        <div className="card stat"><b>{stats?.openFound ?? "–"}</b><span>waiting for owners</span></div>
        <div className="card stat"><b>{stats?.returned ?? "–"}</b><span>reunited</span></div>
      </div>

      <h2>How the agents work together</h2>
      <div className="pipeline">
        {AGENTS.map((a, n) => (
          <Fragment key={a.name}>
            {n > 0 && <div className="link" />}
            <div className="node" style={{ ["--a" as string]: a.colour }}>
              <span className="ico" aria-hidden="true">{a.icon}</span>
              <b>{a.name}</b>
              <p>{a.job}</p>
            </div>
          </Fragment>
        ))}
      </div>
      <p style={{ textAlign: "center" }}>
        <Link className="btn ghost" href="/control-room"><span className="live-dot" aria-hidden="true" /> Watch them work live in the Control Room</Link>
      </p>
    </div>
  );
}
