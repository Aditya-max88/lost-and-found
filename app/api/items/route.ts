import { after } from "next/server";
import { createReport, publicBoard } from "@/lib/api";
import { enforceLimit, json } from "@/lib/http";
import { processNewItem } from "@/lib/orchestrator";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  return json(publicBoard);
}

export async function POST(req: Request) {
  return json(async () => {
    enforceLimit(req, "report");
    const { id, token } = await createReport(await req.formData());
    // Agents run after the reporter already has their tracking link.
    after(async () => {
      try {
        await processNewItem(id);
      } catch (err) {
        console.error("agent chain failed", err);
        await getStore().log("Intake", "Hit a snag", "One report couldn't be processed right now.", true);
      }
    });
    return { token };
  });
}
