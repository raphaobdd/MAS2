import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiProviderConfigs, auditEvents } from "@/db/schema";
import {
  defaultLimits,
  limitsSchema,
  modelSchema,
  providerDocs,
  providerSchema,
} from "@/lib/ai-config";
import { encryptCredential } from "@/lib/ai-credentials";
import { activeContext, authorize, badRequest, parseJsonBody } from "@/lib/api";

const inputSchema = z.object({
  provider: providerSchema,
  model: modelSchema,
  apiKey: z.string().trim().min(8).max(4096).optional(),
  enabled: z.boolean().default(false),
  isDefault: z.boolean().default(false),
  limits: limitsSchema.default(defaultLimits),
});

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select()
    .from(aiProviderConfigs)
    .where(eq(aiProviderConfigs.organizationId, context.organizationId));
  return Response.json({
    providers: rows.map(
      ({
        encryptedKey,
        testedFingerprint: _testedFingerprint,
        testLeaseId: _testLeaseId,
        testLeaseUntil: _testLeaseUntil,
        ...row
      }) => ({
        ...row,
        configured: Boolean(encryptedKey),
        keySuffix: row.keySuffix ? `••••${row.keySuffix}` : null,
        docs: providerDocs[row.provider as keyof typeof providerDocs] ?? null,
      }),
    ),
    mock: {
      provider: "mock",
      model: "mock-v1",
      enabled: true,
      configured: true,
      testStatus: "validated",
      docs: null,
    },
  });
}

export async function PUT(request: Request) {
  const context = await authorize(request, "agents.configure");
  if (context instanceof Response) return context;
  let input: z.infer<typeof inputSchema>;
  try {
    input = inputSchema.parse(await parseJsonBody(request, 8192));
  } catch {
    return badRequest("Invalid provider configuration");
  }
  if (input.provider === "mock" || input.model === "mock-v1")
    return badRequest("Use the built-in Mock provider separately");
  const existing = await db()
    .select()
    .from(aiProviderConfigs)
    .where(
      and(
        eq(aiProviderConfigs.organizationId, context.organizationId),
        eq(aiProviderConfigs.provider, input.provider),
      ),
    );
  if (!input.apiKey && !existing[0]?.encryptedKey)
    return badRequest("API key required for a new provider");
  const encryptedKey = input.apiKey
    ? encryptCredential(input.apiKey, context.organizationId, input.provider)
    : existing[0].encryptedKey;
  await db().transaction(async (tx) => {
    if (input.isDefault)
      await tx
        .update(aiProviderConfigs)
        .set({ isDefault: false })
        .where(eq(aiProviderConfigs.organizationId, context.organizationId));
    await tx
      .insert(aiProviderConfigs)
      .values({
        organizationId: context.organizationId,
        provider: input.provider,
        model: input.model,
        encryptedKey,
        keySuffix: input.apiKey
          ? input.apiKey.slice(-4)
          : existing[0]?.keySuffix,
        enabled: input.enabled,
        isDefault: input.isDefault,
        testStatus: "untested",
        limits: input.limits,
      })
      .onConflictDoUpdate({
        target: [aiProviderConfigs.organizationId, aiProviderConfigs.provider],
        set: {
          model: input.model,
          encryptedKey,
          keySuffix: input.apiKey
            ? input.apiKey.slice(-4)
            : existing[0]?.keySuffix,
          enabled: input.enabled,
          isDefault: input.isDefault,
          testStatus: "untested",
          testedAt: null,
          testedFingerprint: null,
          testLeaseId: null,
          limits: input.limits,
          updatedAt: new Date(),
        },
      });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: input.apiKey
        ? existing.length
          ? "ai.credential.replace"
          : "ai.credential.create"
        : "ai.provider.update",
      resource: "ai_provider",
      resourceId: input.provider,
    });
  });
  return Response.json({ provider: input.provider, saved: true });
}

export async function DELETE(request: Request) {
  const context = await authorize(request, "agents.configure");
  if (context instanceof Response) return context;
  const provider = providerSchema.safeParse(
    new URL(request.url).searchParams.get("provider"),
  );
  if (!provider.success || provider.data === "mock")
    return badRequest("Invalid provider");
  await db().transaction(async (tx) => {
    await tx
      .update(aiProviderConfigs)
      .set({
        encryptedKey: null,
        keySuffix: null,
        enabled: false,
        isDefault: false,
        testStatus: "unconfigured",
        testedAt: null,
        testedFingerprint: null,
        testLeaseId: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(aiProviderConfigs.organizationId, context.organizationId),
          eq(aiProviderConfigs.provider, provider.data),
        ),
      );
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "ai.credential.delete",
      resource: "ai_provider",
      resourceId: provider.data,
    });
  });
  return Response.json({ provider: provider.data, deleted: true });
}
