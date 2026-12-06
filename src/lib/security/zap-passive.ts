import { z } from "zod";

const capturedResponse = z.object({
  status: z.number().int().min(100).max(599),
  headers: z.record(z.string(), z.string()),
  durationMs: z.number().nonnegative(),
  redirect: z.string().nullable(),
});
const allowedHeaders = new Set([
  "content-type",
  "content-length",
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
]);
export function buildPassiveCapture(raw: unknown, scopeUrl: string) {
  const response = capturedResponse.parse(raw);
  const url = new URL(scopeUrl);
  return {
    version: 1,
    request: { method: "HEAD" as const, url: `${url.origin}${url.pathname}` },
    response: {
      status: response.status,
      headers: Object.fromEntries(
        Object.entries(response.headers)
          .filter(([name]) => allowedHeaders.has(name.toLowerCase()))
          .map(([name, value]) => [name.toLowerCase(), value.slice(0, 500)]),
      ),
    },
    body: null,
    replayAllowed: false as const,
  };
}
export async function executePassiveAnalysis(
  raw: unknown,
  scopeUrl: string,
): Promise<never> {
  buildPassiveCapture(raw, scopeUrl);
  throw new Error("Isolated ZAP runtime unavailable");
}
