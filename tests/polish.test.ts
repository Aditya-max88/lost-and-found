import { describe, it, expect, beforeEach } from "vitest";
import { getStore, resetMemoryStore, type NewItem } from "@/lib/store";
import { processNewItem } from "@/lib/orchestrator";
import { createReport, publicBoard } from "@/lib/api";

const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3600e3).toISOString();
const base = (p: Partial<NewItem>): NewItem => ({
  kind: "lost", title: "x", description: "", location: "Library", lostFrom: iso(3), lostTo: iso(1),
  reporterName: "A", contact: "a", token: "t" + Math.random(), status: "open", ...p,
});
function form(f: Record<string, string>) {
  const d = new FormData();
  for (const [k, v] of Object.entries(f)) d.set(k, v);
  return d;
}

describe("polish", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetMemoryStore();
  });

  it("an 'other' item never matches a different known category", async () => {
    const s = getStore();
    const F = await s.createItem(base({ kind: "found", title: "White earphones", description: "white earphones", foundAt: iso(2) }));
    await processNewItem(F.id);
    const L = await s.createItem(base({ title: "Human clone", description: "maroon thing" }));
    await processNewItem(L.id);
    expect(await s.listMatchesFor(L.id)).toHaveLength(0);
  });

  it("rejects lost dates far in the past or in the future, with friendly wording", async () => {
    const f = { kind: "lost", title: "Phone", location: "Library", reporterName: "A", contact: "a@b.c" };
    await expect(createReport(form({ ...f, lostFrom: "2006-12-07T18:31:00Z" }))).rejects.toMatchObject({ status: 400, message: expect.stringContaining("60 days") });
    await expect(createReport(form({ ...f, lostFrom: iso(-48) }))).rejects.toMatchObject({ status: 400 });
    await expect(createReport(form({ ...f, lostFrom: iso(2) }))).resolves.toBeDefined();
    const err = await createReport(form({ kind: "lost", location: "Library" })).catch((e) => e);
    expect(err.message).not.toMatch(/reporterName|lostFrom|title"/);
  });

  it("board names unclear found items nicely and hides internal words", async () => {
    const s = getStore();
    const F = await s.createItem(base({ kind: "found", title: "zzz", description: "", foundAt: iso(1) }));
    await processNewItem(F.id);
    const [entry] = await publicBoard();
    expect(entry.title).toBe("Found item");
  });

  it("public log has no internal match ids or 'Orchestrator'", async () => {
    const s = getStore();
    const F = await s.createItem(base({ kind: "found", title: "Black wallet", description: "black wallet, Sharma card", foundAt: iso(2) }));
    await processNewItem(F.id);
    const L = await s.createItem(base({ title: "Black wallet", description: "black wallet" }));
    await processNewItem(L.id);
    const log = await s.listLog(50);
    expect(log.some((e) => e.agent === "Orchestrator")).toBe(false);
    expect(log.some((e) => /Match [A-Za-z0-9_-]{6}:/.test(e.detail))).toBe(false);
  });
});
