import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, invitations } from "@/db/schema";
import { activeContext, authorize, badRequest, forbidden } from "@/lib/api";
import { canManageRole, type Role } from "@/lib/permissions";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  if (context.role !== "OWNER" && context.role !== "ADMIN") return forbidden();
  const rows = await db()
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.role,
      expiresAt: invitations.expiresAt,
      acceptedAt: invitations.acceptedAt,
      createdAt: invitations.createdAt,
    })
    .from(invitations)
    .where(eq(invitations.organizationId, context.organizationId));
  return Response.json(rows);
}

export async function POST(request: Request) {
  const context = await authorize(request, "members.manage");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = z
    .object({
      email: z.email().max(320),
      role: z.enum(["OWNER", "ADMIN", "ANALYST", "VIEWER"]),
    })
    .safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  if (
    !canManageRole(
      context.role,
      parsed.data.role as Role,
      parsed.data.role as Role,
    )
  )
    return forbidden();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const row = await db().transaction(async (tx) => {
    const [created] = await tx
      .insert(invitations)
      .values({
        organizationId: context.organizationId,
        email: parsed.data.email.toLowerCase(),
        role: parsed.data.role,
        tokenHash,
        expiresAt,
        createdBy: context.userId,
      })
      .returning({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        expiresAt: invitations.expiresAt,
      });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "invitation.create",
      resource: "invitation",
      resourceId: created.id,
    });
    return created;
  });
  const base = process.env.BETTER_AUTH_URL ?? new URL(request.url).origin;
  return Response.json(
    {
      ...row,
      inviteUrl: new URL(
        `/invite?token=${encodeURIComponent(token)}`,
        base,
      ).toString(),
    },
    { status: 201 },
  );
}
