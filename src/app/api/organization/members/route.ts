import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, memberships, organizations, user } from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";
import { canManageRole, type Role } from "@/lib/permissions";

const roleSchema = z.enum(["OWNER", "ADMIN", "ANALYST", "VIEWER"]);

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select({
      id: memberships.id,
      userId: memberships.userId,
      role: memberships.role,
      name: user.name,
      email: user.email,
      createdAt: memberships.createdAt,
    })
    .from(memberships)
    .innerJoin(user, eq(memberships.userId, user.id))
    .where(eq(memberships.organizationId, context.organizationId));
  return Response.json(rows);
}

export async function PATCH(request: Request) {
  const context = await authorize(request, "members.manage");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = z
    .object({ memberId: z.uuid(), role: roleSchema })
    .safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const result = await db().transaction(async (tx) => {
    await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, context.organizationId))
      .for("update");
    const [actor] = await tx
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(
          eq(memberships.organizationId, context.organizationId),
          eq(memberships.userId, context.userId),
        ),
      );
    if (!actor || (actor.role !== "OWNER" && actor.role !== "ADMIN"))
      return { error: "Forbidden", status: 403 };
    const [target] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.id, parsed.data.memberId),
          eq(memberships.organizationId, context.organizationId),
        ),
      );
    if (!target) return { error: "Member not found", status: 404 };
    if (
      !canManageRole(actor.role as Role, target.role as Role, parsed.data.role)
    )
      return { error: "Forbidden", status: 403 };
    if (target.role === "OWNER" && parsed.data.role !== "OWNER") {
      const owners = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.organizationId, context.organizationId),
            eq(memberships.role, "OWNER"),
          ),
        );
      if (owners.length <= 1)
        return { error: "Cannot remove the last owner", status: 409 };
    }
    const [updated] = await tx
      .update(memberships)
      .set({ role: parsed.data.role })
      .where(eq(memberships.id, target.id))
      .returning();
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "member.role.update",
      resource: "member",
      resourceId: target.id,
    });
    return { row: updated };
  });
  return "row" in result
    ? Response.json(result.row)
    : Response.json({ error: result.error }, { status: result.status });
}

export async function DELETE(request: Request) {
  const context = await authorize(request, "members.manage");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = z.object({ memberId: z.uuid() }).safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const result = await db().transaction(async (tx) => {
    await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, context.organizationId))
      .for("update");
    const [actor] = await tx
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(
          eq(memberships.organizationId, context.organizationId),
          eq(memberships.userId, context.userId),
        ),
      );
    if (!actor || (actor.role !== "OWNER" && actor.role !== "ADMIN"))
      return { error: "Forbidden", status: 403 };
    const [target] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.id, parsed.data.memberId),
          eq(memberships.organizationId, context.organizationId),
        ),
      );
    if (!target) return { error: "Member not found", status: 404 };
    if (!canManageRole(actor.role as Role, target.role as Role))
      return { error: "Forbidden", status: 403 };
    if (target.role === "OWNER") {
      const owners = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.organizationId, context.organizationId),
            eq(memberships.role, "OWNER"),
          ),
        );
      if (owners.length <= 1)
        return { error: "Cannot remove the last owner", status: 409 };
    }
    await tx.delete(memberships).where(eq(memberships.id, target.id));
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "member.remove",
      resource: "member",
      resourceId: target.id,
    });
    return { row: target };
  });
  return result.row
    ? Response.json({ removed: result.row.id })
    : Response.json({ error: result.error }, { status: result.status });
}
