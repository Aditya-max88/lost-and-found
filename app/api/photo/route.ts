import { photoFor } from "@/lib/api";
import { FlowError } from "@/lib/orchestrator";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  try {
    const p = await photoFor(u.searchParams.get("item") ?? "", u.searchParams.get("token") ?? "");
    return new Response(new Uint8Array(p.bytes), {
      headers: { "Content-Type": p.mime, "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    return new Response(null, { status: err instanceof FlowError ? err.status : 500 });
  }
}
