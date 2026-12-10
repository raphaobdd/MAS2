import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  agentRuns,
  aiExecutionPolicies,
  type assessmentRuns,
} from "@/db/schema";
import type { AgentInput, ProviderKind } from "@/lib/engine/providers";

export const dataCategories = [
  "objective",
  "asset_name",
  "supplied_evidence",
  "technical_evidence",
  "agent_results",
] as const;
export const policySchema = z.object({
  enabled: z.boolean(),
  allowedProviders: z
    .array(z.enum(["openai", "google", "xai", "anthropic"]))
    .max(4),
  dataCategories: z.array(z.enum(dataCategories)).max(5),
  maxCallsPerRun: z.number().int().min(1).max(16),
  confirmTransmissionAndCharges: z.literal(true).optional(),
});

export function globalAiAllowed() {
  return (
    process.env.AI_GLOBAL_EMERGENCY_DISABLE !== "true" &&
    (process.env.AI_EXTERNAL_EXECUTION_APPROVED === "true" ||
      process.env.MAS2_LOCAL_PROFILE === "true")
  );
}

export async function ensureExternalAiAllowed(
  run: typeof assessmentRuns.$inferSelect,
  provider: Exclude<ProviderKind, "mock">,
  input: AgentInput,
  alreadyReserved = false,
) {
  if (!globalAiAllowed()) throw new Error("Global external AI lock is active");
  const [policy] = await db()
    .select()
    .from(aiExecutionPolicies)
    .where(eq(aiExecutionPolicies.organizationId, run.organizationId));
  if (
    !policy?.enabled ||
    policy.revokedAt ||
    !policy.allowedProviders.includes(provider)
  )
    throw new Error("Organization external AI authorization is inactive");
  if (!run.aiDataAuthorizationAt)
    throw new Error("Assessment data transmission was not authorized");
  const required = ["objective", "asset_name"];
  if (input.evidence.some((item) => item.source === "user_supplied"))
    required.push("supplied_evidence");
  if (input.evidence.some((item) => item.source === "technical"))
    required.push("technical_evidence");
  if (input.prior !== undefined) required.push("agent_results");
  if (required.some((category) => !policy.dataCategories.includes(category)))
    throw new Error("Assessment data category is not authorized");
  const calls = await db()
    .select({ provider: agentRuns.provider })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.organizationId, run.organizationId),
        eq(agentRuns.runId, run.id),
      ),
    );
  if (
    calls.filter((item) => item.provider !== "mock").length >=
    policy.maxCallsPerRun + (alreadyReserved ? 1 : 0)
  )
    throw new Error("Organization AI call limit reached");
}
