// Remembers this browser's own tracking links, so people who forget to save the link can still get back.
export type SavedReport = { token: string; kind: "lost" | "found"; title: string; at: string };

const KEY = "lfd-my-reports";

export function myReports(): SavedReport[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function rememberReport(r: SavedReport) {
  try {
    const all = [r, ...myReports().filter((x) => x.token !== r.token)].slice(0, 20);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode: nothing to do */
  }
}
