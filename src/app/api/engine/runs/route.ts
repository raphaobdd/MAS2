import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  assessmentRuns,
  assessments,
  assets,
  auditEvents,
  evidenceRecords,
  executionEvents,
} from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";
import { limits } from "@/lib/engine/definitions";

const creation = z
  .object({
    name: z.string().trim().min(1).max(200),
    assetId: z.uuid(),
    objective: z.string().trim().min(10).max(limits.maxObjectiveChars),
    evidence: z
      .array(
        z.object({
          source: z.enum(["synthetic", "user_supplied"]),
          content: z.string().trim().min(1).max(limits.maxEvidenceChars),
        }),
      )
      .min(1)
      .max(limits.maxEvidence),
  })
  .refine(
    (value) =>
      value.evidence.reduce(
        (sum, item) => sum + item.content.length,
        value.objective.length,
      ) <= limits.maxInputChars,
    "Combined input is too large",
  );
export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select()
    .from(assessmentRuns)
    .where(eq(assessmentRuns.organizationId, context.organizationId))
    .orderBy(desc(assessmentRuns.createdAt))
    .limit(100);
  return Response.json(rows);
}
export async function POST(request: Request) {
  const context = await authorize(request, "assessments.create");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = creation.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const database = db();
  const [asset] = await database
    .select({ id: assets.id, name: assets.name })
    .from(assets)
    .where(
      and(
        eq(assets.id, parsed.data.assetId),
        eq(assets.organizationId, context.organizationId),
        isNull(assets.archivedAt),
      ),
    );
  if (!asset)
    return badRequest(
      "Asset does not belong to this organization or is archived",
    );
  const result = await database.transaction(async (tx) => {
    const [assessment] = await tx
      .insert(assessments)
      .values({
        organizationId: context.organizationId,
        ownerId: context.userId,
        assetId: asset.id,
        name: parsed.data.name,
        status: "Planned",
      })
      .returning();
    const [run] = await tx
      .insert(assessmentRuns)
      .values({
        organizationId: context.organizationId,
        assessmentId: assessment.id,
        requestedBy: context.userId,
        objective: parsed.data.objective,
      })
      .returning();
    await tx.insert(evidenceRecords).values(
      parsed.data.evidence.map((item) => ({
        organizationId: context.organizationId,
        runId: run.id,
        submittedBy: context.userId,
        source: item.source,
        content: item.content,
      })),
    );
    await tx.insert(executionEvents).values({
      organizationId: context.organizationId,
      runId: run.id,
      kind: "run.created",
      detail: {
        evidenceCount: parsed.data.evidence.length,
        mode: "evidence_only",
      },
    });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "assessment_run.create",
      resource: "assessment_run",
      resourceId: run.id,
    });
    return { assessment, run };
  });
  return Response.json(result, { status: 201 });
}
