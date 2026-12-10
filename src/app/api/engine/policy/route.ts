import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  aiExecutionPolicies,
  aiProviderConfigs,
  auditEvents,
} from "@/db/schema";
import { globalAiAllowed, policySchema } from "@/lib/ai-policy";
import { activeContext, authorize, badRequest, parseJsonBody } from "@/lib/api";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const [policy] = await db()
    .select()
    .from(aiExecutionPolicies)
    .where(eq(aiExecutionPolicies.organizationId, context.organizationId));
  return Response.json({
    enabled: policy?.enabled ?? false,
    allowedProviders: policy?.allowedProviders ?? [],
    dataCategories: policy?.dataCategories ?? [],
    maxCallsPerRun: policy?.maxCallsPerRun ?? 4,
    revokedAt: policy?.revokedAt ?? null,
    globalAllowed: globalAiAllowed(),
  });
}

export async function PUT(request: Request) {
  const context = await authorize(request, "agents.configure");
  if (context instanceof Response) return context;
  let input: ReturnType<typeof policySchema.parse>;
  try {
    input = policySchema.parse(await parseJsonBody(request, 2048));
  } catch {
    return badRequest("Invalid AI execution policy");
  }
  if (
    input.enabled &&
    (!input.confirmTransmissionAndCharges ||
      !input.allowedProviders.length ||
      !input.dataCategories.includes("objective") ||
      !input.dataCategories.includes("asset_name"))
  )
    return badRequest(
      "Explicit transmission and billing confirmation required",
    );
  if (input.enabled) {
    const providers = await db()
      .select()
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.organizationId, context.organizationId));
    if (
      input.allowedProviders.some(
        (id) =>
          !providers.some(
            (row) => row.provider === id && row.enabled && row.encryptedKey,
          ),
      )
    )
      return badRequest("Enable and configure every selected provider first");
  }
  await db().transaction(async (tx) => {
    await tx
      .insert(aiExecutionPolicies)
      .values({
        organizationId: context.organizationId,
        enabled: input.enabled,
        allowedProviders: input.allowedProviders,
        dataCategories: input.dataCategories,
        maxCallsPerRun: input.maxCallsPerRun,
        confirmedAt: input.enabled ? new Date() : null,
        revokedAt: input.enabled ? null : new Date(),
      })
      .onConflictDoUpdate({
        target: aiExecutionPolicies.organizationId,
        set: {
          enabled: input.enabled,
          allowedProviders: input.allowedProviders,
          dataCategories: input.dataCategories,
          maxCallsPerRun: input.maxCallsPerRun,
          confirmedAt: input.enabled ? new Date() : null,
          revokedAt: input.enabled ? null : new Date(),
          updatedAt: new Date(),
        },
      });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: input.enabled ? "ai.policy.enable" : "ai.policy.revoke",
      resource: "ai_policy",
      resourceId: context.organizationId,
    });
  });
  return Response.json({
    saved: true,
    enabled: input.enabled,
    globalAllowed: globalAiAllowed(),
  });
}
