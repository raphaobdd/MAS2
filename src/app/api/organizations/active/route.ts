import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { memberships, session } from "@/db/schema";
import {
  badRequest,
  forbidden,
  identity,
  unauthorized,
  unavailable,
} from "@/lib/api";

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
  const parsed = z.object({ organizationId: z.uuid() }).safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const database = db();
  const [member] = await database
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, parsed.data.organizationId),
        eq(memberships.userId, current.userId),
      ),
    );
  if (!member) return forbidden();
  await database
    .update(session)
    .set({ activeOrganizationId: parsed.data.organizationId })
    .where(
      and(
        eq(session.id, current.sessionId),
        eq(session.userId, current.userId),
      ),
    );
  return Response.json({ activeOrganizationId: parsed.data.organizationId });
}
