import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, organizations } from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const [row] = await db()
    .select()
    .from(organizations)
    .where(eq(organizations.id, context.organizationId));
  return Response.json({ ...row, role: context.role });
}

export async function PATCH(request: Request) {
  const context = await authorize(request, "organization.manage");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(1000).nullable().optional(),
      logoUrl: z.url().startsWith("https://").max(2048).nullable().optional(),
    })
    .refine((value) => Object.keys(value).length > 0)
    .safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const row = await db().transaction(async (tx) => {
    const [updated] = await tx
      .update(organizations)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(organizations.id, context.organizationId))
      .returning();
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "organization.update",
      resource: "organization",
      resourceId: context.organizationId,
    });
    return updated;
  });
  return Response.json(row);
}
