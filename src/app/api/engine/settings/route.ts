import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  agentSettings,
  aiExecutionPolicies,
  aiProviderConfigs,
  auditEvents,
} from "@/db/schema";
import {
  defaultLimits,
  limitsSchema,
  modelSchema,
  providerSchema,
} from "@/lib/ai-config";
import { globalAiAllowed } from "@/lib/ai-policy";
import { activeContext, authorize, badRequest } from "@/lib/api";
import { agentIds, agents } from "@/lib/engine/definitions";

const schema = z.object({
  agentId: z.enum(agentIds),
  provider: providerSchema,
  model: modelSchema,
  inheritDefault: z.boolean().default(false),
  limits: limitsSchema.default(defaultLimits),
});
export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select()
    .from(agentSettings)
    .where(eq(agentSettings.organizationId, context.organizationId));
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
    agents: agentIds.map((id) => ({
      ...agents[id],
      provider: rows.find((row) => row.agentId === id)?.provider ?? "mock",
      model: rows.find((row) => row.agentId === id)?.model ?? "mock-v1",
      inheritDefault:
        rows.find((row) => row.agentId === id)?.inheritDefault ?? false,
      limits: rows.find((row) => row.agentId === id)?.limits ?? defaultLimits,
    })),
    openaiConfigured: Boolean(openai?.encryptedKey),
    externalEnabled:
      globalAiAllowed() && Boolean(policy?.enabled && !policy.revokedAt),
  });
}
export async function PUT(request: Request) {
  const context = await authorize(request, "agents.configure");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  if (parsed.data.provider === "mock" && parsed.data.model !== "mock-v1")
    return badRequest("Mock provider supports mock-v1 only");
  if (parsed.data.provider !== "mock" && !parsed.data.inheritDefault) {
    const [config] = await db()
      .select()
      .from(aiProviderConfigs)
      .where(
        and(
          eq(aiProviderConfigs.organizationId, context.organizationId),
          eq(aiProviderConfigs.provider, parsed.data.provider),
        ),
      );
    if (!config?.encryptedKey)
      return badRequest("Provider must have a saved credential");
  }
  const result = await db().transaction(async (tx) => {
    const [row] = await tx
      .insert(agentSettings)
      .values({ organizationId: context.organizationId, ...parsed.data })
      .onConflictDoUpdate({
        target: [agentSettings.organizationId, agentSettings.agentId],
        set: {
          provider: parsed.data.provider,
          model: parsed.data.model,
          inheritDefault: parsed.data.inheritDefault,
          limits: parsed.data.limits,
          updatedAt: new Date(),
        },
      })
      .returning();
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "agent.settings.update",
      resource: "agent",
      resourceId: parsed.data.agentId,
    });
    return row;
  });
  return Response.json(result);
}
