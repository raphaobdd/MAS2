import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../src/db";
import {
  agentRuns,
  agentSettings,
  assessmentPlans,
  assessmentRuns,
  assessments,
  assets,
  evidenceRecords,
  findings,
  jobs,
  planApprovals,
  reports,
} from "../src/db/schema";
import {
  limits,
  planSchema,
  reportSchema,
  securitySchema,
  validatePlan,
  validationSchema,
} from "../src/lib/engine/definitions";
import { executeAgent, hashPlan, recordEvent } from "../src/lib/engine/store";
import { generateReportContent } from "../src/lib/report-orchestrator";
import { executeTechnical } from "../src/lib/security/execution";

const workerId = randomUUID();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function claim() {
  const rows = await db().execute<{ id: string }>(
    sql`WITH capacity AS (SELECT count(*) AS n FROM jobs, (SELECT pg_advisory_xact_lock(424242)) AS guard WHERE kind IN ('assessment_plan','assessment_execute') AND status='running' AND lease_until>now()) UPDATE jobs SET status='running', lease_owner=${workerId}, lease_until=now()+interval '30 seconds', heartbeat_at=now(), attempts=attempts+1, lease_epoch=lease_epoch+1, updated_at=now() WHERE id=(SELECT id FROM jobs WHERE kind IN ('assessment_plan','assessment_execute') AND (status='queued' OR (status='running' AND lease_until<now())) AND attempts<${limits.maxAttempts} ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) AND (SELECT n FROM capacity)<${limits.maxConcurrent} RETURNING id`,
  );
  return rows[0]?.id;
}
async function runJob(jobId: string) {
  const database = db();
  const [job] = await database.select().from(jobs).where(eq(jobs.id, jobId));
  if (!job || !job.input.runId) return;
  const runId = job.input.runId;
  const epoch = job.leaseEpoch;
  const controller = new AbortController();
  const verify = async () => {
    const [state] = await database
      .select({
        status: jobs.status,
        leaseOwner: jobs.leaseOwner,
        leaseEpoch: jobs.leaseEpoch,
        leaseValid: sql<boolean>`${jobs.leaseUntil} > now()`,
      })
      .from(jobs)
      .where(eq(jobs.id, jobId));
    const [run] = await database
      .select({ status: assessmentRuns.status, jobId: assessmentRuns.jobId })
      .from(assessmentRuns)
      .where(
        and(
          eq(assessmentRuns.id, runId),
          eq(assessmentRuns.organizationId, job.organizationId),
        ),
      );
    return (
      state?.status === "running" &&
      state.leaseOwner === workerId &&
      state.leaseEpoch === epoch &&
      state.leaseValid &&
      run?.jobId === jobId &&
      run.status !== "CANCELLED"
    );
  };
  const heartbeat = setInterval(async () => {
    try {
      const rows = await database
        .update(jobs)
        .set({
          leaseUntil: sql`now() + interval '30 seconds'`,
          heartbeatAt: sql`now()`,
        })
        .where(
          and(
            eq(jobs.id, jobId),
            eq(jobs.leaseOwner, workerId),
            eq(jobs.leaseEpoch, epoch),
            eq(jobs.status, "running"),
          ),
        )
        .returning({ id: jobs.id });
      if (!rows.length) controller.abort();
    } catch {
      controller.abort();
    }
  }, limits.heartbeatMs);
  const deadline = setTimeout(() => controller.abort(), limits.maxRunMs);
  try {
    if (!(await verify())) return;
    const [run] = await database
      .select()
      .from(assessmentRuns)
      .where(
        and(
          eq(assessmentRuns.id, runId),
          eq(assessmentRuns.organizationId, job.organizationId),
        ),
      );
    if (!run) throw new Error("Run missing");
    const [assessment] = await database
      .select()
      .from(assessments)
      .where(
        and(
          eq(assessments.id, run.assessmentId),
          eq(assessments.organizationId, run.organizationId),
        ),
      );
    const [asset] = assessment
      ? await database
          .select({ name: assets.name })
          .from(assets)
          .where(
            and(
              eq(assets.id, assessment.assetId),
              eq(assets.organizationId, run.organizationId),
            ),
          )
      : [];
    if (!asset) throw new Error("Asset missing");
    const evidence = await database
      .select({
        id: evidenceRecords.id,
        source: evidenceRecords.source,
        content: evidenceRecords.content,
        toolId: evidenceRecords.toolId,
      })
      .from(evidenceRecords)
      .where(
        and(
          eq(evidenceRecords.runId, run.id),
          eq(evidenceRecords.organizationId, run.organizationId),
        ),
      )
      .limit(limits.maxEvidence);
    const base = {
      objective: run.objective,
      assetName: asset.name,
      evidence,
      mode: run.mode as "evidence_only" | "technical",
      scopeUrl: run.scopeUrl,
      capabilities: run.requestedCapabilities,
      maxRequests: run.requestedMaxRequests,
    };
    async function configFor(agentId: string) {
      const snapshot = run.agentConfigSnapshot as Record<
        string,
        {
          provider: "mock" | "openai" | "google" | "xai" | "anthropic";
          model: string;
        }
      > | null;
      if (snapshot)
        return (
          snapshot?.[agentId] ?? { provider: "mock" as const, model: "mock-v1" }
        );
      const [setting] = await database
        .select()
        .from(agentSettings)
        .where(
          and(
            eq(agentSettings.organizationId, run.organizationId),
            eq(agentSettings.agentId, agentId),
          ),
        );
      return {
        model: setting?.model ?? "mock-v1",
        provider: (setting?.provider ?? "mock") as
          | "mock"
          | "openai"
          | "google"
          | "xai"
          | "anthropic",
      };
    }
    async function completedOutput(agentId: string) {
      const rows = await database
        .select({ output: agentRuns.output })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.organizationId, run.organizationId),
            eq(agentRuns.runId, run.id),
            eq(agentRuns.agentId, agentId),
            eq(agentRuns.status, "COMPLETED"),
          ),
        )
        .orderBy(sql`${agentRuns.createdAt} DESC`)
        .limit(1);
      return rows[0]?.output;
    }
    if (job.kind === "assessment_plan") {
      if (run.status !== "PLANNING") throw new Error("Run state changed");
      const config = await configFor("orchestrator");
      const planned = validatePlan(
        planSchema.parse(
          (await completedOutput("orchestrator")) ??
            (await executeAgent(
              "orchestrator",
              run,
              base,
              config.model,
              config.provider,
              workerId,
              epoch,
              controller.signal,
              verify,
            )),
        ),
      );
      const output =
        run.mode === "technical"
          ? {
              ...planned,
              steps: planned.steps.map((step) =>
                step.agent === "orchestrator"
                  ? {
                      ...step,
                      purpose: "Plan bounded analysis of the approved scope",
                      capabilities: ["read_supplied_evidence"],
                      justification:
                        "Use only approved capabilities and request limits",
                    }
                  : step,
              ),
              limitations: [
                run.requestedCapabilities.includes("web.passive_analysis")
                  ? "Bounded HEAD and TLS metadata plus passive analysis of the recorded HEAD response; no replay, active scan, exploitation, or automatic redirects."
                  : "Bounded authorized HEAD and TLS metadata only; no active scan, exploitation, or automatic redirect following.",
              ],
              technical: {
                scope: run.scopeUrl ?? "",
                capabilities: run.requestedCapabilities,
                maxRequests: run.requestedMaxRequests,
                expectedResults: run.requestedCapabilities.map((capability) =>
                  capability === "web.http_metadata"
                    ? "HTTP metadata"
                    : capability === "web.security_headers"
                      ? "Security header observations"
                      : capability === "web.passive_analysis"
                        ? "ZAP passive observations from recorded HEAD response"
                        : "TLS certificate metadata",
                ),
              },
            }
          : { ...planned, technical: undefined };
      if (!(await verify())) throw new Error("Run cancelled or lease lost");
      await database.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(assessmentRuns)
          .where(eq(assessmentRuns.id, run.id))
          .for("update");
        if (current?.status !== "PLANNING" || current.jobId !== jobId)
          throw new Error("Run state changed");
        const [lease] = await tx
          .select()
          .from(jobs)
          .where(eq(jobs.id, jobId))
          .for("update");
        if (
          lease?.leaseOwner !== workerId ||
          lease.leaseEpoch !== epoch ||
          !lease.leaseUntil ||
          lease.leaseUntil <= new Date()
        )
          throw new Error("Lease lost");
        const version = current.planVersion + 1;
        await tx.insert(assessmentPlans).values({
          organizationId: run.organizationId,
          runId: run.id,
          version,
          content: output,
          hash: hashPlan(output),
        });
        await tx
          .update(assessmentRuns)
          .set({
            status: "AWAITING_APPROVAL",
            planVersion: version,
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, run.id));
        await tx
          .update(jobs)
          .set({
            status: "completed",
            leaseOwner: null,
            leaseUntil: null,
            updatedAt: new Date(),
            result: { planVersion: String(version) },
          })
          .where(
            and(
              eq(jobs.id, jobId),
              eq(jobs.leaseOwner, workerId),
              eq(jobs.leaseEpoch, epoch),
              eq(jobs.status, "running"),
            ),
          );
        await recordEvent(tx, run.organizationId, run.id, "plan.ready", {
          version,
        });
      });
    } else if (job.kind === "assessment_execute") {
      const [approval] = await database
        .select()
        .from(planApprovals)
        .where(
          and(
            eq(planApprovals.runId, run.id),
            eq(planApprovals.organizationId, run.organizationId),
            eq(planApprovals.decision, "APPROVED"),
          ),
        );
      const [plan] = await database
        .select()
        .from(assessmentPlans)
        .where(
          and(
            eq(assessmentPlans.runId, run.id),
            eq(assessmentPlans.organizationId, run.organizationId),
            eq(assessmentPlans.version, run.planVersion),
          ),
        );
      if (
        !approval ||
        !plan ||
        approval.planHash !== plan.hash ||
        plan.hash !== hashPlan(plan.content)
      )
        throw new Error("Exact plan version not approved");
      await database.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(assessmentRuns)
          .where(eq(assessmentRuns.id, run.id))
          .for("update");
        if (
          (current?.status !== "APPROVED" && current?.status !== "RUNNING") ||
          current.jobId !== jobId
        )
          throw new Error("Run state changed");
        const [lease] = await tx
          .select()
          .from(jobs)
          .where(eq(jobs.id, jobId))
          .for("update");
        if (
          lease?.leaseOwner !== workerId ||
          lease.leaseEpoch !== epoch ||
          !lease.leaseUntil ||
          lease.leaseUntil <= new Date()
        )
          throw new Error("Lease lost");
        if (current.status === "APPROVED") {
          await tx
            .update(assessmentRuns)
            .set({
              status: "RUNNING",
              startedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(assessmentRuns.id, run.id));
          await recordEvent(tx, run.organizationId, run.id, "run.started", {
            planVersion: run.planVersion,
          });
        }
      });
      if (run.mode === "technical")
        await executeTechnical(run, jobId, workerId, epoch, controller.signal);
      const currentEvidence = await database
        .select({
          id: evidenceRecords.id,
          source: evidenceRecords.source,
          content: evidenceRecords.content,
          toolId: evidenceRecords.toolId,
        })
        .from(evidenceRecords)
        .where(
          and(
            eq(evidenceRecords.runId, run.id),
            eq(evidenceRecords.organizationId, run.organizationId),
          ),
        )
        .limit(limits.maxEvidence);
      base.evidence = currentEvidence;
      const securityConfig = await configFor("security");
      const security = securitySchema.parse(
        (await completedOutput("security")) ??
          (await executeAgent(
            "security",
            run,
            base,
            securityConfig.model,
            securityConfig.provider,
            workerId,
            epoch,
            controller.signal,
            verify,
          )),
      );
      const validationConfig = await configFor("validation");
      const validation = validationSchema.parse(
        (await completedOutput("validation")) ??
          (await executeAgent(
            "validation",
            run,
            { ...base, prior: security },
            validationConfig.model,
            validationConfig.provider,
            workerId,
            epoch,
            controller.signal,
            verify,
          )),
      );
      const reportConfig = await configFor("report");
      const findingFacts = await database
        .select({
          id: findings.id,
          title: findings.title,
          severity: findings.severity,
          status: findings.status,
          reviewState: findings.reviewState,
          evidenceIds: findings.evidenceIds,
        })
        .from(findings)
        .where(
          and(
            eq(findings.organizationId, run.organizationId),
            eq(findings.assessmentId, run.assessmentId),
          ),
        )
        .limit(100);
      const reportOutput = reportSchema.parse(
        (await completedOutput("report")) ??
          (await executeAgent(
            "report",
            run,
            {
              ...base,
              prior: {
                validation,
                facts: { total: findingFacts.length, findings: findingFacts },
              },
            },
            reportConfig.model,
            reportConfig.provider,
            workerId,
            epoch,
            controller.signal,
            verify,
          )),
      );
      if (!(await verify())) throw new Error("Run cancelled or lease lost");
      const generated = await generateReportContent(
        `Assessment: ${run.objective}`,
        findingFacts.map((item) => ({
          title: item.title,
          severity: item.severity,
          status: item.status,
        })),
      );
      const content = `${generated.content}\n\n## ${run.mode === "technical" ? "Authorized technical summary" : "Evidence-only summary"}\n${reportOutput.summary}\n\n## Limitations\n${reportOutput.limitations.map((v) => `- ${v}`).join("\n")}\n\n## Recommendations\n${reportOutput.recommendations.map((v) => `- ${v}`).join("\n")}`;
      await database.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(assessmentRuns)
          .where(eq(assessmentRuns.id, run.id))
          .for("update");
        if (current?.status !== "RUNNING" || current.jobId !== jobId)
          throw new Error("Run state changed");
        const [currentJob] = await tx
          .select()
          .from(jobs)
          .where(eq(jobs.id, jobId))
          .for("update");
        if (
          currentJob?.leaseOwner !== workerId ||
          currentJob.status !== "running" ||
          currentJob.leaseEpoch !== epoch ||
          !currentJob.leaseUntil ||
          currentJob.leaseUntil <= new Date()
        )
          throw new Error("Lease lost");
        const [report] = await tx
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
        await tx
          .update(assessmentRuns)
          .set({
            status: "COMPLETED",
            finishedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, run.id));
        await tx
          .update(jobs)
          .set({
            status: "completed",
            leaseOwner: null,
            leaseUntil: null,
            updatedAt: new Date(),
            result: {
              reportId: report.id,
              stages: "orchestrator,security,validation,report",
            },
          })
          .where(eq(jobs.id, jobId));
        await recordEvent(tx, run.organizationId, run.id, "run.completed", {
          reportId: report.id,
        });
      });
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 200) : "Execution failed";
    await database.transaction(async (tx) => {
      const [run] = await tx
        .select()
        .from(assessmentRuns)
        .where(eq(assessmentRuns.id, runId))
        .for("update");
      const [currentJob] = await tx
        .select()
        .from(jobs)
        .where(eq(jobs.id, jobId))
        .for("update");
      if (
        currentJob?.leaseOwner !== workerId ||
        currentJob.status !== "running" ||
        currentJob.leaseEpoch !== epoch
      )
        return;
      const retry =
        run?.mode !== "technical" &&
        currentJob.attempts < limits.maxAttempts &&
        run?.status !== "CANCELLED" &&
        !controller.signal.aborted;
      await tx
        .update(jobs)
        .set({
          status: retry ? "queued" : "failed",
          leaseOwner: null,
          leaseUntil: null,
          error: message,
          updatedAt: new Date(),
        })
        .where(eq(jobs.id, jobId));
      if (!retry && run?.status !== "CANCELLED")
        await tx
          .update(assessmentRuns)
          .set({
            status: "FAILED",
            finishedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, runId));
      if (run)
        await recordEvent(
          tx,
          run.organizationId,
          run.id,
          retry ? "run.retry" : "run.failed",
          {
            attempts: currentJob.attempts,
            error: "Execution failed or output invalid",
          },
        );
    });
  } finally {
    clearInterval(heartbeat);
    clearTimeout(deadline);
  }
}
async function expireExhausted() {
  const rows = await db().execute<{
    id: string;
    run_id: string;
    organization_id: string;
  }>(
    sql`UPDATE jobs SET status='failed', lease_owner=NULL, lease_until=NULL, error='Attempt limit reached after lease expiry', updated_at=now() WHERE kind IN ('assessment_plan','assessment_execute') AND status='running' AND lease_until<now() AND attempts>=${limits.maxAttempts} RETURNING id, input->>'runId' AS run_id, organization_id`,
  );
  for (const row of rows)
    await db().transaction(async (tx) => {
      const [run] = await tx
        .select()
        .from(assessmentRuns)
        .where(
          and(
            eq(assessmentRuns.id, row.run_id),
            eq(assessmentRuns.organizationId, row.organization_id),
          ),
        )
        .for("update");
      if (run && run.status !== "CANCELLED" && run.status !== "COMPLETED") {
        await tx
          .update(assessmentRuns)
          .set({
            status: "FAILED",
            finishedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(assessmentRuns.id, run.id));
        await recordEvent(tx, run.organizationId, run.id, "run.failed", {
          reason: "Attempt limit reached",
        });
      }
    });
}
export async function runOnce() {
  await expireExhausted();
  const id = await claim();
  if (!id) return false;
  await runJob(id);
  return true;
}
async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const directory = join(process.cwd(), ".local", "runtime");
  mkdirSync(directory, { recursive: true });
  const pulse = () =>
    writeFileSync(
      join(directory, "engine-heartbeat.json"),
      JSON.stringify({ pid: process.pid, at: new Date().toISOString() }),
    );
  pulse();
  console.info(`Engine worker ready; pid=${process.pid}`);
  setInterval(pulse, 5000).unref();
  while (true) {
    if (!(await runOnce())) await sleep(2000);
  }
}
if (process.argv[1]?.includes("engine-worker"))
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
