import { json } from "@/lib/http";
import { confirmHandoff, FlowError } from "@/lib/orchestrator";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return json(async () => {
    if (!rateLimit(clientKey(req, "handoff"), 10, 10 * 60_000)) throw new FlowError("Too many attempts. Please wait a few minutes.", 429);
    const body = await req.json().catch(() => ({}));
    if (typeof body.token !== "string" || typeof body.code !== "string") throw new FlowError("Bad request", 400);
    const ok = await confirmHandoff(id, body.token, body.code);
    if (!ok) throw new FlowError("That code doesn't match. Ask the owner to check their tracking page.", 400);
    return { ok };
  });
}
