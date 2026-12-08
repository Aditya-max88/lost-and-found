import { stats } from "@/lib/api";
import { aiEnabled } from "@/lib/ai";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return json(async () => ({ ...(await stats()), ai: aiEnabled() }));
}
