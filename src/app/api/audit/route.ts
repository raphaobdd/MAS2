import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditEvents } from "@/db/schema";
import { authorize } from "@/lib/api";

export async function GET(request: Request) {
  const context = await authorize(request, "audit.read");
  if (context instanceof Response) return context;
  const rows = await db()
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.organizationId, context.organizationId))
    .orderBy(desc(auditEvents.createdAt))
    .limit(100);
  return Response.json(rows);
}
