import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  assessmentPlans,
  assessmentRuns,
  assessments,
  assets,
  evidenceRecords,
  executionAuthorizations,
  findingHistory,
  findings,
  jobs,
  toolRuns,
} from "@/db/schema";
import { hashPlan } from "@/lib/engine/store";
import { findingFingerprint } from "@/lib/finding-policy";
import { knowledge } from "./knowledge";
import { normalizeScope, resolveDestination } from "./network";
import { registry, selectedTools } from "./registry";

const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
type Run = typeof assessmentRuns.$inferSelect;
export async function executeTechnical(
  run: Run,
  jobId: string,
  workerId: string,
  epoch: number,
  signal: AbortSignal,
) {
  if (run.mode !== "technical") return;
  const database = db();
  const [auth] = await database
    .select()
    .from(executionAuthorizations)
    .where(
      and(
        eq(executionAuthorizations.organizationId, run.organizationId),
        eq(executionAuthorizations.runId, run.id),
      ),
    );
  const [plan] = await database
    .select()
    .from(assessmentPlans)
    .where(
      and(
        eq(assessmentPlans.organizationId, run.organizationId),
        eq(assessmentPlans.runId, run.id),
        eq(assessmentPlans.version, run.planVersion),
      ),
    );
  const [assessment] = await database
    .select()
    .from(assessments)
    .where(
      and(
        eq(assessments.organizationId, run.organizationId),
        eq(assessments.id, run.assessmentId),
      ),
    );
  const [asset] = assessment
    ? await database
        .select()
        .from(assets)
        .where(
          and(
            eq(assets.organizationId, run.organizationId),
            eq(assets.id, assessment.assetId),
          ),
        )
    : [];
  if (
    !auth ||
    !plan ||
    !asset ||
    auth.assetId !== asset.id ||
    auth.assetIdentifier !== asset.identifier ||
    auth.scopeUrl !== run.scopeUrl ||
    normalizeScope(asset.identifier) !== auth.scopeUrl ||
    auth.planVersion !== run.planVersion ||
    auth.planHash !== plan.hash ||
    hashPlan(plan.content) !== plan.hash ||
    !run.declaredAuthorization ||
    auth.capabilities.join(",") !== run.requestedCapabilities.join(",")
  )
    throw new Error("Technical authorization changed");
  const tools = selectedTools(auth.capabilities);
  let prior: unknown;
  for (const toolId of tools) {
    const tool = registry[toolId];
    const [existing] = await database
      .select()
      .from(toolRuns)
      .where(
        and(
          eq(toolRuns.organizationId, run.organizationId),
          eq(toolRuns.runId, run.id),
          eq(toolRuns.toolId, toolId),
        ),
      );
    if (existing?.status === "COMPLETED") {
      prior = toolId === "web.http_metadata" ? existing.output : prior;
      continue;
    }
    if (existing)
      throw new Error(
        "Prior technical attempt is uncertain; automatic retry prohibited",
      );
    // Reserve the operation under locks. A second worker can never issue the same request.
    const reserved = await database.transaction(async (tx) => {
      const [currentJob] = await tx
        .select()
        .from(jobs)
        .where(eq(jobs.id, jobId))
        .for("update");
      const [currentRun] = await tx
        .select()
        .from(assessmentRuns)
        .where(eq(assessmentRuns.id, run.id))
        .for("update");
      const [currentAuth] = await tx
        .select()
        .from(executionAuthorizations)
        .where(eq(executionAuthorizations.id, auth.id))
        .for("update");
      if (
        signal.aborted ||
        currentJob?.status !== "running" ||
        currentJob.leaseOwner !== workerId ||
        currentJob.leaseEpoch !== epoch ||
        !currentJob.leaseUntil ||
        currentJob.leaseUntil <= new Date() ||
        currentRun?.status !== "RUNNING" ||
        currentRun.jobId !== jobId ||
        !currentAuth ||
        currentAuth.revokedAt ||
        currentAuth.validFrom > new Date() ||
        currentAuth.validUntil <= new Date() ||
        currentAuth.requestsUsed + tool.maxRequests > currentAuth.maxRequests
      )
        throw new Error("Technical authorization, limit, or lease invalid");
      if (tool.maxRequests)
        await tx
          .update(executionAuthorizations)
          .set({ requestsUsed: currentAuth.requestsUsed + tool.maxRequests })
          .where(eq(executionAuthorizations.id, auth.id));
      const [created] = await tx
        .insert(toolRuns)
        .values({
          organizationId: run.organizationId,
          runId: run.id,
          authorizationId: auth.id,
          toolId,
          toolVersion: tool.version,
          capability: tool.capability,
          status: "RUNNING",
          leaseEpoch: epoch,
          inputHash: digest({
            scope: auth.scopeUrl,
            toolId,
            planHash: auth.planHash,
          }),
        })
        .returning();
      return created;
    });
    try {
      const destination = await resolveDestination(
        auth.scopeUrl,
        auth.scopeUrl,
      );
      const [active] = await database
        .select({
          revokedAt: executionAuthorizations.revokedAt,
          validUntil: executionAuthorizations.validUntil,
        })
        .from(executionAuthorizations)
        .where(eq(executionAuthorizations.id, auth.id));
      const [state] = await database
        .select({ status: assessmentRuns.status, jobId: assessmentRuns.jobId })
        .from(assessmentRuns)
        .where(eq(assessmentRuns.id, run.id));
      const [lease] = await database
        .select({
          status: jobs.status,
          leaseOwner: jobs.leaseOwner,
          leaseEpoch: jobs.leaseEpoch,
          leaseUntil: jobs.leaseUntil,
        })
        .from(jobs)
        .where(eq(jobs.id, jobId));
      if (
        !active ||
        active.revokedAt ||
        active.validUntil <= new Date() ||
        state?.status !== "RUNNING" ||
        state.jobId !== jobId ||
        lease?.status !== "running" ||
        lease.leaseOwner !== workerId ||
        lease.leaseEpoch !== epoch ||
        !lease.leaseUntil ||
        lease.leaseUntil <= new Date() ||
        signal.aborted
      )
        throw new Error(
          "Authorization revoked, expired, or lease lost before operation",
        );
      const started = Date.now();
      const output = await tool.execute({ destination, signal, prior });
      const parsed = tool.outputSchema.parse(output);
      const actualVersion =
        toolId === "web.passive_analysis"
          ? (parsed as { version: string }).version
          : tool.version;
      await database.transaction(async (tx) => {
        const [currentJob] = await tx
          .select()
          .from(jobs)
          .where(eq(jobs.id, jobId))
          .for("update");
        const [currentRun] = await tx
          .select()
          .from(assessmentRuns)
          .where(eq(assessmentRuns.id, run.id))
          .for("update");
        const [currentAuth] = await tx
          .select()
          .from(executionAuthorizations)
          .where(eq(executionAuthorizations.id, auth.id))
          .for("update");
        if (
          signal.aborted ||
          currentJob?.status !== "running" ||
          currentJob.leaseOwner !== workerId ||
          currentJob.leaseEpoch !== epoch ||
          !currentJob.leaseUntil ||
          currentJob.leaseUntil <= new Date() ||
          currentRun?.status !== "RUNNING" ||
          currentRun.jobId !== jobId ||
          currentAuth?.revokedAt ||
          !currentAuth ||
          currentAuth.validUntil <= new Date()
        )
          throw new Error("Lease or authorization lost before evidence commit");
        const content = JSON.stringify(parsed);
        await tx
          .update(toolRuns)
          .set({
            status: "COMPLETED",
            toolVersion: actualVersion,
            output: parsed,
            durationMs: Date.now() - started,
            finishedAt: new Date(),
          })
          .where(eq(toolRuns.id, reserved.id));
        const [evidence] = await tx
          .insert(evidenceRecords)
          .values({
            organizationId: run.organizationId,
            runId: run.id,
            assessmentId: run.assessmentId,
            toolRunId: reserved.id,
            submittedBy: run.requestedBy,
            source: "technical",
            content,
            toolId,
            toolVersion: actualVersion,
            capability: tool.capability,
            target: auth.scopeUrl,
            provenance: "authorized_tool",
            contentHash: digest(parsed),
            limitations:
              toolId === "web.passive_analysis"
                ? [
                    "One previously captured HEAD response",
                    "No replay or active scanning",
                    "Alerts are observations, not verified exploitation",
                  ]
                : ["Single bounded operation; no active scanning"],
          })
          .returning();
        if (toolId === "web.passive_analysis") {
          const mappedRules: Record<string, string> = {
            "10038": "content-security-policy",
            "10035": "strict-transport-security",
          };
          const alerts = (parsed as { alerts: { rule: string }[] }).alerts;
          for (const alert of alerts) {
            const header = mappedRules[alert.rule];
            if (!header) continue;
            const fingerprint = findingFingerprint({
              organizationId: run.organizationId,
              assetId: asset.id,
              location: auth.scopeUrl,
              ruleId: `header:${header}:absent`,
              context: "HEAD",
            });
            const [existing] = await tx
              .select()
              .from(findings)
              .where(
                and(
                  eq(findings.organizationId, run.organizationId),
                  eq(findings.fingerprint, fingerprint),
                ),
              )
              .for("update")
              .limit(1);
            if (!existing || existing.evidenceIds.includes(evidence.id))
              continue;
            await tx
              .update(findings)
              .set({
                evidenceIds: [...existing.evidenceIds, evidence.id],
                updatedAt: new Date(),
              })
              .where(eq(findings.id, existing.id));
            await tx.insert(findingHistory).values({
              organizationId: run.organizationId,
              findingId: existing.id,
              actorId: null,
              runId: run.id,
              event: "corroborated_observation",
              fromValue: existing.status,
              toValue: existing.status,
              reason: `Passive ZAP evidence ${evidence.id} correlated with HEAD observation`,
            });
          }
        }
        if (toolId === "web.security_headers")
          for (const item of parsed as ReturnType<
            typeof import("./registry").analyzeHeaders
          >) {
            if (item.state === "observed" || item.state === "not_applicable")
              continue;
            const title = `${item.name}: ${item.state}`;
            const readableTitle = `${knowledge[item.name]?.title.en ?? item.name}: ${item.state === "absent" ? "not observed" : "potentially inadequate"}`;
            const fingerprint = findingFingerprint({
              organizationId: run.organizationId,
              assetId: asset.id,
              location: auth.scopeUrl,
              ruleId: `header:${item.name}:${item.state}`,
              context: "HEAD",
            });
            await tx.execute(
              sql`SELECT pg_advisory_xact_lock(hashtext(${fingerprint}))`,
            );
            const [byFingerprint] = await tx
              .select()
              .from(findings)
              .where(
                and(
                  eq(findings.organizationId, run.organizationId),
                  eq(findings.fingerprint, fingerprint),
                ),
              )
              .for("update")
              .limit(1);
            const [legacy] = byFingerprint
              ? []
              : await tx
                  .select()
                  .from(findings)
                  .where(
                    and(
                      eq(findings.organizationId, run.organizationId),
                      eq(findings.assetId, asset.id),
                      eq(findings.origin, toolId),
                      eq(findings.title, title),
                      eq(findings.location, ""),
                    ),
                  )
                  .for("update")
                  .limit(1);
            const existing = byFingerprint ?? legacy;
            const [finding] = existing
              ? await tx
                  .update(findings)
                  .set({
                    assessmentId: run.assessmentId,
                    runId: run.id,
                    evidenceIds: [
                      ...new Set([...existing.evidenceIds, evidence.id]),
                    ],
                    occurrenceCount: existing.occurrenceCount + 1,
                    lastObservedAt: new Date(),
                    updatedAt: new Date(),
                    status:
                      existing.status === "Resolved" ? "Open" : existing.status,
                    fingerprint,
                    location: auth.scopeUrl,
                    ruleId: `header:${item.name}:${item.state}`,
                    category: "HTTP Security Headers",
                    title: readableTitle,
                  })
                  .where(eq(findings.id, existing.id))
                  .returning()
              : await tx
                  .insert(findings)
                  .values({
                    organizationId: run.organizationId,
                    ownerId: run.requestedBy,
                    assessmentId: run.assessmentId,
                    runId: run.id,
                    assetId: asset.id,
                    title: readableTitle,
                    description: `${knowledge[item.name]?.description.en ?? item.rationale} ${item.rationale}`,
                    severity: "Informational",
                    severityRationale:
                      knowledge[item.name]?.severityRationale.en ??
                      "Single HEAD response; exploitability not tested.",
                    confidence: "Medium",
                    evidenceIds: [evidence.id],
                    origin: toolId,
                    recommendation:
                      knowledge[item.name]?.recommendation.en ??
                      item.recommendation,
                    classification:
                      item.state === "absent" ? "Observation" : "Hypothesis",
                    fingerprint,
                    location: auth.scopeUrl,
                    ruleId: `header:${item.name}:${item.state}`,
                    category: "HTTP Security Headers",
                    impact:
                      knowledge[item.name]?.impact.en ??
                      "Potential hardening gap; no demonstrated exploitability",
                  })
                  .returning();
            await tx.insert(findingHistory).values({
              organizationId: run.organizationId,
              findingId: finding.id,
              actorId: null,
              runId: run.id,
              event: existing
                ? existing.status === "Resolved"
                  ? "reopened"
                  : "recurring_observation"
                : "observed",
              fromValue: existing?.status ?? null,
              toValue: finding.status,
              reason: `Evidence ${evidence.id} collected by ${toolId}`,
            });
          }
      });
      if (toolId === "web.http_metadata") prior = parsed;
    } catch (error) {
      await database
        .update(toolRuns)
        .set({
          status: "INCONCLUSIVE",
          error: "Tool operation failed or completion uncertain",
          finishedAt: new Date(),
        })
        .where(
          and(eq(toolRuns.id, reserved.id), eq(toolRuns.status, "RUNNING")),
        );
      throw error;
    }
  }
}
