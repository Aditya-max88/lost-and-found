import { FlowError } from "./orchestrator";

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
