import { describe, it, expect, beforeEach } from "vitest";
import { getStore, resetMemoryStore, type NewItem } from "@/lib/store";
import { processNewItem, submitAnswers } from "@/lib/orchestrator";
import { grade } from "@/lib/agents/verifier";
import { stats } from "@/lib/api";
import type { Item } from "@/lib/types";

const lost = (p: Partial<NewItem> = {}): NewItem => ({
  kind: "lost", title: "Black wallet", description: "black wallet", location: "Canteen",
  lostFrom: "2026-12-08T09:00:00Z", lostTo: "2026-12-08T11:00:00Z",
  reporterName: "X", contact: "stranger@x.com", token: "o-" + Math.random(), status: "open", ...p,
});
const found = (p: Partial<NewItem> = {}): NewItem => ({
  kind: "found", title: "Priya's black wallet", description: "black wallet near canteen, Priya metro card inside", location: "Canteen",
  foundAt: "2026-12-08T10:30:00Z", keptAt: "Room 204 Admin office",
  reporterName: "Ravi", contact: "8", token: "f-" + Math.random(), status: "open", ...p,
});
const PUBLIC_GUESS = ["black wallet", "black wallet canteen", "a black wallet"];

describe("review fixes", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetMemoryStore();
  });

  it("C1: fallback grading ignores words that are public on the board", async () => {
    const s = getStore();
    const F = await s.createItem(found());
    await processNewItem(F.id);
    const L = await s.createItem(lost());
    await processNewItem(L.id);
    const [m] = await s.listMatchesFor(L.id);
    expect(m).toBeDefined();
    expect((await submitAnswers(m.id, L.token, PUBLIC_GUESS)).passed).toBe(false);
  });

  it("C1: real owner still passes with private details", async () => {
    const s = getStore();
    const F = await s.createItem(found());
    await processNewItem(F.id);
    const L = await s.createItem(lost({ contact: "priya@x.com" }));
    await processNewItem(L.id);
    const [m] = await s.listMatchesFor(L.id);
    expect((await submitAnswers(m.id, L.token, ["Priya metro card", "metro card with Priya", "dunno"])).passed).toBe(true);
  });

  it("C1: with nothing private to check, grading refuses instead of guessing", async () => {
    const f = { id: "f", kind: "found", title: "Wallet", description: "", location: "Canteen", reporterName: "r", contact: "c", token: "t", status: "open", createdAt: "", factsPublic: { category: "wallet", brand: "", colour: "black", visibleText: "", marks: [], summary: "" }, factsSecret: [] } as Item;
    const r = await grade(f, ["a", "b", "c"], ["x", "y", "z"]);
    expect(r.unavailable).toBe(true);
  });

  it("C2: the same contact cannot get a fresh match after failing", async () => {
    const s = getStore();
    const F = await s.createItem(found());
    await processNewItem(F.id);
    const L1 = await s.createItem(lost());
    await processNewItem(L1.id);
    const [m] = await s.listMatchesFor(L1.id);
    await submitAnswers(m.id, L1.token, PUBLIC_GUESS);
    await submitAnswers(m.id, L1.token, PUBLIC_GUESS);
    const L2 = await s.createItem(lost({ contact: " Stranger@X.com " }));
    await processNewItem(L2.id);
    expect(await s.listMatchesFor(L2.id)).toHaveLength(0);
  });

  it("C2: a found item with 2 failed claims stops auto-matching", async () => {
    const s = getStore();
    const F = await s.createItem(found());
    await processNewItem(F.id);
    for (const c of ["a@x", "b@x"]) {
      const L = await s.createItem(lost({ contact: c }));
      await processNewItem(L.id);
      const [m] = await s.listMatchesFor(L.id);
      await submitAnswers(m.id, L.token, PUBLIC_GUESS);
      await submitAnswers(m.id, L.token, PUBLIC_GUESS);
    }
    const L3 = await s.createItem(lost({ contact: "c@x" }));
    await processNewItem(L3.id);
    expect(await s.listMatchesFor(L3.id)).toHaveLength(0);
  });

  it("I3: the public agent log never shows a found item's title, description or storage place", async () => {
    const s = getStore();
    const F = await s.createItem(found());
    await processNewItem(F.id);
    const L = await s.createItem(lost({ contact: "priya@x.com" }));
    await processNewItem(L.id);
    const [m] = await s.listMatchesFor(L.id);
    await submitAnswers(m.id, L.token, ["Priya metro card", "metro card Priya", "x"]);
    const log = JSON.stringify(await s.listLog(100));
    for (const leak of ["Priya", "metro", "Room 204"]) expect(log).not.toContain(leak);
  });

  it("I4: reports processed at the same time create only one match", async () => {
    const s = getStore();
    const F = await s.createItem(found());
    const L = await s.createItem(lost());
    await Promise.all([processNewItem(F.id), processNewItem(L.id)]);
    expect(await s.listMatchesFor(L.id)).toHaveLength(1);
  });

  it("I6: stats report whether a real database is configured", async () => {
    expect((await stats()).db).toBe(false);
  });
});
