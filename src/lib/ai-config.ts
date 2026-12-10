import { z } from "zod";

export const providerKinds = [
  "mock",
  "openai",
  "google",
  "xai",
  "anthropic",
] as const;
export type ProviderKind = (typeof providerKinds)[number];
export const providerSchema = z.enum(providerKinds);
export const modelSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/);
export const limitsSchema = z.object({
  maxOutputTokens: z.number().int().min(1).max(1000).default(1000),
  maxCalls: z.number().int().min(1).max(4).default(1),
  timeoutMs: z.number().int().min(1000).max(60000).default(20000),
  maxAttempts: z.number().int().min(1).max(3).default(1),
  temperature: z.number().min(0).max(2).nullable().default(null),
  budgetCents: z.number().int().min(0).max(1000000).nullable().default(null),
});
export type AiLimits = z.infer<typeof limitsSchema>;
export const defaultLimits: AiLimits = limitsSchema.parse({});

export const providerDocs: Record<ProviderKind, string> = {
  mock: "",
  openai: "https://platform.openai.com/docs/models",
  google: "https://ai.google.dev/gemini-api/docs/models",
  xai: "https://docs.x.ai/docs/models",
  anthropic: "https://docs.anthropic.com/en/docs/about-claude/models/overview",
};
