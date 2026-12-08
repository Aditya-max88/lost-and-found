import { after } from "next/server";
import { createReport, publicBoard } from "@/lib/api";
import { json } from "@/lib/http";
import { processNewItem } from "@/lib/orchestrator";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  return json(publicBoard);
}

export async function POST(req: Request) {
  return json(async () => {
    const { id, token } = await createReport(await req.formData());
    // Agents run after the reporter already has their tracking link.
    after(async () => {
      try {
        await processNewItem(id);
      } catch (err) {
        console.error("agent chain failed", err);
        await getStore().log("Orchestrator", "Agent chain error", "Something failed while processing a report; it will be retried with the next report.", true);
      }
    });
    return { token };
  });
}
