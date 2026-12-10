import { randomUUID } from "node:crypto";
import { generateText } from "ai";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiProviderConfigs, auditEvents } from "@/db/schema";
import { providerSchema } from "@/lib/ai-config";
import { decryptCredential } from "@/lib/ai-credentials";
import {
  diagnosticAdmission,
  diagnosticFingerprint,
} from "@/lib/ai-diagnostic";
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
  const credentialVersion = config.encryptedKey;
  const fingerprint = diagnosticFingerprint(
    credentialVersion,
    config.model,
    config.limits,
  );
  const leaseId = randomUUID();
  const reservation = await db().transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${context.organizationId}))`,
    );
    const active = await tx
      .select({
        provider: aiProviderConfigs.provider,
        testLeaseUntil: aiProviderConfigs.testLeaseUntil,
      })
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.organizationId, context.organizationId));
    if (
      active.some(
        (item) =>
          item.provider !== provider.data &&
          item.testLeaseUntil &&
          item.testLeaseUntil.getTime() > Date.now(),
      )
    )
      return "busy";
    const [current] = await tx
      .select()
      .from(aiProviderConfigs)
      .where(
        and(
          eq(aiProviderConfigs.organizationId, context.organizationId),
          eq(aiProviderConfigs.provider, provider.data),
        ),
      )
      .for("update");
    if (!current?.encryptedKey) return "unconfigured";
    const currentFingerprint = diagnosticFingerprint(
      current.encryptedKey,
      current.model,
      current.limits,
    );
    if (currentFingerprint !== fingerprint) return "changed";
    const now = Date.now();
    const admission = diagnosticAdmission(
      now,
      current.testLeaseUntil,
      current.lastTestStartedAt,
    );
    if (admission !== "reserved") return admission;
    await tx
      .update(aiProviderConfigs)
      .set({
        testStatus: "testing",
        testedFingerprint: null,
        testLeaseId: leaseId,
        testLeaseUntil: new Date(now + 30_000),
        lastTestStartedAt: new Date(now),
        updatedAt: new Date(),
      })
      .where(eq(aiProviderConfigs.id, current.id));
    return "reserved";
  });
  if (reservation !== "reserved")
    return Response.json(
      { status: reservation },
      { status: reservation === "unconfigured" ? 409 : 429 },
    );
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
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(10000),
    });
    inputTokens = result.usage.inputTokens ?? null;
    outputTokens = result.usage.outputTokens ?? null;
  } catch (error) {
    status = connectionStatus(error);
  }
  const recorded = await db().transaction(async (tx) => {
    const updated = await tx
      .update(aiProviderConfigs)
      .set({
        testStatus: status,
        testedAt: new Date(),
        testedFingerprint: fingerprint,
        testLeaseId: null,
        testLeaseUntil: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(aiProviderConfigs.organizationId, context.organizationId),
          eq(aiProviderConfigs.provider, provider.data),
          eq(aiProviderConfigs.testLeaseId, leaseId),
          eq(aiProviderConfigs.encryptedKey, credentialVersion),
          eq(aiProviderConfigs.model, config.model),
        ),
      )
      .returning({ id: aiProviderConfigs.id });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "ai.provider.test",
      resource: "ai_provider",
      resourceId: provider.data,
      result: status,
    });
    return updated.length > 0;
  });
  return Response.json({
    status: recorded ? status : "configuration_changed",
    inputTokens,
    outputTokens,
    cost: "unknown",
    warning: "Provider may bill this explicit diagnostic call.",
  });
}
