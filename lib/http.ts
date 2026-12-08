import { FlowError } from "./orchestrator";
import { clientIp, LIMITS, rateLimit } from "./security";

/** Turn a handler's result or FlowError into a JSON response. */
export async function json<T>(fn: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof FlowError) return Response.json({ error: err.message }, { status: err.status });
    console.error(err);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Throw a 429 FlowError when this client (and optional resource) has used up its quota for `action`. */
export function enforceLimit(req: Request, action: keyof typeof LIMITS, resource = ""): void {
  const [limit, windowMs] = LIMITS[action];
  const wait = rateLimit(`${action}:${clientIp(req)}:${resource}`, limit, windowMs);
  if (wait > 0) {
    const mins = Math.max(1, Math.ceil(wait / 60));
    throw new FlowError(`Too many attempts. Please wait about ${mins} minute${mins === 1 ? "" : "s"} and try again.`, 429);
  }
}
