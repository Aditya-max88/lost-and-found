import { describe, it, expect } from "vitest";
import { parseReports } from "@/app/my-reports";

describe("saved reports on this device", () => {
  it("parses a saved list", () => {
    const r = [{ token: "t", kind: "lost", title: "Wallet", at: "2026-12-08T10:00:00Z" }];
    expect(parseReports(JSON.stringify(r))).toEqual(r);
  });

  it("never crashes on corrupted or unexpected storage", () => {
    expect(parseReports("not json")).toEqual([]);
    expect(parseReports('{"a":1}')).toEqual([]);
    expect(parseReports("")).toEqual([]);
  });
});
