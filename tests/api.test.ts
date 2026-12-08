import { describe, it, expect, beforeEach } from "vitest";
import { resetMemoryStore } from "@/lib/store";
import { createReport, publicBoard, trackView, photoFor, stats } from "@/lib/api";
import { processNewItem, submitAnswers } from "@/lib/orchestrator";

const jpeg = () => new File([Buffer.from([0xff, 0xd8, 0xff, 0xd9])], "p.jpg", { type: "image/jpeg" });

function form(fields: Record<string, string>, photo?: File) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  if (photo) f.set("photo", photo);
  return f;
}

const lostForm = () =>
  form({ kind: "lost", title: "Black wallet", description: "black leather wallet", location: "Library", lostFrom: "2026-12-08T09:00:00Z", lostTo: "2026-12-08T11:00:00Z", reporterName: "Asha", contact: "asha@college.edu" });
const foundForm = () =>
  form({ kind: "found", title: "Wallet", description: "black wallet, Sharma library card inside, torn corner", location: "Library", foundAt: "2026-12-08T10:30:00Z", keptAt: "Security desk", reporterName: "Ravi", contact: "9876543210" }, jpeg());

describe("api layer", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetMemoryStore();
  });

  it("rejects bad reports", async () => {
    await expect(createReport(form({ kind: "stolen" }))).rejects.toMatchObject({ status: 400 });
    const noPhoto = foundForm();
    noPhoto.delete("photo");
    await expect(createReport(noPhoto)).rejects.toMatchObject({ status: 400 });
    const badPlace = lostForm();
    badPlace.set("location", "Mars");
    await expect(createReport(badPlace)).rejects.toMatchObject({ status: 400 });
  });

  it("public board never leaks private fields", async () => {
    const l = await createReport(lostForm());
    const f = await createReport(foundForm());
    await processNewItem(l.id);
    await processNewItem(f.id);
    const board = await publicBoard();
    expect(board).toHaveLength(2);
    const json = JSON.stringify(board);
    for (const leak of ["asha@college.edu", "9876543210", "Sharma", "torn", l.token, f.token, "photo"]) {
      expect(json).not.toContain(leak);
    }
  });

  it("tracking: unknown token 404, owner sees quiz, finder never sees the code", async () => {
    await expect(trackView("nope")).rejects.toMatchObject({ status: 404 });
    const l = await createReport(lostForm());
    const f = await createReport(foundForm());
    await processNewItem(l.id);
    await processNewItem(f.id);
    const owner = await trackView(l.token);
    expect(owner.role).toBe("owner");
    expect(owner.matches[0].questions).toHaveLength(3);
    await submitAnswers(owner.matches[0].id, l.token, ["Sharma library card", "torn corner", "Sharma"]);
    const ownerAfter = await trackView(l.token);
    expect(ownerAfter.matches[0].handoffCode).toMatch(/^[A-Z2-9]{6}$/);
    const finder = await trackView(f.token);
    expect(finder.role).toBe("finder");
    expect(JSON.stringify(finder)).not.toContain(ownerAfter.matches[0].handoffCode!);
    expect(JSON.stringify(finder)).not.toContain("asha@college.edu");
  });

  it("found photo is only for the finder or a verified owner", async () => {
    const l = await createReport(lostForm());
    const f = await createReport(foundForm());
    await processNewItem(l.id);
    await processNewItem(f.id);
    await expect(photoFor(f.id, "stranger")).rejects.toMatchObject({ status: 403 });
    await expect(photoFor(f.id, l.token)).rejects.toMatchObject({ status: 403 }); // not verified yet
    expect((await photoFor(f.id, f.token)).mime).toBe("image/jpeg");
    const owner = await trackView(l.token);
    await submitAnswers(owner.matches[0].id, l.token, ["Sharma library card", "torn corner", "Sharma"]);
    expect((await photoFor(f.id, l.token)).mime).toBe("image/jpeg");
  });

  it("stats count items", async () => {
    await createReport(lostForm());
    expect((await stats()).openLost).toBe(1);
  });
});
