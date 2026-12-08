import { describe, it, expect, beforeEach } from "vitest";
import { getStore, resetMemoryStore } from "@/lib/store";

const baseItem = {
  kind: "lost" as const,
  title: "Black wallet",
  description: "black leather wallet",
  location: "Library",
  reporterName: "Asha",
  contact: "9999999999",
  token: "tok-lost-1",
  status: "open" as const,
};

describe("memory store", () => {
  beforeEach(() => resetMemoryStore());

  it("creates, reads, finds by token and updates items", async () => {
    const s = getStore();
    const item = await s.createItem(baseItem);
    expect(item.id).toBeTruthy();
    expect((await s.getItem(item.id))?.title).toBe("Black wallet");
    expect((await s.getItemByToken("tok-lost-1"))?.id).toBe(item.id);
    expect(await s.getItemByToken("nope")).toBeNull();
    await s.updateItem(item.id, { status: "matched" });
    expect((await s.getItem(item.id))?.status).toBe("matched");
    expect(await s.listItems("lost", "open")).toHaveLength(0);
    expect(await s.listItems("lost")).toHaveLength(1);
  });

  it("finds matches by lost or found id", async () => {
    const s = getStore();
    const m = await s.createMatch({
      lostId: "L", foundId: "F", score: 80, parts: { appearance: 80, location: 80, time: 80 },
      reasons: [], status: "pending_verification", questions: [], attempts: 0,
    });
    expect(await s.listMatchesFor("L")).toHaveLength(1);
    expect(await s.listMatchesFor("F")).toHaveLength(1);
    await s.updateMatch(m.id, { attempts: 1 });
    expect((await s.getMatch(m.id))?.attempts).toBe(1);
  });

  it("returns the log newest first and stores photos", async () => {
    const s = getStore();
    await s.log("Intake", "first", "a");
    await new Promise((r) => setTimeout(r, 5));
    await s.log("Matcher", "second", "b", true);
    const log = await s.listLog(10);
    expect(log[0].action).toBe("second");
    expect(log[0].fallback).toBe(true);
    await s.putPhoto("x.jpg", Buffer.from("hi"), "image/jpeg");
    expect((await s.getPhoto("x.jpg"))?.mime).toBe("image/jpeg");
    expect(await s.getPhoto("missing.jpg")).toBeNull();
  });

  it("keeps notes per item", async () => {
    const s = getStore();
    await s.addNote("A", "hello");
    await s.addNote("B", "other");
    expect((await s.listNotes("A")).map((n) => n.text)).toEqual(["hello"]);
  });
});
