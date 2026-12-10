import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  agentSettings,
  aiExecutionPolicies,
  aiProviderConfigs,
  assessmentPlans,
  assessmentRuns,
  assessments,
  assets,
  auditEvents,
  evidenceRecords,
  executionAuthorizations,
  executionEvents,
  jobs,
  memberships,
  planApprovals,
} from "@/db/schema";
import { defaultLimits, limitsSchema } from "@/lib/ai-config";
import { globalAiAllowed } from "@/lib/ai-policy";
import { authorize, badRequest, parseJsonBody } from "@/lib/api";
import {
  agentIds,
  canTransition,
  type RunState,
} from "@/lib/engine/definitions";
import { hashPlan } from "@/lib/engine/store";
import { can, type Role } from "@/lib/permissions";
import { normalizeScope } from "@/lib/security/network";
import { selectedTools } from "@/lib/security/registry";

const actionSchema = z.object({
  action: z.enum(["plan", "approve", "reject", "cancel", "revoke"]),
  reason: z.string().max(500).optional(),
  validMinutes: z.number().int().min(1).max(60).default(15),
  confirmExternalAiDataAndCharges: z.boolean().default(false),
});
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const context = await authorize(
    request,
    ["approve", "reject", "revoke"].includes(parsed.data.action)
      ? "assessment_runs.approve"
      : "assessments.create",
  );
  if (context instanceof Response) return context;
  const { id } = await params;
  const result = await db().transaction(async (tx) => {
    const [run] = await tx
      .select()
      .from(assessmentRuns)
      .where(
        and(
          eq(assessmentRuns.id, id),
          eq(assessmentRuns.organizationId, context.organizationId),
        ),
      )
      .for("update");
    if (!run) return { error: "Not found", status: 404 };
    const action = parsed.data.action;
    const [actor] = await tx
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(
          eq(memberships.organizationId, context.organizationId),
          eq(memberships.userId, context.userId),
        ),
      );
    const role = actor?.role as Role | undefined;
    if (
      !role ||
      !can(
        role,
        ["approve", "reject", "revoke"].includes(action)
          ? "assessment_runs.approve"
          : "assessments.create",
      )
    )
      return { error: "Forbidden", status: 403 };
    if (
      (action === "plan" || action === "cancel") &&
      run.requestedBy !== context.userId &&
      role !== "OWNER" &&
      role !== "ADMIN"
    )
      return {
        error: "Only the requester or an administrator can change this run",
        status: 403,
      };
    if (action === "revoke") {
      if (run.mode !== "technical")
        return { error: "Not a technical run", status: 409 };
      await tx
        .update(executionAuthorizations)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(executionAuthorizations.organizationId, context.organizationId),
            eq(executionAuthorizations.runId, id),
          ),
        );
      if (canTransition(run.status as RunState, "CANCELLED")) {
        await tx
          .update(assessmentRuns)
          .set({
            status: "CANCELLED",
            finishedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, id));
        if (run.jobId)
          await tx
            .update(jobs)
            .set({ status: "cancelled", leaseOwner: null, leaseUntil: null })
            .where(eq(jobs.id, run.jobId));
      }
    } else if (action === "cancel") {
      if (!canTransition(run.status as RunState, "CANCELLED"))
        return { error: "Cannot cancel this run", status: 409 };
      await tx
        .update(assessmentRuns)
        .set({
          status: "CANCELLED",
          finishedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(assessmentRuns.id, id));
      if (run.mode === "technical")
        await tx
          .update(executionAuthorizations)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(
                executionAuthorizations.organizationId,
                context.organizationId,
              ),
              eq(executionAuthorizations.runId, id),
            ),
          );
      if (run.jobId)
        await tx
          .update(jobs)
          .set({
            status: "cancelled",
            leaseOwner: null,
            leaseUntil: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(jobs.organizationId, context.organizationId),
              eq(jobs.id, run.jobId),
            ),
          );
    } else if (action === "plan") {
      if (!canTransition(run.status as RunState, "PLANNING"))
        return { error: "Cannot plan this run", status: 409 };
      const settings = await tx
        .select()
        .from(agentSettings)
        .where(eq(agentSettings.organizationId, context.organizationId));
      const [defaultProvider] = await tx
        .select()
        .from(aiProviderConfigs)
        .where(
          and(
            eq(aiProviderConfigs.organizationId, context.organizationId),
            eq(aiProviderConfigs.isDefault, true),
            eq(aiProviderConfigs.enabled, true),
          ),
        );
      const snapshot = Object.fromEntries(
        agentIds.map((agentId) => {
          const item = settings.find((entry) => entry.agentId === agentId);
          const inherited = item?.inheritDefault && defaultProvider;
          return [
            agentId,
            {
              provider: inherited
                ? defaultProvider.provider
                : (item?.provider ?? "mock"),
              model: inherited
                ? defaultProvider.model
                : (item?.model ?? "mock-v1"),
              limits: limitsSchema.parse(item?.limits ?? defaultLimits),
            },
          ];
        }),
      );
      const provider = snapshot.orchestrator.provider;
      if (run.mode === "technical") {
        if (!run.declaredAuthorization || !run.scopeUrl)
          return {
            error: "Technical authorization declaration missing",
            status: 409,
          };
        try {
          selectedTools(run.requestedCapabilities);
          normalizeScope(run.scopeUrl);
        } catch {
          return {
            error: "Invalid technical capabilities or scope",
            status: 409,
          };
        }
      }
      const external = Object.values(snapshot)
        .map((item) => item.provider)
        .filter((item) => item !== "mock");
      if (external.length) {
        if (!globalAiAllowed())
          return { error: "Global external AI lock is active", status: 403 };
        if (!parsed.data.confirmExternalAiDataAndCharges)
          return {
            error: "Explicit assessment data and billing consent required",
            status: 403,
          };
        const [policy] = await tx
          .select()
          .from(aiExecutionPolicies)
          .where(
            eq(aiExecutionPolicies.organizationId, context.organizationId),
          );
        const sources = await tx
          .select({ source: evidenceRecords.source })
          .from(evidenceRecords)
          .where(
            and(
              eq(evidenceRecords.organizationId, context.organizationId),
              eq(evidenceRecords.runId, id),
            ),
          );
        if (
          !policy?.enabled ||
          policy.revokedAt ||
          external.some(
            (provider) => !policy.allowedProviders.includes(provider),
          ) ||
          !policy.dataCategories.includes("objective") ||
          !policy.dataCategories.includes("asset_name") ||
          (sources.some((item) => item.source === "user_supplied") &&
            !policy.dataCategories.includes("supplied_evidence")) ||
          (run.mode === "technical" &&
            !policy.dataCategories.includes("technical_evidence")) ||
          (Object.entries(snapshot).some(
            ([agentId, item]) =>
              agentId !== "orchestrator" && item.provider !== "mock",
          ) &&
            !policy.dataCategories.includes("agent_results")) ||
          external.length > policy.maxCallsPerRun
        )
          return {
            error: "Organization AI policy does not authorize this assessment",
            status: 403,
          };
      }
      const [job] = await tx
        .insert(jobs)
        .values({
          organizationId: context.organizationId,
          ownerId: context.userId,
          kind: "assessment_plan",
          status: "queued",
          input: { runId: id },
          attempts: 0,
        })
        .returning();
      await tx
        .update(assessmentRuns)
        .set({
          status: "PLANNING",
          provider,
          agentConfigSnapshot: snapshot,
          aiDataAuthorizationAt: external.length ? new Date() : null,
          aiDataAuthorizationBy: external.length ? context.userId : null,
          jobId: job.id,
          updatedAt: new Date(),
        })
        .where(eq(assessmentRuns.id, id));
    } else {
      if (run.status !== "AWAITING_APPROVAL")
        return { error: "Plan is not awaiting approval", status: 409 };
      const [plan] = await tx
        .select()
        .from(assessmentPlans)
        .where(
          and(
            eq(assessmentPlans.organizationId, context.organizationId),
            eq(assessmentPlans.runId, id),
            eq(assessmentPlans.version, run.planVersion),
          ),
        );
      if (!plan || plan.hash !== hashPlan(plan.content))
        return { error: "Plan version changed", status: 409 };
      if (action === "approve" && run.mode === "technical") {
        if (!run.declaredAuthorization || !run.scopeUrl)
          return {
            error: "Technical authorization declaration missing",
            status: 409,
          };
        let scope: string;
        try {
          scope = normalizeScope(run.scopeUrl);
          selectedTools(run.requestedCapabilities);
        } catch {
          return {
            error: "Invalid technical scope or capabilities",
            status: 409,
          };
        }
        const [assessment] = await tx
          .select({ assetId: assessments.assetId })
          .from(assessments)
          .where(
            and(
              eq(assessments.id, run.assessmentId),
              eq(assessments.organizationId, context.organizationId),
            ),
          );
        const [asset] = assessment
          ? await tx
              .select({ identifier: assets.identifier, type: assets.type })
              .from(assets)
              .where(
                and(
                  eq(assets.id, assessment.assetId),
                  eq(assets.organizationId, context.organizationId),
                ),
              )
          : [];
        if (
          !asset ||
          !["web application", "api"].includes(asset.type.toLowerCase()) ||
          asset.identifier !== run.scopeUrl ||
          normalizeScope(asset.identifier) !== scope
        )
          return {
            error: "Asset identifier must match exact approved URL",
            status: 409,
          };
        await tx.insert(executionAuthorizations).values({
          organizationId: context.organizationId,
          runId: id,
          assetId: assessment.assetId,
          assetIdentifier: asset.identifier,
          scopeUrl: scope,
          capabilities: run.requestedCapabilities,
          approvedBy: context.userId,
          planVersion: run.planVersion,
          planHash: plan.hash,
          validUntil: new Date(Date.now() + parsed.data.validMinutes * 60000),
          maxRequests: run.requestedMaxRequests,
        });
      }
      await tx.insert(planApprovals).values({
        organizationId: context.organizationId,
        runId: id,
        planId: plan.id,
        planHash: plan.hash,
        decision: action === "approve" ? "APPROVED" : "REJECTED",
        approvedBy: context.userId,
      });
      if (action === "reject")
        await tx
          .update(assessmentRuns)
          .set({
            status: "REJECTED",
            finishedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, id));
      else {
        const [job] = await tx
          .insert(jobs)
          .values({
            organizationId: context.organizationId,
            ownerId: context.userId,
            kind: "assessment_execute",
            status: "queued",
            input: { runId: id },
            attempts: 0,
          })
          .returning();
        await tx
          .update(assessmentRuns)
          .set({
            status: "APPROVED",
            jobId: job.id,
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, id));
      }
    }
    await tx.insert(executionEvents).values({
      organizationId: context.organizationId,
      runId: id,
      kind: `run.${action}`,
      detail: { actorId: context.userId, planVersion: run.planVersion },
    });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: `assessment_run.${action}`,
      resource: "assessment_run",
      resourceId: id,
    });
    return {
      id,
      status:
        action === "approve"
          ? "APPROVED"
          : action === "reject"
            ? "REJECTED"
            : action === "plan"
              ? "PLANNING"
              : "CANCELLED",
    };
  });
  return "error" in result
    ? Response.json({ error: result.error }, { status: Number(result.status) })
    : Response.json(result);
}
