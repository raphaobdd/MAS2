import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { activeContext } from "@/lib/api";
import { registry } from "@/lib/security/registry";

function heartbeat(name: string) {
  try {
    const value = JSON.parse(
      readFileSync(
        join(process.cwd(), ".local", "runtime", `${name}-heartbeat.json`),
        "utf8",
      ),
    );
    const last = new Date(value.at).getTime();
    return {
      online: Number.isFinite(last) && Date.now() - last < 15000,
      lastHeartbeat: value.at,
    };
  } catch {
    return { online: false, lastHeartbeat: null };
  }
}

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  try {
    await db().execute(sql`select 1`);
    const taskRows = await db()
      .select({ status: jobs.status })
      .from(jobs)
      .where(and(eq(jobs.organizationId, context.organizationId)));
    return Response.json({
      status: "ok",
      mode: "LAB",
      database: "connected",
      workers: { engine: heartbeat("engine"), reports: heartbeat("reports") },
      tasks: {
        pending: taskRows.filter((task) => task.status === "queued").length,
        running: taskRows.filter((task) => task.status === "running").length,
      },
      provider: {
        default: "Mock",
        openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
        externalEnabled: process.env.AI_EXTERNAL_EXECUTION_APPROVED === "true",
      },
      tools: Object.values(registry).map((tool) => ({
        id: tool.id,
        available: tool.available,
      })),
    });
  } catch {
    return Response.json(
      { status: "unavailable", database: "unavailable" },
      { status: 503 },
    );
  }
}
