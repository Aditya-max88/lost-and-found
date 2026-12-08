/**
 * Small, dependency-free security helpers used by the API routes.
 * Kept separate from the business logic so they can be unit-tested on their own.
 */

export type ImageType = { mime: string; ext: string };

/**
 * Identify an image from its first bytes ("magic numbers") instead of trusting the
 * browser-supplied MIME type, which an attacker controls. Returns null for anything
 * that is not a JPEG, PNG, WebP or GIF, so HTML/SVG/scripts can never be stored as a "photo".
 */
export function sniffImage(bytes: Uint8Array): ImageType | null {
  const b = (i: number) => bytes[i];
  if (bytes.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b(i) === v))
    return { mime: "image/png", ext: "png" };
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(ascii(0, 6))) return { mime: "image/gif", ext: "gif" };
  return null;
}

type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __lfdRate?: Map<string, Bucket> };
const buckets = () => (g.__lfdRate ??= new Map());

/**
 * Fixed-window rate limiter kept in memory. On serverless hosts each instance has its own
 * window, so this is a speed bump against scripted abuse (spam reports, guessing quiz answers
 * or handoff codes), not a hard global quota.
 * Returns how many seconds the caller must wait, or 0 when the request is allowed.
 */
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): number {
  const map = buckets();
  const cur = map.get(key);
  if (!cur || cur.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    // Drop expired windows now and then so the map cannot grow without bound.
    if (map.size > 5000) for (const [k, v] of map) if (v.resetAt <= now) map.delete(k);
    return 0;
  }
  if (cur.count >= limit) return Math.ceil((cur.resetAt - now) / 1000);
  cur.count++;
  return 0;
}

export function resetRateLimits() {
  g.__lfdRate = undefined;
}

/** Best-effort client address behind Vercel's proxy (the first hop it records). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

/** Limits per action: [requests, window in ms]. */
export const LIMITS = {
  report: [8, 10 * 60_000],
  answers: [6, 10 * 60_000],
  handoff: [6, 10 * 60_000],
} as const satisfies Record<string, readonly [number, number]>;
