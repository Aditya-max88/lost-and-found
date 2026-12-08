import { describe, it, expect, beforeEach } from "vitest";
import { resetMemoryStore } from "@/lib/store";
import { createReport } from "@/lib/api";
import { isImage } from "@/lib/image";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";

const iso = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")];

describe("image check", () => {
  it("accepts real JPEG/PNG/WebP bytes and rejects others", () => {
    expect(isImage(Buffer.from(JPEG))).toBe(true);
    expect(isImage(Buffer.from(PNG))).toBe(true);
    expect(isImage(Buffer.from(WEBP))).toBe(true);
    expect(isImage(Buffer.from("<html><script>alert(1)</script>"))).toBe(false);
    expect(isImage(Buffer.from([]))).toBe(false);
  });

  it("a file that only claims to be an image is refused", async () => {
    resetMemoryStore();
    const f = new FormData();
    for (const [k, v] of Object.entries({ kind: "found", title: "Bottle", location: "Library", foundAt: iso(1), reporterName: "R", contact: "r@x.y" })) f.set(k, v);
    f.set("photo", new File(["<svg onload=alert(1)>"], "x.jpg", { type: "image/jpeg" }));
    await expect(createReport(f)).rejects.toMatchObject({ status: 400 });
  });
});

describe("rate limit", () => {
  beforeEach(() => resetRateLimits());
  it("allows a burst then blocks, per key", () => {
    for (let i = 0; i < 5; i++) expect(rateLimit("a", 5, 60_000)).toBe(true);
    expect(rateLimit("a", 5, 60_000)).toBe(false);
    expect(rateLimit("b", 5, 60_000)).toBe(true);
  });
});
