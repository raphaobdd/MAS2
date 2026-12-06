import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { evidenceRecords, findings } from "@/db/schema";
import { activeContext, badRequest } from "@/lib/api";
import { evidenceIntegrity } from "@/lib/finding-policy";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  const [evidence] = await db()
    .select()
    .from(evidenceRecords)
    .where(
      and(
        eq(evidenceRecords.id, id),
        eq(evidenceRecords.organizationId, context.organizationId),
        eq(evidenceRecords.provenance, "authorized_tool"),
      ),
    );
  if (!evidence) return Response.json({ error: "Not found" }, { status: 404 });
  const related = await db()
    .select({
      id: findings.id,
      title: findings.title,
      severity: findings.severity,
    })
    .from(findings)
    .where(
      and(
        eq(findings.organizationId, context.organizationId),
        sql`${id}::uuid = ANY(${findings.evidenceIds})`,
      ),
    );
  return Response.json({
    ...evidence,
    integrity: evidenceIntegrity(evidence.content, evidence.contentHash),
    relatedFindings: related,
  });
}
