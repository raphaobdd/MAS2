import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  agentSettings,
  assessmentPlans,
  assessmentRuns,
  auditEvents,
  executionEvents,
  jobs,
  memberships,
  planApprovals,
} from "@/db/schema";
import { authorize, badRequest } from "@/lib/api";
import { canTransition, type RunState } from "@/lib/engine/definitions";
import { hashPlan } from "@/lib/engine/store";
import { can, type Role } from "@/lib/permissions";

const actionSchema = z.object({
  action: z.enum(["plan", "approve", "reject", "cancel"]),
  reason: z.string().max(500).optional(),
});
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const context = await authorize(
    request,
    parsed.data.action === "approve" || parsed.data.action === "reject"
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
        action === "approve" || action === "reject"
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
    if (action === "cancel") {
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
      const [setting] = await tx
        .select()
        .from(agentSettings)
        .where(
          and(
            eq(agentSettings.organizationId, context.organizationId),
            eq(agentSettings.agentId, "orchestrator"),
          ),
        );
      const provider = setting?.provider ?? "mock";
      if (
        provider === "openai" &&
        process.env.AI_EXTERNAL_EXECUTION_APPROVED !== "true"
      )
        return { error: "External AI is disabled", status: 403 };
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
          .set({ status: "APPROVED", jobId: job.id, updatedAt: new Date() })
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
