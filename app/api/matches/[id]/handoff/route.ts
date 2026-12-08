import { enforceLimit, json } from "@/lib/http";
import { confirmHandoff, FlowError } from "@/lib/orchestrator";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return json(async () => {
    enforceLimit(req, "handoff", id);
    const body = await req.json().catch(() => ({}));
    if (typeof body.token !== "string" || typeof body.code !== "string") throw new FlowError("Bad request", 400);
    const ok = await confirmHandoff(id, body.token, body.code);
    if (!ok) throw new FlowError("That code doesn't match. Ask the owner to check their tracking page.", 400);
    return { ok };
  });
}
