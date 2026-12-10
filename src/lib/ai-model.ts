import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createXai } from "@ai-sdk/xai";
import type { LanguageModel } from "ai";
import type { ProviderKind } from "./ai-config";

export function aiModel(
  provider: Exclude<ProviderKind, "mock">,
  model: string,
  apiKey: string,
): LanguageModel {
  switch (provider) {
    case "openai":
      return createOpenAI({ apiKey })(model);
    case "google":
      return createGoogleGenerativeAI({ apiKey })(model);
    case "xai":
      return createXai({ apiKey })(model);
    case "anthropic":
      return createAnthropic({ apiKey })(model);
  }
}

export function connectionStatus(error: unknown) {
  const status =
    (error as { statusCode?: number; status?: number })?.statusCode ??
    (error as { status?: number })?.status;
  if (status === 401 || status === 403) return "invalid_credential";
  if (status === 404 || status === 400) return "model_unavailable";
  if (status === 429) return "rate_limited";
  return "connection_failed";
}
