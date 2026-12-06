import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assessments, auditEvents, findings } from "@/db/schema";
import { authorize, badRequest } from "@/lib/api";

type Params = { params: Promise<{ kind: string; id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { kind, id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  if (kind !== "assessments" && kind !== "findings")
    return Response.json({ error: "Operation unavailable" }, { status: 405 });
  if (kind === "findings")
    return Response.json(
      { error: "Use /api/findings/{id} for reviewed transitions" },
      { status: 410 },
    );
  const context = await authorize(
    request,
    kind === "assessments" ? "assessments.update" : "findings.write",
  );
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  if (kind === "assessments") {
    const parsed = z
      .object({
        status: z.enum(["Planned", "In review", "Completed"]),
        progress: z.number().int().min(0).max(100).optional(),
      })
      .safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const row = await db().transaction(async (tx) => {
      const [updated] = await tx
        .update(assessments)
        .set({
          ...parsed.data,
          progress:
            parsed.data.status === "Completed" ? 100 : parsed.data.progress,
        })
        .where(
          and(
            eq(assessments.id, id),
            eq(assessments.organizationId, context.organizationId),
          ),
        )
        .returning();
      if (updated)
        await tx.insert(auditEvents).values({
          organizationId: context.organizationId,
          userId: context.userId,
          action: "assessment.update",
          resource: "assessment",
          resourceId: id,
        });
      return updated;
    });
    return row
      ? Response.json(row)
      : Response.json({ error: "Not found" }, { status: 404 });
  }
  const parsed = z
    .object({ status: z.enum(["Open", "In review", "Resolved"]) })
    .safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const row = await db().transaction(async (tx) => {
    const [updated] = await tx
      .update(findings)
      .set(parsed.data)
      .where(
        and(
          eq(findings.id, id),
          eq(findings.organizationId, context.organizationId),
        ),
      )
      .returning();
    if (updated)
      await tx.insert(auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "finding.update",
        resource: "finding",
        resourceId: id,
      });
    return updated;
  });
  return row
    ? Response.json(row)
    : Response.json({ error: "Not found" }, { status: 404 });
}
