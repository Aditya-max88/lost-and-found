// Remembers this browser's own tracking links, so people who forget to save the link can still get back.
export type SavedReport = { token: string; kind: "lost" | "found"; title: string; at: string };

const KEY = "lfd-my-reports";

/** The raw stored string: a stable snapshot for useSyncExternalStore. */
export function savedReportsRaw(): string {
  try {
    return localStorage.getItem(KEY) || "[]";
  } catch {
    return "[]";
  }
}

export function parseReports(raw: string): SavedReport[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const myReports = (): SavedReport[] => parseReports(savedReportsRaw());

/** Re-read when another tab saves a report. */
export function subscribeReports(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function rememberReport(r: SavedReport) {
  try {
    const all = [r, ...myReports().filter((x) => x.token !== r.token)].slice(0, 20);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode: nothing to do */
  }
}
