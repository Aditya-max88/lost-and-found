import { describe, it, expect } from "vitest";
import { LOCATIONS, locationScore } from "@/lib/campus";
import { timeScore, combineScore, ruleAppearance } from "@/lib/scoring";
import { newHandoffCode, newToken } from "@/lib/codes";
import type { Facts } from "@/lib/types";

const facts = (p: Partial<Facts>): Facts => ({
  category: "", brand: "", colour: "", visibleText: "", marks: [], summary: "", ...p,
});

describe("campus locations", () => {
  it("has the campus list", () => {
    expect(LOCATIONS).toContain("Library");
    expect(LOCATIONS).toContain("Canteen");
  });
  it("scores same / nearby / elsewhere", () => {
    expect(locationScore("Library", "Library")).toBe(100);
    expect(locationScore("Library", "Block A")).toBe(60);
    expect(locationScore("Block A", "Library")).toBe(60);
    expect(locationScore("Library", "Sports Ground")).toBe(20);
  });
});

describe("timeScore", () => {
  const from = "2026-12-08T09:00:00Z";
  const to = "2026-12-08T11:00:00Z";
  it("is 100 inside the lost window", () => {
    expect(timeScore(from, to, "2026-12-08T10:00:00Z")).toBe(100);
  });
  it("decays linearly to 0 at 72 h outside", () => {
    expect(timeScore(from, to, "2026-12-09T23:00:00Z")).toBe(50); // 36 h after
    expect(timeScore(from, to, "2026-12-11T19:00:00Z")).toBe(0); // 80 h after
  });
  it("found before the item was lost scores 0", () => {
    expect(timeScore(from, to, "2026-12-05T10:00:00Z")).toBe(0);
  });
});

describe("combineScore", () => {
  it("weights 50/25/25", () => {
    expect(combineScore({ appearance: 80, location: 100, time: 100 })).toBe(90);
  });
});

describe("ruleAppearance", () => {
  it("category 50 + colour 25 + brand 25", () => {
    expect(ruleAppearance(facts({ category: "wallet", colour: "black" }), facts({ category: "Wallet", colour: "Black" }))).toBe(75);
    expect(ruleAppearance(facts({ category: "phone" }), facts({ category: "wallet" }))).toBe(0);
  });
});

describe("codes", () => {
  it("handoff code is 6 unambiguous uppercase chars", () => {
    for (let i = 0; i < 50; i++) expect(newHandoffCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
  it("token is long and url-safe", () => {
    expect(newToken()).toMatch(/^[A-Za-z0-9_-]{24,}$/);
  });
});
