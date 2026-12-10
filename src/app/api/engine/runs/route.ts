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
import { activeContext, authorize, badRequest, parseJsonBody } from "@/lib/api";
import { limits } from "@/lib/engine/definitions";
import { normalizeScope } from "@/lib/security/network";
import { registry, selectedTools } from "@/lib/security/registry";

const creation = z
  .object({
    name: z.string().trim().min(1).max(200),
    assetId: z.uuid(),
    objective: z.string().trim().min(10).max(limits.maxObjectiveChars),
    mode: z.enum(["evidence_only", "technical"]).default("evidence_only"),
    scopeUrl: z.url().optional(),
    requestedCapabilities: z.array(z.string()).max(4).default([]),
    declaredAuthorization: z.boolean().default(false),
    requestedMaxRequests: z.number().int().min(1).max(2).default(2),
    evidence: z
      .array(
        z.object({
          source: z.enum(["synthetic", "user_supplied"]),
          content: z.string().trim().min(1).max(limits.maxEvidenceChars),
        }),
      )
      .min(0)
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
    body = await parseJsonBody(request);
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = creation.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  if (parsed.data.mode === "technical") {
    try {
      if (!parsed.data.declaredAuthorization || !parsed.data.scopeUrl)
        throw new Error("Authorization declaration and exact scope required");
      normalizeScope(parsed.data.scopeUrl);
      const tools = selectedTools(parsed.data.requestedCapabilities);
      if (!tools.includes("web.http_metadata"))
        throw new Error("HTTP metadata capability required");
      if (
        tools.includes("web.tls_inspection") &&
        !parsed.data.scopeUrl.startsWith("https://")
      )
        throw new Error("TLS requires HTTPS");
      if (
        tools.reduce((count, id) => count + registry[id].maxRequests, 0) >
        parsed.data.requestedMaxRequests
      )
        throw new Error("Request limit too low");
    } catch (error) {
      return badRequest(
        error instanceof Error ? error.message : "Invalid technical scope",
      );
    }
  } else if (!parsed.data.evidence.length)
    return badRequest("Evidence required");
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
        mode: parsed.data.mode,
        scopeUrl:
          parsed.data.mode === "technical"
            ? normalizeScope(parsed.data.scopeUrl ?? "")
            : null,
        requestedCapabilities:
          parsed.data.mode === "technical"
            ? parsed.data.requestedCapabilities
            : [],
        declaredAuthorization: parsed.data.declaredAuthorization,
        requestedMaxRequests: parsed.data.requestedMaxRequests,
      })
      .returning();
    if (parsed.data.evidence.length)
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
        mode: parsed.data.mode,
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
