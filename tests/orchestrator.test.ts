import { describe, it, expect, beforeEach } from "vitest";
import { getStore, resetMemoryStore, type NewItem } from "@/lib/store";
import { processNewItem, submitAnswers, confirmHandoff } from "@/lib/orchestrator";

const lost = (p: Partial<NewItem> = {}): NewItem => ({
  kind: "lost", title: "Black wallet", description: "black leather wallet", location: "Library",
  lostFrom: "2026-12-08T09:00:00Z", lostTo: "2026-12-08T11:00:00Z",
  reporterName: "Asha", contact: "9", token: "owner-" + Math.random(), status: "open", ...p,
});
const found = (p: Partial<NewItem> = {}): NewItem => ({
  kind: "found", title: "Wallet", description: "black wallet, Sharma library card inside, torn corner", location: "Library",
  foundAt: "2026-12-08T10:30:00Z", keptAt: "Security desk, Main Gate",
  reporterName: "Ravi", contact: "8", token: "finder-" + Math.random(), status: "open", ...p,
});
const GOOD = ["Sharma library card", "torn corner", "black leather wallet Sharma"];
const BAD = ["no idea", "dunno", "normal"];

async function setup() {
  const s = getStore();
  const L = await s.createItem(lost());
  await processNewItem(L.id);
  const F = await s.createItem(found());
  await processNewItem(F.id);
  const [m] = await s.listMatchesFor(L.id);
  return { s, L, F, m };
}

describe("orchestrator (AI off)", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetMemoryStore();
  });

  it("matches a new found item to an open lost item and notifies both", async () => {
    const { s, L, F, m } = await setup();
    expect(m).toBeDefined();
    expect(m.foundId).toBe(F.id);
    expect(m.score).toBeGreaterThanOrEqual(60);
    expect(m.questions).toHaveLength(3);
    expect(m.status).toBe("pending_verification");
    expect((await s.listNotes(L.id)).some((n) => n.text.includes("Possible match"))).toBe(true);
    expect((await s.listNotes(F.id)).some((n) => n.text.includes("possible owner"))).toBe(true);
    expect((await s.listLog(50)).some((e) => e.agent === "Matcher")).toBe(true);
  });

  it("correct answers verify the owner and issue a handoff code", async () => {
    const { s, L, m } = await setup();
    const r = await submitAnswers(m.id, L.token, GOOD);
    expect(r.passed).toBe(true);
    const after = await s.getMatch(m.id);
    expect(after?.status).toBe("verified");
    expect(after?.handoffCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(after?.pickupPlan).toContain("Security desk");
  });

  it("wrong answers twice fail the claim and lock it", async () => {
    const { s, L, m } = await setup();
    expect(await submitAnswers(m.id, L.token, BAD)).toEqual({ passed: false, attemptsLeft: 1 });
    expect(await submitAnswers(m.id, L.token, BAD)).toEqual({ passed: false, attemptsLeft: 0 });
    expect((await s.getMatch(m.id))?.status).toBe("failed");
    await expect(submitAnswers(m.id, L.token, GOOD)).rejects.toThrow();
  });

  it("only the owner's token can answer", async () => {
    const { m } = await setup();
    await expect(submitAnswers(m.id, "someone-else", GOOD)).rejects.toThrow();
  });

  it("verifying one claim closes other claims on the same found item", async () => {
    const s = getStore();
    const L1 = await s.createItem(lost());
    await processNewItem(L1.id);
    const L2 = await s.createItem(lost({ title: "My black wallet", reporterName: "Other" }));
    await processNewItem(L2.id);
    const F = await s.createItem(found());
    await processNewItem(F.id);
    const ms = await s.listMatchesFor(F.id);
    expect(ms).toHaveLength(2);
    const m1 = ms.find((m) => m.lostId === L1.id)!;
    const m2 = ms.find((m) => m.lostId === L2.id)!;
    await submitAnswers(m1.id, L1.token, GOOD);
    expect((await s.getMatch(m2.id))?.status).toBe("closed");
  });

  it("handoff needs the finder token and the right code", async () => {
    const { s, L, F, m } = await setup();
    await submitAnswers(m.id, L.token, GOOD);
    const code = (await s.getMatch(m.id))!.handoffCode!;
    expect(await confirmHandoff(m.id, F.token, "WRONG1")).toBe(false);
    expect(await confirmHandoff(m.id, L.token, code)).toBe(false);
    expect(await confirmHandoff(m.id, F.token, code.toLowerCase())).toBe(true);
    expect((await s.getMatch(m.id))?.status).toBe("returned");
    expect((await s.getItem(L.id))?.status).toBe("returned");
    expect((await s.getItem(F.id))?.status).toBe("returned");
  });

  it("does not match different categories", async () => {
    const s = getStore();
    const L = await s.createItem(lost({ title: "Phone", description: "black samsung phone" }));
    await processNewItem(L.id);
    const F = await s.createItem(found());
    await processNewItem(F.id);
    expect(await s.listMatchesFor(L.id)).toHaveLength(0);
  });
});
