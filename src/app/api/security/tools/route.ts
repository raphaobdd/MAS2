import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { toolRuns } from "@/db/schema";
import { activeContext } from "@/lib/api";
import { registry, type ToolId } from "@/lib/security/registry";
import {
  toolLimitations,
  toolRequirements,
  zapSoftwarePresent,
} from "@/lib/security/tool-diagnostics";
import { zapRuntimeStatus } from "@/lib/security/zap-runtime";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const latest = Object.fromEntries(
    await Promise.all(
      Object.keys(registry).map(async (id) => {
        const [row] = await db()
          .select({
            toolId: toolRuns.toolId,
            status: toolRuns.status,
            finishedAt: toolRuns.finishedAt,
            createdAt: toolRuns.createdAt,
          })
          .from(toolRuns)
          .where(
            and(
              eq(toolRuns.organizationId, context.organizationId),
              eq(toolRuns.toolId, id),
            ),
          )
          .orderBy(desc(toolRuns.createdAt))
          .limit(1);
        return [id, row ?? null];
      }),
    ),
  );
  return Response.json(
    Object.values(registry).map(
      ({
        id,
        name,
        version,
        description,
        category,
        capability,
        assetTypes,
        authorization,
        timeoutMs,
        maxRequests,
        available,
      }) => ({
        id,
        name,
        version,
        description,
        category,
        capability,
        assetTypes,
        authorization,
        timeoutMs,
        maxRequests,
        available,
        softwareAvailable:
          id !== "web.passive_analysis" || zapSoftwarePresent(),
        isolationVerified:
          id === "web.passive_analysis" ? zapRuntimeStatus().isolation : null,
        runtimeVersion:
          id === "web.passive_analysis" && available ? "2.17.1" : null,
        operationalState: available
          ? "available_with_authorization"
          : "runtime_unavailable",
        requirements: toolRequirements(id as ToolId),
        limitations: toolLimitations(id as ToolId),
        lastExecution: latest[id] ?? null,
        diagnosis: available
          ? "Built-in capability; execution requires approved scope."
          : zapRuntimeStatus().detail,
      }),
    ),
  );
}
