import { describe, it, expect, beforeAll } from "vitest";
import { intake } from "@/lib/agents/intake";
import { makeQuestions, grade } from "@/lib/agents/verifier";
import { scoreCandidates } from "@/lib/agents/matcher";
import { notifyText } from "@/lib/agents/notifier";
import { recoveryPlan } from "@/lib/agents/recovery";
import type { Item } from "@/lib/types";

beforeAll(() => {
  delete process.env.GEMINI_API_KEY; // force rule-based fallbacks
});

const item = (p: Partial<Item>): Item => ({
  id: "x", kind: "lost", title: "", description: "", location: "Library", reporterName: "A",
  contact: "c", token: "t", status: "open", createdAt: "2026-12-08T10:00:00Z", ...p,
});

describe("agents without AI (fallbacks)", () => {
  it("intake guesses category and colour from the description", async () => {
    const r = await intake(item({ title: "Wallet", description: "lost my brown leather wallet" }));
    expect(r.fallback).toBe(true);
    expect(r.publicFacts.category).toBe("wallet");
    expect(r.publicFacts.colour).toBe("brown");
    expect(r.secretFacts).toEqual([]);
  });

  it("makeQuestions returns exactly 3 questions", async () => {
    const found = item({ kind: "found", factsPublic: { category: "wallet", brand: "", colour: "brown", visibleText: "", marks: [], summary: "" }, factsSecret: ["has a library card for R. Sharma inside"] });
    const r = await makeQuestions(found);
    expect(r.questions).toHaveLength(3);
    expect(r.fallback).toBe(true);
  });

  it("grade fallback accepts answers that mention secret facts", async () => {
    const found = item({ kind: "found", factsSecret: ["library card for R. Sharma inside", "torn corner"] });
    const r = await grade(found, ["q1", "q2", "q3"], ["there is a library card with Sharma", "no idea", "the corner is torn"]);
    expect(r.correct).toEqual([true, false, true]);
  });

  it("matcher uses rule scores without AI", async () => {
    const lost = item({ id: "L", lostFrom: "2026-12-08T09:00:00Z", lostTo: "2026-12-08T11:00:00Z", factsPublic: { category: "wallet", brand: "", colour: "black", visibleText: "", marks: [], summary: "" } });
    const found = item({ id: "F", kind: "found", foundAt: "2026-12-08T10:30:00Z", factsPublic: { category: "wallet", brand: "", colour: "black", visibleText: "", marks: [], summary: "" } });
    const [r] = await scoreCandidates(lost, [found], new Map());
    expect(r.candidateId).toBe("F");
    expect(r.parts).toEqual({ appearance: 75, location: 100, time: 100 });
    expect(r.score).toBe(88);
    expect(r.fallback).toBe(true);
  });

  it("notifier and recovery always produce text", async () => {
    expect(await notifyText("match_owner", { itemTitle: "Wallet", score: 88 })).toContain("Wallet");
    const r = await recoveryPlan(item({ kind: "found", keptAt: "Security desk, Main Gate" }));
    expect(r.plan).toContain("Security desk, Main Gate");
  });
});
