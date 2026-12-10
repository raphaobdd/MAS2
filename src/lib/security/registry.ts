import { z } from "zod";
import { type Destination, head, inspectTls } from "./network";
import { executePassiveAnalysis } from "./zap-passive";
import { zapRuntimeStatus } from "./zap-runtime";

const headOutput = z.object({
  status: z.number(),
  headers: z.record(z.string(), z.string()),
  durationMs: z.number(),
  redirect: z.string().nullable(),
});
const tlsOutput = z.object({
  validTo: z.string(),
  issuer: z.string(),
  hostnameMatches: z.boolean(),
  chainValid: z.boolean(),
  protocol: z.string().nullable(),
  durationMs: z.number(),
});
const headerNames = [
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
] as const;
export function analyzeHeaders(
  value: z.infer<typeof headOutput>,
  secure: boolean,
) {
  return headerNames.map((name) => {
    const observed = value.headers[name];
    const applicable = name !== "strict-transport-security" || secure;
    const weak =
      (name === "x-content-type-options" &&
        observed?.toLowerCase() !== "nosniff") ||
      (name === "x-frame-options" &&
        observed &&
        !/^(deny|sameorigin)$/i.test(observed));
    return {
      name,
      state: !applicable
        ? "not_applicable"
        : observed
          ? weak
            ? "potentially_inadequate"
            : "observed"
          : "absent",
      evidence: observed?.slice(0, 500) ?? null,
      rationale: !applicable
        ? "HSTS applies to HTTPS"
        : observed
          ? "Header observed in the authorized HEAD response"
          : "Header absent from the authorized HEAD response; exploitability was not tested",
      limitation: "HEAD response only; application behavior was not tested",
      recommendation:
        !applicable || (observed && !weak)
          ? "Review policy during routine hardening"
          : `Review ${name} configuration`,
    };
  });
}
export type ToolContext = {
  destination: Destination;
  signal: AbortSignal;
  prior?: unknown;
};
export const registry = {
  "web.http_metadata": {
    id: "web.http_metadata",
    name: "HTTP metadata",
    version: "1.0.0",
    description: "One bounded HEAD request",
    category: "web",
    capability: "web.http_metadata",
    assetTypes: ["web", "website", "url"],
    inputSchema: z.object({ scopeUrl: z.url() }),
    outputSchema: headOutput,
    authorization: "Exact approved URL; one request",
    timeoutMs: 5000,
    maxRequests: 1,
    available: true,
    execute: async ({ destination, signal }: ToolContext) =>
      head(destination, signal),
  },
  "web.security_headers": {
    id: "web.security_headers",
    name: "Security headers",
    version: "1.0.0",
    description: "Deterministic analysis of the prior HEAD response",
    category: "web",
    capability: "web.security_headers",
    assetTypes: ["web", "website", "url"],
    inputSchema: headOutput,
    outputSchema: z.array(
      z.object({
        name: z.string(),
        state: z.string(),
        evidence: z.string().nullable(),
        rationale: z.string(),
        limitation: z.string(),
        recommendation: z.string(),
      }),
    ),
    authorization: "Approved HEAD evidence",
    timeoutMs: 1000,
    maxRequests: 0,
    available: true,
    execute: async ({ destination, prior }: ToolContext) =>
      analyzeHeaders(
        headOutput.parse(prior),
        destination.url.protocol === "https:",
      ),
  },
  "web.tls_inspection": {
    id: "web.tls_inspection",
    name: "TLS inspection",
    version: "1.0.0",
    description: "One validated TLS handshake",
    category: "web",
    capability: "web.tls_inspection",
    assetTypes: ["web", "website", "url"],
    inputSchema: z.object({ scopeUrl: z.url() }),
    outputSchema: tlsOutput,
    authorization: "Exact approved HTTPS endpoint; one connection",
    timeoutMs: 5000,
    maxRequests: 1,
    available: true,
    execute: async ({ destination, signal }: ToolContext) =>
      inspectTls(destination, signal),
  },
  "web.passive_analysis": {
    id: "web.passive_analysis",
    name: "ZAP passive analysis",
    version: "1.0.0",
    description: "Sanitized captured HTTP records only; no replay",
    category: "web",
    capability: "web.passive_analysis",
    assetTypes: ["web", "website", "url"],
    inputSchema: headOutput,
    outputSchema: z.object({
      version: z.string(),
      metrics: z.object({
        startupMs: z.number().nonnegative(),
        importMs: z.number().nonnegative(),
        processingMs: z.number().nonnegative(),
        totalMs: z.number().nonnegative(),
      }),
      importedAt: z.string(),
      alerts: z
        .array(
          z.object({
            tool: z.literal("web.passive_analysis"),
            toolVersion: z.string(),
            rule: z.string(),
            title: z.string(),
            scope: z.url(),
            classification: z.literal("observation"),
            references: z.array(z.url()),
            evidence: z.array(z.string()),
            occurrences: z.number().int().positive(),
            limitation: z.string(),
          }),
        )
        .max(100),
      limitations: z.array(z.string()),
    }),
    authorization: "Isolated ZAP runtime and approved capture",
    timeoutMs: 100_000,
    maxRequests: 0,
    get available() {
      return zapRuntimeStatus().operational;
    },
    execute: async ({ destination, prior, signal }: ToolContext) =>
      executePassiveAnalysis(prior, destination.url.href, signal),
  },
} as const;
export type ToolId = keyof typeof registry;
export function selectedTools(capabilities: string[]): ToolId[] {
  const known = Object.keys(registry);
  if (
    !capabilities.length ||
    capabilities.some(
      (id) => !known.includes(id) || !registry[id as ToolId].available,
    )
  )
    throw new Error("Unknown or unavailable capability");
  return known.filter((id) => capabilities.includes(id)) as ToolId[];
}
