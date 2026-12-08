import { enforceLimit, json } from "@/lib/http";
import { FlowError, submitAnswers } from "@/lib/orchestrator";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return json(async () => {
    enforceLimit(req, "answers", id);
    const body = await req.json().catch(() => ({}));
    if (typeof body.token !== "string" || !Array.isArray(body.answers) || body.answers.length > 10) throw new FlowError("Bad request", 400);
    return submitAnswers(id, body.token, body.answers.map(String));
  });
}
