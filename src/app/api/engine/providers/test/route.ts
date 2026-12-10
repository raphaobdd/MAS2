import { generateText } from "ai";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiProviderConfigs, auditEvents } from "@/db/schema";
import { providerSchema } from "@/lib/ai-config";
import { decryptCredential } from "@/lib/ai-credentials";
import { aiModel, connectionStatus } from "@/lib/ai-model";
import { authorize, badRequest, parseJsonBody } from "@/lib/api";

export async function POST(request: Request) {
  const context = await authorize(request, "agents.configure");
  if (context instanceof Response) return context;
  let input: unknown;
  try {
    input = await parseJsonBody(request, 256);
  } catch {
    return badRequest("Invalid request");
  }
  const provider = providerSchema.safeParse(
    (input as { provider?: unknown })?.provider,
  );
  if (!provider.success || provider.data === "mock")
    return badRequest("Invalid provider");
  const [config] = await db()
    .select()
    .from(aiProviderConfigs)
    .where(
      and(
        eq(aiProviderConfigs.organizationId, context.organizationId),
        eq(aiProviderConfigs.provider, provider.data),
      ),
    );
  if (!config?.encryptedKey)
    return Response.json({ status: "unconfigured" }, { status: 409 });
  let status = "validated";
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  try {
    const key = decryptCredential(
      config.encryptedKey,
      context.organizationId,
      provider.data,
    );
    const result = await generateText({
      model: aiModel(provider.data, config.model, key),
      prompt:
        "Reply with the word OK. This is a synthetic connectivity check with no customer data.",
      maxOutputTokens: 8,
      abortSignal: AbortSignal.timeout(10000),
    });
    inputTokens = result.usage.inputTokens ?? null;
    outputTokens = result.usage.outputTokens ?? null;
  } catch (error) {
    status = connectionStatus(error);
  }
  await db().transaction(async (tx) => {
    await tx
      .update(aiProviderConfigs)
      .set({ testStatus: status, testedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(aiProviderConfigs.organizationId, context.organizationId),
          eq(aiProviderConfigs.provider, provider.data),
        ),
      );
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "ai.provider.test",
      resource: "ai_provider",
      resourceId: provider.data,
      result: status,
    });
  });
  return Response.json({
    status,
    inputTokens,
    outputTokens,
    cost: "unknown",
    warning: "Provider may bill this explicit diagnostic call.",
  });
}
