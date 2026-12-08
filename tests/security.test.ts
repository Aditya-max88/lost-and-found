import { describe, it, expect, beforeEach } from "vitest";
import { clientIp, rateLimit, resetRateLimits, sniffImage, LIMITS } from "@/lib/security";
import { enforceLimit } from "@/lib/http";
import { createReport, photoFor } from "@/lib/api";
import { resetMemoryStore } from "@/lib/store";
import { POST as handoff } from "@/app/api/matches/[id]/handoff/route";
import nextConfig from "../next.config";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

describe("sniffImage", () => {
  it("recognises real image formats from their bytes", () => {
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))?.mime).toBe("image/jpeg");
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.ext).toBe("png");
    expect(sniffImage(ascii("RIFF\0\0\0\0WEBPVP8 "))?.mime).toBe("image/webp");
    expect(sniffImage(ascii("GIF89a"))?.mime).toBe("image/gif");
  });

  it("rejects anything else, including SVG and HTML", () => {
    expect(sniffImage(ascii("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(sniffImage(ascii("<!doctype html><html>"))).toBeNull();
    expect(sniffImage(bytes())).toBeNull();
    expect(sniffImage(bytes(0xff, 0xd8))).toBeNull();
  });
});

describe("rateLimit", () => {
  beforeEach(resetRateLimits);

  it("allows up to the limit, then asks the caller to wait until the window resets", () => {
    const t0 = 1_000_000;
    for (let n = 0; n < 3; n++) expect(rateLimit("k", 3, 60_000, t0)).toBe(0);
    expect(rateLimit("k", 3, 60_000, t0 + 1000)).toBe(59);
    expect(rateLimit("other", 3, 60_000, t0 + 1000)).toBe(0); // separate key, separate quota
    expect(rateLimit("k", 3, 60_000, t0 + 60_000)).toBe(0); // new window
  });

  it("enforceLimit throws a friendly 429 once a client is over quota", () => {
    const req = new Request("http://x/", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } });
    expect(clientIp(req)).toBe("1.2.3.4");
    for (let n = 0; n < LIMITS.report[0]; n++) enforceLimit(req, "report");
    expect(() => enforceLimit(req, "report")).toThrow(/Too many attempts/);
    try {
      enforceLimit(req, "report");
    } catch (err) {
      expect((err as { status: number }).status).toBe(429);
    }
  });
});

describe("handoff route", () => {
  beforeEach(() => {
    resetRateLimits();
    resetMemoryStore();
  });

  it("stops brute-forcing a handoff code after a few tries", async () => {
    const call = () =>
      handoff(
        new Request("http://x/api/matches/m1/handoff", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "5.6.7.8" },
          body: JSON.stringify({ token: "t", code: "AAAAAA" }),
        }),
        { params: Promise.resolve({ id: "m1" }) },
      );
    for (let n = 0; n < LIMITS.handoff[0]; n++) expect((await call()).status).toBe(400);
    expect((await call()).status).toBe(429);
  });

  it("rejects malformed bodies", async () => {
    const res = await handoff(new Request("http://x/", { method: "POST", body: "not json" }), {
      params: Promise.resolve({ id: "m1" }),
    });
    expect(res.status).toBe(400);
  });
});

describe("photo uploads", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetMemoryStore();
  });

  const found = (file: File) => {
    const f = new FormData();
    const fields = { kind: "found", title: "Bottle", location: "Library", foundAt: new Date().toISOString(), reporterName: "Ravi", contact: "ravi@x.edu" };
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    f.set("photo", file);
    return f;
  };

  it("refuses a file that claims to be an image but isn't", async () => {
    const fake = new File(["<svg><script>alert(1)</script></svg>"], "x.jpg", { type: "image/jpeg" });
    await expect(createReport(found(fake))).rejects.toMatchObject({ status: 400 });
  });

  it("stores a real PNG with its real type", async () => {
    const png = new File([bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)], "x.png", { type: "image/png" });
    const r = await createReport(found(png));
    expect((await photoFor(r.id, r.token)).mime).toBe("image/png");
  });
});

describe("security headers", () => {
  it("every page gets CSP, no-referrer, nosniff and frame protection", async () => {
    const rules = await nextConfig.headers!();
    const h = Object.fromEntries(rules[0].headers.map((x) => [x.key, x.value]));
    expect(rules[0].source).toBe("/:path*");
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(h["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(h["Referrer-Policy"]).toBe("no-referrer");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
  });
});
