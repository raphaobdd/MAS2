import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiExecutionPolicies, aiProviderConfigs, jobs } from "@/db/schema";
import { globalAiAllowed } from "@/lib/ai-policy";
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
    const [policy] = await db()
      .select()
      .from(aiExecutionPolicies)
      .where(eq(aiExecutionPolicies.organizationId, context.organizationId));
    const [openai] = await db()
      .select({ encryptedKey: aiProviderConfigs.encryptedKey })
      .from(aiProviderConfigs)
      .where(
        and(
          eq(aiProviderConfigs.organizationId, context.organizationId),
          eq(aiProviderConfigs.provider, "openai"),
        ),
      );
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
        openaiConfigured: Boolean(openai?.encryptedKey),
        externalEnabled:
          globalAiAllowed() && Boolean(policy?.enabled && !policy.revokedAt),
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
