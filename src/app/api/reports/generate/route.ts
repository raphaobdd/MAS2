import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  agentRuns,
  assessmentRuns,
  assessments,
  assets,
  auditEvents,
  evidenceRecords,
  findings,
  organizations,
  reports,
  reportVersions,
  toolRuns,
} from "@/db/schema";
import { authorize, badRequest, parseJsonBody } from "@/lib/api";
import { hashPlan } from "@/lib/engine/store";
import { type ReportSnapshot, reportText } from "@/lib/reporting";
import { localizedKnowledge } from "@/lib/security/knowledge";

const input = z.object({
  assessmentId: z.uuid(),
  reportId: z.uuid().optional(),
  type: z.enum(["Executive", "Technical"]),
  language: z.enum(["pt-BR", "en"]).default("pt-BR"),
});
export async function POST(request: Request) {
  const context = await authorize(request, "reports.write");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = input.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const result = await db().transaction(
    async (tx) => {
      const [assessment] = await tx
        .select()
        .from(assessments)
        .where(
          and(
            eq(assessments.id, parsed.data.assessmentId),
            eq(assessments.organizationId, context.organizationId),
          ),
        );
      if (!assessment) return { error: "Assessment not found", status: 404 };
      const [[organization], [asset]] = await Promise.all([
        tx
          .select({ name: organizations.name })
          .from(organizations)
          .where(eq(organizations.id, context.organizationId)),
        tx
          .select()
          .from(assets)
          .where(
            and(
              eq(assets.id, assessment.assetId),
              eq(assets.organizationId, context.organizationId),
            ),
          ),
      ]);
      if (!organization || !asset)
        return { error: "Asset or organization missing", status: 409 };
      const [run] = await tx
        .select()
        .from(assessmentRuns)
        .where(
          and(
            eq(assessmentRuns.organizationId, context.organizationId),
            eq(assessmentRuns.assessmentId, assessment.id),
          ),
        )
        .orderBy(desc(assessmentRuns.createdAt))
        .limit(1);
      const [record, toolRows, evidenceRows, agentRows] = await Promise.all([
        tx
          .select()
          .from(findings)
          .where(
            and(
              eq(findings.organizationId, context.organizationId),
              eq(findings.assessmentId, assessment.id),
            ),
          )
          .orderBy(desc(findings.severity), findings.id),
        run
          ? tx
              .select()
              .from(toolRuns)
              .where(
                and(
                  eq(toolRuns.organizationId, context.organizationId),
                  eq(toolRuns.runId, run.id),
                ),
              )
          : Promise.resolve([]),
        run
          ? tx
              .select()
              .from(evidenceRecords)
              .where(
                and(
                  eq(evidenceRecords.organizationId, context.organizationId),
                  eq(evidenceRecords.runId, run.id),
                ),
              )
          : Promise.resolve([]),
        run
          ? tx
              .select({ provider: agentRuns.provider })
              .from(agentRuns)
              .where(
                and(
                  eq(agentRuns.organizationId, context.organizationId),
                  eq(agentRuns.runId, run.id),
                ),
              )
          : Promise.resolve([]),
      ]);
      const snapshot: ReportSnapshot = {
        schemaVersion: 1,
        generatedAt: new Date().toISOString(),
        language: parsed.data.language,
        type: parsed.data.type,
        organization: { id: context.organizationId, name: organization.name },
        assessment: {
          id: assessment.id,
          name: assessment.name,
          createdAt: assessment.createdAt.toISOString(),
        },
        asset: {
          id: asset.id,
          name: asset.name,
          identifier: asset.identifier,
          criticality: asset.criticality,
        },
        run: run
          ? {
              id: run.id,
              objective: run.objective,
              mode: run.mode,
              scope: run.scopeUrl,
              startedAt: run.startedAt?.toISOString() ?? null,
              finishedAt: run.finishedAt?.toISOString() ?? null,
              status: run.status,
              mockProvider:
                agentRows.length > 0 &&
                agentRows.every((item) => item.provider === "mock"),
            }
          : null,
        tools: toolRows.map((item) => ({
          id: item.toolId,
          version: item.toolVersion,
          status: item.status,
        })),
        unavailableTools: ["web.passive_analysis (ZAP)"],
        findings: record.map((item) => ({
          id: item.id,
          title:
            localizedKnowledge(item.ruleId, parsed.data.language)?.title ??
            item.title,
          description:
            localizedKnowledge(item.ruleId, parsed.data.language)
              ?.description ?? item.description,
          category: item.category,
          location: item.location,
          severity: item.severity,
          severityRationale:
            localizedKnowledge(item.ruleId, parsed.data.language)
              ?.severityRationale ?? item.severityRationale,
          confidence: item.confidence,
          classification: item.classification,
          reviewState: item.reviewState,
          status: item.status,
          impact:
            localizedKnowledge(item.ruleId, parsed.data.language)?.impact ??
            item.impact,
          recommendation:
            localizedKnowledge(item.ruleId, parsed.data.language)
              ?.recommendation ?? item.recommendation,
          reference:
            localizedKnowledge(item.ruleId, parsed.data.language)?.reference ??
            null,
          limitation:
            localizedKnowledge(item.ruleId, parsed.data.language)?.limitation ??
            null,
          evidenceIds: item.evidenceIds,
        })),
        evidence: evidenceRows.map((item) => ({
          id: item.id,
          toolId: item.toolId,
          toolVersion: item.toolVersion,
          createdAt: item.createdAt.toISOString(),
          content: item.content,
          contentHash: item.contentHash,
          limitations: item.limitations,
        })),
        limitations: [
          "Evidence and findings reflect the database at generation time.",
          "Header absence alone is not an exploitable vulnerability.",
          "No active scanning or exploitation was performed.",
        ],
      };
      let report: typeof reports.$inferSelect;
      if (parsed.data.reportId) {
        const [existing] = await tx
          .select()
          .from(reports)
          .where(
            and(
              eq(reports.id, parsed.data.reportId),
              eq(reports.organizationId, context.organizationId),
            ),
          )
          .for("update");
        if (
          !existing ||
          existing.assessmentId !== assessment.id ||
          existing.type !== parsed.data.type
        )
          return {
            error: "Report does not match assessment and type",
            status: 409,
          };
        report = existing;
      } else {
        [report] = await tx
          .insert(reports)
          .values({
            organizationId: context.organizationId,
            ownerId: context.userId,
            assessmentId: assessment.id,
            name: `${parsed.data.type}: ${assessment.name}`.slice(0, 200),
            type: parsed.data.type,
            status: "Ready",
          })
          .returning();
      }
      const [last] = await tx
        .select({ version: reportVersions.version })
        .from(reportVersions)
        .where(
          and(
            eq(reportVersions.organizationId, context.organizationId),
            eq(reportVersions.reportId, report.id),
          ),
        )
        .orderBy(desc(reportVersions.version))
        .limit(1);
      const version = (last?.version ?? 0) + 1;
      const content = reportText(snapshot);
      const [created] = await tx
        .insert(reportVersions)
        .values({
          organizationId: context.organizationId,
          reportId: report.id,
          assessmentId: assessment.id,
          version,
          authorId: context.userId,
          language: parsed.data.language,
          type: parsed.data.type,
          snapshot,
          contentHash: hashPlan(snapshot),
          configuration: {
            templateVersion: 1,
            provider: "deterministic",
            generatedBy: "database_snapshot",
          },
        })
        .returning();
      await tx
        .update(reports)
        .set({ status: "Ready", content })
        .where(eq(reports.id, report.id));
      await tx.insert(auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "report.version.generate",
        resource: "report",
        resourceId: report.id,
      });
      return {
        reportId: report.id,
        versionId: created.id,
        version,
        contentHash: created.contentHash,
      };
    },
    { isolationLevel: "repeatable read" },
  );
  return "error" in result
    ? Response.json({ error: result.error }, { status: Number(result.status) })
    : Response.json(result, { status: 201 });
}
