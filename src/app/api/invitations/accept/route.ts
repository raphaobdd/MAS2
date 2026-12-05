import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  auditEvents,
  invitations,
  memberships,
  organizations,
  session,
} from "@/db/schema";
import { badRequest, identity, unauthorized, unavailable } from "@/lib/api";

export async function POST(request: Request) {
  if (!process.env.DATABASE_URL) return unavailable();
  const current = await identity(request);
  if (!current) return unauthorized();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = z
    .object({ token: z.string().min(20).max(256) })
    .safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const hash = createHash("sha256").update(parsed.data.token).digest("hex");
  const result = await db().transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.tokenHash, hash),
          isNull(invitations.acceptedAt),
          gt(invitations.expiresAt, new Date()),
        ),
      )
      .for("update");
    if (!invite || invite.email !== current.email.toLowerCase()) return null;
    await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, invite.organizationId))
      .for("update");
    const [existing] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.organizationId, invite.organizationId),
          eq(memberships.userId, current.userId),
        ),
      );
    if (existing) return null;
    await tx.insert(memberships).values({
      organizationId: invite.organizationId,
      userId: current.userId,
      role: invite.role,
    });
    await tx
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(eq(invitations.id, invite.id));
    await tx
      .update(session)
      .set({ activeOrganizationId: invite.organizationId })
      .where(eq(session.id, current.sessionId));
    await tx.insert(auditEvents).values({
      organizationId: invite.organizationId,
      userId: current.userId,
      action: "invitation.accept",
      resource: "invitation",
      resourceId: invite.id,
    });
    return { organizationId: invite.organizationId };
  });
  return result
    ? Response.json(result)
    : Response.json(
        { error: "Invitation invalid, expired or already used" },
        { status: 400 },
      );
}
