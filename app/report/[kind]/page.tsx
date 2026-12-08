"use client";

import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LOCATIONS } from "@/lib/campus";
import { rememberReport } from "../../my-reports";

/** Shrink a photo to at most 1024px JPEG before upload: faster on campus wifi, cheaper for the AI. */
async function resize(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("resize failed"))), "image/jpeg", 0.85));
}

const localNow = (daysAgo = 0) => {
  const d = new Date(Date.now() - daysAgo * 86400e3);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function ReportPage() {
  const { kind } = useParams<{ kind: string }>();
  const router = useRouter();
  const isLost = kind === "lost";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const removePhoto = () => {
    if (photoRef.current) photoRef.current.value = "";
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
  };

  if (kind !== "lost" && kind !== "found") return <p>Unknown report type.</p>;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const raw = new FormData(e.currentTarget);
      const out = new FormData();
      out.set("kind", kind);
      for (const k of ["title", "description", "location", "reporterName", "contact", "keptAt"]) {
        if (raw.get(k)) out.set(k, String(raw.get(k)));
      }
      // datetime-local values are local time; send them as absolute ISO times.
      for (const k of ["lostFrom", "lostTo", "foundAt"]) {
        const v = String(raw.get(k) ?? "");
        if (v) out.set(k, new Date(v).toISOString());
      }
      const photo = raw.get("photo");
      if (photo instanceof File && photo.size > 0) out.set("photo", await resize(photo), "photo.jpg");

      const res = await fetch("/api/items", { method: "POST", body: out });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not submit");
      rememberReport({ token: body.token, kind: kind as "lost" | "found", title: String(raw.get("title")), at: new Date().toISOString() });
      router.push(`/track/${body.token}?new=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1><span aria-hidden="true">{isLost ? "😟 " : "🙌 "}</span>{isLost ? "Report a lost item" : "Report a found item"}</h1>
      <p className="sub">
        {isLost
          ? "Tell us what you lost. Our agents check every found item now, and every new one that comes in."
          : "Thank you! Take a photo. Its details stay private and are used to quiz anyone who claims it."}
      </p>

      <form className="card form-grid" onSubmit={submit} aria-busy={busy}>
        <div className="full">
          <label htmlFor="title">What is it?</label>
          <input id="title" name="title" required maxLength={80} placeholder={isLost ? "e.g. Black leather wallet" : "e.g. Blue water bottle"} />
        </div>

        <div className="full">
          <label htmlFor="photo">
            Photo {isLost ? <span className="hint">(optional: any photo of it you have)</span> : <span className="hint">(required)</span>}
          </label>
          <input
            id="photo" name="photo" type="file" accept="image/*" required={!isLost} ref={photoRef}
            {...(!isLost ? { capture: "environment" as const } : {})}
            onChange={(e) => {
              const f = e.target.files?.[0];
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
          />
          {preview && (
            <div className="row" style={{ marginTop: 10, alignItems: "flex-start" }}>
              <img src={preview} alt="Selected photo" className="photo" style={{ maxHeight: 180 }} />
              <button type="button" className="btn ghost" onClick={removePhoto}>✕ Remove photo</button>
            </div>
          )}
        </div>

        <div className="full">
          <label htmlFor="description">
            Description <span className="hint">{isLost ? "(brand, colour, stickers, what was inside…)" : "(anything you noticed: this stays private)"}</span>
          </label>
          <textarea id="description" name="description" maxLength={1000} />
        </div>

        <div>
          <label htmlFor="location">{isLost ? "Where did you last have it?" : "Where did you find it?"}</label>
          <select id="location" name="location" required defaultValue="">
            <option value="" disabled>Choose a place</option>
            {LOCATIONS.map((l) => <option key={l}>{l}</option>)}
          </select>
        </div>

        {isLost ? (
          <>
            <div>
              <label htmlFor="lostFrom">Lost between…</label>
              <input id="lostFrom" name="lostFrom" type="datetime-local" required min={localNow(60)} max={localNow()} />
            </div>
            <div>
              <label htmlFor="lostTo">…and <span className="hint">(optional)</span></label>
              <input id="lostTo" name="lostTo" type="datetime-local" min={localNow(60)} max={localNow()} />
            </div>
          </>
        ) : (
          <>
            <div>
              <label htmlFor="foundAt">When did you find it?</label>
              <input id="foundAt" name="foundAt" type="datetime-local" required defaultValue={localNow()} min={localNow(60)} max={localNow()} />
            </div>
            <div className="full">
              <label htmlFor="keptAt">Where is it now? <span className="hint">(e.g. Security desk, Main Gate)</span></label>
              <input id="keptAt" name="keptAt" maxLength={120} />
            </div>
          </>
        )}

        <div>
          <label htmlFor="reporterName">Your name</label>
          <input id="reporterName" name="reporterName" required maxLength={60} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="contact">Phone or email <span className="hint">(never shown publicly)</span></label>
          <input id="contact" name="contact" required maxLength={80} autoComplete="email" />
        </div>

        {error && <div role="alert" className="error full">{error}</div>}
        <div className="full">
          <button className={`btn ${isLost ? "lost" : "found"}`} disabled={busy}>
            {busy ? "Sending to the agents…" : "Submit report"}
          </button>
        </div>
      </form>
    </div>
  );
}
