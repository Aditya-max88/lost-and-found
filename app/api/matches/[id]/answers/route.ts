import { json } from "@/lib/http";
import { FlowError, submitAnswers } from "@/lib/orchestrator";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return json(async () => {
    if (!rateLimit(clientKey(req, "answers"), 6, 10 * 60_000)) throw new FlowError("Too many attempts. Please wait a few minutes.", 429);
    const body = await req.json().catch(() => ({}));
    if (typeof body.token !== "string" || !Array.isArray(body.answers)) throw new FlowError("Bad request", 400);
    return submitAnswers(id, body.token, body.answers.map(String));
  });
}
