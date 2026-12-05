import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assets, auditEvents } from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";
import { assetInput, assetPatch } from "@/lib/asset-validation";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  const [row] = await db()
    .select()
    .from(assets)
    .where(
      and(eq(assets.id, id), eq(assets.organizationId, context.organizationId)),
    );
  return row
    ? Response.json(row)
    : Response.json({ error: "Not found" }, { status: 404 });
}

export async function PATCH(request: Request, { params }: Params) {
  const context = await authorize(request, "assets.write");
  if (context instanceof Response) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = assetPatch.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  try {
    const result = await db().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(assets)
        .where(
          and(
            eq(assets.id, id),
            eq(assets.organizationId, context.organizationId),
          ),
        )
        .for("update");
      if (!existing) return { error: "Not found", status: 404 };
      if (existing.archivedAt)
        return { error: "Archived assets cannot be edited", status: 409 };
      if (parsed.data.archived) {
        const [archived] = await tx
          .update(assets)
          .set({
            status: "Archived",
            archivedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(assets.id, id))
          .returning();
        await tx.insert(auditEvents).values({
          organizationId: context.organizationId,
          userId: context.userId,
          action: "asset.archive",
          resource: "asset",
          resourceId: id,
        });
        return { row: archived };
      }
      const candidate = assetInput.safeParse({ ...existing, ...parsed.data });
      if (!candidate.success)
        return { error: candidate.error.message, status: 400 };
      const [updated] = await tx
        .update(assets)
        .set({ ...candidate.data, updatedAt: new Date() })
        .where(eq(assets.id, id))
        .returning();
      await tx.insert(auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "asset.update",
        resource: "asset",
        resourceId: id,
      });
      return { row: updated };
    });
    return "row" in result
      ? Response.json(result.row)
      : Response.json({ error: result.error }, { status: result.status });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return Response.json(
        { error: "Identifier already exists in this organization" },
        { status: 409 },
      );
    throw error;
  }
}
