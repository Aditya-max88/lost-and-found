"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BoardEntry } from "@/lib/api";
import { timeAgo } from "../agents-info";

export default function Board() {
  const [items, setItems] = useState<BoardEntry[] | null>(null);
  const [filter, setFilter] = useState<"all" | "lost" | "found">("all");

  useEffect(() => {
    const load = () => fetch("/api/items").then((r) => r.json()).then((d) => Array.isArray(d) && setItems(d)).catch(() => {});
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []);

  const shown = (items ?? []).filter((i) => filter === "all" || i.kind === filter);

  return (
    <div className="stack">
      <h1>Board</h1>
      <p className="sub">
        Open reports across campus. Found items show only the type, colour and area. Photos and details stay private so only the
        real owner can prove it&apos;s theirs.
      </p>
      <div className="row" role="group" aria-label="Filter reports">
        {(["all", "lost", "found"] as const).map((f) => (
          <button key={f} className={`btn ${filter === f ? "" : "ghost"}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "all" ? "All" : f === "lost" ? "Lost" : "Found"}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{items === null ? "Loading reports" : `${shown.length} report${shown.length === 1 ? "" : "s"} shown`}</p>
      {items === null && <p className="muted" aria-hidden="true">Loading…</p>}
      {items && shown.length === 0 && <p className="muted">Nothing here yet.</p>}
      <ul className="grid plain">
        {shown.map((i) => (
          <li key={i.id} className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className={`pill ${i.kind}`}>{i.kind}</span>
              {i.status === "matched" && <span className="pill ok">owner verified</span>}
            </div>
            <h2 className="card-title">{i.title}</h2>
            <div className="muted" style={{ fontSize: 14 }}>
              {i.colour && <span style={{ textTransform: "capitalize" }}>{i.colour} · </span>}
              <span aria-hidden="true">📍 </span>{i.location} · {timeAgo(i.when)}
            </div>
          </li>
        ))}
      </ul>
      <p>
        Recognise something? <Link href="/report/lost">Report it as lost</Link> and the agents will check it for you.
      </p>
    </div>
  );
}
