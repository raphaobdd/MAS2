import { and, eq, sql } from "drizzle-orm";
import { db } from "../src/db";
import { findings, jobs, reports } from "../src/db/schema";
import { generateReportContent } from "../src/lib/report-orchestrator";

async function runOnce() {
  const database = db();
  const claimed = await database.execute<{ id: string }>(sql`
    UPDATE jobs SET status = 'running', attempts = attempts + 1, updated_at = now()
    WHERE id = (SELECT id FROM jobs WHERE status = 'queued' AND kind = 'report' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING id
  `);
  const jobId = claimed[0]?.id;
  if (!jobId) return false;
  const [job] = await database.select().from(jobs).where(eq(jobs.id, jobId));
  try {
    const reportId = job.input.reportId;
    const [report] = await database
      .select()
      .from(reports)
      .where(
        and(
          eq(reports.id, reportId),
          eq(reports.organizationId, job.organizationId),
        ),
      );
    if (!report) throw new Error("Report no longer exists");
    const records = await database
      .select({
        title: findings.title,
        severity: findings.severity,
        status: findings.status,
      })
      .from(findings)
      .where(eq(findings.organizationId, job.organizationId))
      .limit(100);
    const { content, stages } = await generateReportContent(
      report.name,
      records,
    );
    await database.transaction(async (tx) => {
      await tx
        .update(reports)
        .set({ content, status: "Ready" })
        .where(
          and(
            eq(reports.id, reportId),
            eq(reports.organizationId, job.organizationId),
          ),
        );
      await tx
        .update(jobs)
        .set({
          status: "completed",
          result: { reportId, stages },
          updatedAt: new Date(),
        })
        .where(eq(jobs.id, job.id));
    });
  } catch (error) {
    await database
      .update(jobs)
      .set({
        status: "failed",
        error:
          error instanceof Error
            ? error.message.slice(0, 500)
            : "Unknown error",
        updatedAt: new Date(),
      })
      .where(eq(jobs.id, job.id));
  }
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
      join(directory, "reports-heartbeat.json"),
      JSON.stringify({ pid: process.pid, at: new Date().toISOString() }),
    );
  pulse();
  console.info(`Report worker ready; pid=${process.pid}`);
  setInterval(pulse, 5000).unref();
  while (true) {
    if (!(await runOnce()))
      await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
