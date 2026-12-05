import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, jobs, reports } from "@/db/schema";
import { authorize, badRequest } from "@/lib/api";

export async function POST(request: Request) {
  const context = await authorize(request, "jobs.create");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = z
    .object({ kind: z.literal("report"), reportId: z.uuid() })
    .safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const database = db();
  const [report] = await database
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.id, parsed.data.reportId),
        eq(reports.organizationId, context.organizationId),
      ),
    );
  if (!report) return badRequest("Report not found in organization");
  const job = await database.transaction(async (tx) => {
    const [created] = await tx
      .insert(jobs)
      .values({
        organizationId: context.organizationId,
        ownerId: context.userId,
        kind: "report",
        input: { reportId: report.id },
      })
      .returning();
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "report.generate.request",
      resource: "job",
      resourceId: created.id,
    });
    return created;
  });
  return Response.json(job, { status: 201 });
}
