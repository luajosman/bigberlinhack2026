import { ZodError } from "zod";
import { HttpError } from "@/lib/pipeline/incremental";
import { isValidVisitId } from "@/lib/store";

/** JSON error responses that never leak stack traces or file paths. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
    if (err instanceof ZodError) return Response.json({ error: "invalid request", issues: err.issues.map((i) => i.message) }, { status: 400 });
    console.error("[api]", err);
    return Response.json({ error: "internal error" }, { status: 500 });
  }
}

/** Refuses an upload before it is read into memory when it declares more than `max` bytes. */
export function assertBodySize(req: Request, max: number) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > max) throw new HttpError(413, `upload too large (at most ${Math.round(max / 1024 / 1024)} MB per request)`);
}

export function assertVisitId(id: string) {
  if (!isValidVisitId(id)) throw new HttpError(404, "visit not found");
}

export async function filesFrom(form: FormData, field: string): Promise<{ name: string; data: Buffer }[]> {
  const files = form.getAll(field).filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f);
  return Promise.all(files.map(async (f) => ({ name: f.name, data: Buffer.from(await f.arrayBuffer()) })));
}

/** Route params may or may not arrive percent-encoded; never throw on a stray "%". */
export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
