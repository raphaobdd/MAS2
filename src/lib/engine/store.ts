import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  agentMessages,
  agentRuns,
  aiProviderConfigs,
  aiUsage,
  assessmentPlans,
  assessmentRuns,
  auditEvents,
  evidenceRecords,
  executionAuthorizations,
  executionEvents,
  jobs,
  planApprovals,
  reports,
  toolRuns,
} from "@/db/schema";
import { defaultLimits, limitsSchema } from "@/lib/ai-config";
import { decryptCredential } from "@/lib/ai-credentials";
import { ensureExternalAiAllowed } from "@/lib/ai-policy";
import { generateReportContent } from "@/lib/report-orchestrator";
import {
  type AgentId,
  agentInputSchema,
  agents,
  limits,
  planSchema,
  schemas,
  validatePlan,
} from "./definitions";
import { type AgentInput, type ProviderKind, providers } from "./providers";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
}
export const hashPlan = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
export async function recordEvent(
  tx: Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0],
  organizationId: string,
  runId: string,
  kind: string,
  detail: Record<string, unknown> = {},
) {
  await tx
    .insert(executionEvents)
    .values({ organizationId, runId, kind, detail });
}
export async function runDetails(organizationId: string, runId: string) {
  const database = db();
  const [run] = await database
    .select()
    .from(assessmentRuns)
    .where(
      and(
        eq(assessmentRuns.id, runId),
        eq(assessmentRuns.organizationId, organizationId),
      ),
    );
  if (!run) return null;
  const [
    plans,
    approvals,
    agentsRows,
    evidence,
    events,
    usage,
    messages,
    jobRows,
  ] = await Promise.all([
    database
      .select()
      .from(assessmentPlans)
      .where(
        and(
          eq(assessmentPlans.organizationId, organizationId),
          eq(assessmentPlans.runId, runId),
        ),
      )
      .orderBy(desc(assessmentPlans.version)),
    database
      .select()
      .from(planApprovals)
      .where(
        and(
          eq(planApprovals.organizationId, organizationId),
          eq(planApprovals.runId, runId),
        ),
      ),
    database
      .select()
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.organizationId, organizationId),
          eq(agentRuns.runId, runId),
        ),
      )
      .orderBy(agentRuns.createdAt),
    database
      .select({
        id: evidenceRecords.id,
        source: evidenceRecords.source,
        content: evidenceRecords.content,
        createdAt: evidenceRecords.createdAt,
      })
      .from(evidenceRecords)
      .where(
        and(
          eq(evidenceRecords.organizationId, organizationId),
          eq(evidenceRecords.runId, runId),
        ),
      ),
    database
      .select()
      .from(executionEvents)
      .where(
        and(
          eq(executionEvents.organizationId, organizationId),
          eq(executionEvents.runId, runId),
        ),
      )
      .orderBy(executionEvents.createdAt),
    database
      .select()
      .from(aiUsage)
      .where(
        and(
          eq(aiUsage.organizationId, organizationId),
          eq(aiUsage.runId, runId),
        ),
      ),
    database
      .select()
      .from(agentMessages)
      .where(
        and(
          eq(agentMessages.organizationId, organizationId),
          eq(agentMessages.runId, runId),
        ),
      )
      .orderBy(agentMessages.createdAt),
    run.jobId
      ? database
          .select()
          .from(jobs)
          .where(
            and(
              eq(jobs.organizationId, organizationId),
              eq(jobs.id, run.jobId),
            ),
          )
      : Promise.resolve([]),
  ]);
  const reportId = jobRows[0]?.result?.reportId;
  const [technicalTools, authorizations] = await Promise.all([
    database
      .select()
      .from(toolRuns)
      .where(
        and(
          eq(toolRuns.organizationId, organizationId),
          eq(toolRuns.runId, runId),
        ),
      )
      .orderBy(toolRuns.createdAt),
    database
      .select()
      .from(executionAuthorizations)
      .where(
        and(
          eq(executionAuthorizations.organizationId, organizationId),
          eq(executionAuthorizations.runId, runId),
        ),
      ),
  ]);
  const reportRows = reportId
    ? await database
        .select()
        .from(reports)
        .where(
          and(
            eq(reports.organizationId, organizationId),
            eq(reports.id, reportId),
          ),
        )
    : [];
  return {
    run,
    plans,
    approvals,
    agentRuns: agentsRows,
    evidence,
    events,
    usage,
    messages,
    report: reportRows[0] ?? null,
    toolRuns: technicalTools,
    authorization: authorizations[0] ?? null,
  };
}
export async function executeAgent(
  agentId: AgentId,
  run: typeof assessmentRuns.$inferSelect,
  input: AgentInput,
  model: string,
  providerKind: ProviderKind,
  workerId: string,
  leaseEpoch: number,
  signal: AbortSignal,
  verify: () => Promise<boolean>,
) {
  agentInputSchema.parse(input);
  if (!(await verify())) throw new Error("Lease lost or run cancelled");
  const provider = providers[providerKind];
  if (!provider) throw new Error("Unsupported provider");
  const database = db();
  const snapshot = run.agentConfigSnapshot as Record<
    string,
    { limits?: unknown }
  > | null;
  const options = limitsSchema.parse(
    snapshot?.[agentId]?.limits ?? defaultLimits,
  );
  const priorCalls = await database
    .select({ id: agentRuns.id, status: agentRuns.status })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.organizationId, run.organizationId),
        eq(agentRuns.runId, run.id),
        eq(agentRuns.agentId, agentId),
      ),
    );
  if (
    priorCalls.length >= options.maxCalls ||
    priorCalls.filter((item) => item.status === "FAILED").length >=
      options.maxAttempts
  )
    throw new Error("Agent call or attempt limit reached");
  let apiKey: string | undefined;
  if (providerKind !== "mock") {
    await ensureExternalAiAllowed(run, providerKind, input);
    const [configuration] = await database
      .select()
      .from(aiProviderConfigs)
      .where(
        and(
          eq(aiProviderConfigs.organizationId, run.organizationId),
          eq(aiProviderConfigs.provider, providerKind),
        ),
      );
    if (!configuration?.enabled || !configuration.encryptedKey)
      throw new Error("Configured AI provider is unavailable");
    apiKey = decryptCredential(
      configuration.encryptedKey,
      run.organizationId,
      providerKind,
    );
  }
  const row = await database.transaction(async (tx) => {
    const [created] = await tx
      .insert(agentRuns)
      .values({
        organizationId: run.organizationId,
        runId: run.id,
        agentId,
        instructionVersion: agents[agentId].instructionVersion,
        provider: provider.kind,
        model,
        status: "RUNNING",
        input: {
          objective: input.objective,
          assetName: input.assetName,
          evidenceIds: input.evidence.map((e) => e.id),
        },
      })
      .returning();
    await tx.insert(agentMessages).values({
      organizationId: run.organizationId,
      runId: run.id,
      agentRunId: created.id,
      kind: "input",
      content: {
        objective: input.objective,
        assetName: input.assetName,
        evidenceIds: input.evidence.map((e) => e.id),
      },
    });
    await recordEvent(tx, run.organizationId, run.id, "agent.started", {
      agentId,
    });
    return created;
  });
  try {
    if (providerKind !== "mock")
      await ensureExternalAiAllowed(run, providerKind, input, true);
    const timeout = AbortSignal.timeout(options.timeoutMs);
    const combined = AbortSignal.any([signal, timeout]);
    const result = await provider.run(
      agentId,
      model,
      input,
      combined,
      apiKey,
      options,
    );
    const output = schemas[agentId].parse(result.output);
    const allowedEvidence = new Set(input.evidence.map((item) => item.id));
    if (
      agentId === "security" &&
      schemas.security
        .parse(output)
        .observations.some((item) =>
          item.evidenceIds.some((id) => !allowedEvidence.has(id)),
        )
    )
      throw new Error("Agent referenced unknown evidence");
    if (agentId === "validation") {
      const prior = schemas.security.parse(input.prior);
      if (
        schemas.validation
          .parse(output)
          .results.some(
            (item) =>
              item.evidenceIds.some((id) => !allowedEvidence.has(id)) ||
              !prior.observations.some(
                (observation) => observation.statement === item.statement,
              ),
          )
      )
        throw new Error(
          "Validation output is not grounded in supplied observations",
        );
    }
    if (agentId === "report") {
      const facts = (
        input.prior as { facts?: { findings?: { id: string }[] } } | undefined
      )?.facts;
      const allowed = new Set((facts?.findings ?? []).map((item) => item.id));
      if (
        schemas.report.parse(output).findingIds.some((id) => !allowed.has(id))
      )
        throw new Error("Report referenced unknown finding");
    }
    if (!(await verify())) throw new Error("Lease lost or run cancelled");
    await database.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(assessmentRuns)
        .where(eq(assessmentRuns.id, run.id))
        .for("update");
      if (!current || current.status === "CANCELLED")
        throw new Error("Run cancelled");
      const [lease] = current.jobId
        ? await tx
            .select({
              leaseOwner: jobs.leaseOwner,
              status: jobs.status,
              leaseEpoch: jobs.leaseEpoch,
              leaseUntil: jobs.leaseUntil,
            })
            .from(jobs)
            .where(eq(jobs.id, current.jobId))
            .for("update")
        : [];
      if (
        lease?.leaseOwner !== workerId ||
        lease.status !== "running" ||
        lease.leaseEpoch !== leaseEpoch ||
        !lease.leaseUntil ||
        lease.leaseUntil <= new Date()
      )
        throw new Error("Lease lost");
      await tx
        .update(agentRuns)
        .set({
          status: "COMPLETED",
          output,
          durationMs: result.durationMs,
          finishedAt: new Date(),
        })
        .where(eq(agentRuns.id, row.id));
      await tx.insert(aiUsage).values({
        organizationId: run.organizationId,
        runId: run.id,
        agentRunId: row.id,
        provider: provider.kind,
        model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        durationMs: result.durationMs,
        costStatus: "unavailable",
      });
      await tx.insert(auditEvents).values({
        organizationId: run.organizationId,
        userId: run.requestedBy,
        action: "ai.provider.use",
        resource: "assessment_run",
        resourceId: run.id,
      });
      await tx.insert(agentMessages).values({
        organizationId: run.organizationId,
        runId: run.id,
        agentRunId: row.id,
        kind: "output",
        content: output,
      });
      await recordEvent(tx, run.organizationId, run.id, "agent.completed", {
        agentId,
        durationMs: result.durationMs,
      });
    });
    return output;
  } catch (error) {
    await database
      .update(agentRuns)
      .set({
        status: "FAILED",
        error: "Agent output invalid or execution interrupted",
        finishedAt: new Date(),
      })
      .where(eq(agentRuns.id, row.id));
    throw error;
  }
}
export async function finishReport(
  run: typeof assessmentRuns.$inferSelect,
  output: unknown,
) {
  const parsed = schemas.report.parse(output);
  const base = await generateReportContent(`Assessment: ${run.objective}`, []);
  const content = `${base.content}\n\n## Evidence-only summary\n${parsed.summary}\n\n## Limitations\n${parsed.limitations.map((v) => `- ${v}`).join("\n")}\n\n## Recommendations\n${parsed.recommendations.map((v) => `- ${v}`).join("\n")}`;
  const [report] = await db()
    .insert(reports)
    .values({
      organizationId: run.organizationId,
      ownerId: run.requestedBy,
      name: `Assessment: ${run.objective.slice(0, 100)}`,
      type: "Technical",
      status: "Ready",
      content,
    })
    .returning();
  return report;
}
export { validatePlan, planSchema, limits };
