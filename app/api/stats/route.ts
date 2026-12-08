import { stats } from "@/lib/api";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return json(async () => {
    const { db: _db, ...pub } = await stats();
    return pub;
  });
}
