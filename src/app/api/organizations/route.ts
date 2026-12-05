import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, memberships, organizations, session } from "@/db/schema";
import { badRequest, identity, unauthorized, unavailable } from "@/lib/api";

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
});

export async function GET(request: Request) {
  if (!process.env.DATABASE_URL) return unavailable();
  const current = await identity(request);
  if (!current) return unauthorized();
  const database = db();
  const rows = await database
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      logoUrl: organizations.logoUrl,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(organizations, eq(memberships.organizationId, organizations.id))
    .where(eq(memberships.userId, current.userId));
  const [selected] = await database
    .select({ id: session.activeOrganizationId })
    .from(session)
    .where(eq(session.id, current.sessionId));
  return Response.json({
    organizations: rows,
    activeOrganizationId: selected?.id ?? null,
  });
}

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
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const slugBase =
    parsed.data.name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "organization";
  const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
  const row = await db().transaction(async (tx) => {
    const [created] = await tx
      .insert(organizations)
      .values({
        name: parsed.data.name,
        description: parsed.data.description,
        slug,
        createdBy: current.userId,
      })
      .returning();
    await tx.insert(memberships).values({
      organizationId: created.id,
      userId: current.userId,
      role: "OWNER",
    });
    await tx
      .update(session)
      .set({ activeOrganizationId: created.id })
      .where(eq(session.id, current.sessionId));
    await tx.insert(auditEvents).values({
      organizationId: created.id,
      userId: current.userId,
      action: "organization.create",
      resource: "organization",
      resourceId: created.id,
    });
    return created;
  });
  return Response.json(row, { status: 201 });
}
