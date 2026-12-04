import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assessments, assets, connectors, findings } from "@/db/schema";
import { badRequest, owner, unauthorized, unavailable } from "@/lib/api";

type Params = { params: Promise<{ kind: string; id: string }> };
const statusSchemas = {
  assets: z.object({ status: z.enum(["Pending", "Monitored"]) }),
  assessments: z.object({
    status: z.enum(["Planned", "In review", "Completed"]),
    progress: z.number().int().min(0).max(100).optional(),
  }),
  findings: z.object({ status: z.enum(["Open", "In review", "Resolved"]) }),
};

export async function PATCH(request: Request, { params }: Params) {
  if (!process.env.DATABASE_URL) return unavailable();
  const userId = await owner(request);
  if (!userId) return unauthorized();
  const { kind, id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const database = db();
  if (kind === "connectors") {
    const parsed = z
      .object({ status: z.enum(["disabled", "enabled"]) })
      .safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [row] = await database
      .update(connectors)
      .set(parsed.data)
      .where(and(eq(connectors.id, id), eq(connectors.ownerId, userId)))
      .returning();
    return row
      ? Response.json(row)
      : Response.json({ error: "Not found" }, { status: 404 });
  }
  if (kind === "assets") {
    const parsed = statusSchemas.assets.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [row] = await database
      .update(assets)
      .set(parsed.data)
      .where(and(eq(assets.id, id), eq(assets.ownerId, userId)))
      .returning();
    return row
      ? Response.json(row)
      : Response.json({ error: "Not found" }, { status: 404 });
  }
  if (kind === "assessments") {
    const parsed = statusSchemas.assessments.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const progress =
      parsed.data.status === "Completed" ? 100 : parsed.data.progress;
    const [row] = await database
      .update(assessments)
      .set({ ...parsed.data, progress })
      .where(and(eq(assessments.id, id), eq(assessments.ownerId, userId)))
      .returning();
    return row
      ? Response.json(row)
      : Response.json({ error: "Not found" }, { status: 404 });
  }
  if (kind === "findings") {
    const parsed = statusSchemas.findings.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [row] = await database
      .update(findings)
      .set(parsed.data)
      .where(and(eq(findings.id, id), eq(findings.ownerId, userId)))
      .returning();
    return row
      ? Response.json(row)
      : Response.json({ error: "Not found" }, { status: 404 });
  }
  return badRequest("Unknown resource");
}
