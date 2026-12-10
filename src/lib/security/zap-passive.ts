import { z } from "zod";
import { runIsolatedZap } from "./zap-runtime";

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
export const passiveImportOptions = Object.freeze({
  sendRequests: false,
  maxMessages: 1,
});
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

export function buildPassiveHar(raw: unknown, scopeUrl: string) {
  const capture = buildPassiveCapture(raw, scopeUrl);
  return {
    log: {
      version: "1.2",
      creator: { name: "MAS2", version: "2" },
      entries: [
        {
          startedDateTime: new Date().toISOString(),
          time: capturedResponse.parse(raw).durationMs,
          request: {
            method: "HEAD",
            url: capture.request.url,
            httpVersion: "HTTP/1.1",
            headers: [],
            queryString: [],
            cookies: [],
            headersSize: -1,
            bodySize: 0,
          },
          response: {
            status: capture.response.status,
            statusText: "",
            httpVersion: "HTTP/1.1",
            headers: Object.entries(capture.response.headers).map(
              ([name, value]) => ({ name, value }),
            ),
            cookies: [],
            content: {
              size: 0,
              mimeType: capture.response.headers["content-type"] ?? "",
            },
            redirectURL: "",
            headersSize: -1,
            bodySize: 0,
          },
          cache: {},
          timings: {
            send: 0,
            wait: capturedResponse.parse(raw).durationMs,
            receive: 0,
          },
        },
      ],
    },
  };
}

const passiveAlert = z.object({
  pluginId: z.string().max(30),
  alert: z.string().max(300),
  riskcode: z.string().max(2).optional(),
  confidence: z.string().max(30).optional(),
  url: z.url(),
  evidence: z.string().max(500).optional(),
  reference: z.string().max(2000).optional(),
});
export function normalizePassiveAlerts(
  raw: unknown,
  scopeUrl: string,
  zapVersion: string,
) {
  const alerts = z.array(passiveAlert).max(100).parse(raw);
  const scope = new URL(scopeUrl);
  const records = new Map<
    string,
    {
      tool: "web.passive_analysis";
      toolVersion: string;
      rule: string;
      title: string;
      scope: string;
      classification: "observation";
      references: string[];
      evidence: string[];
      occurrences: number;
      limitation: string;
    }
  >();
  for (const alert of alerts) {
    const url = new URL(alert.url);
    if (url.origin !== scope.origin || url.pathname !== scope.pathname)
      throw new Error("Passive alert outside approved scope");
    const key = `${alert.pluginId}:${scope.origin}${scope.pathname}`;
    const existing = records.get(key);
    const evidence = alert.evidence ? [alert.evidence] : [];
    if (existing) {
      existing.occurrences += 1;
      existing.evidence.push(...evidence);
      continue;
    }
    records.set(key, {
      tool: "web.passive_analysis",
      toolVersion: zapVersion,
      rule: alert.pluginId,
      title: alert.alert,
      scope: `${scope.origin}${scope.pathname}`,
      classification: "observation",
      references: (alert.reference ?? "")
        .split(/\s+/)
        .filter((value) => /^https:\/\//.test(value))
        .slice(0, 5),
      evidence,
      occurrences: 1,
      limitation:
        "Passive ZAP alert from one imported HTTP record; exploitation was not verified.",
    });
  }
  return [...records.values()];
}
export async function executePassiveAnalysis(
  raw: unknown,
  scopeUrl: string,
  signal?: AbortSignal,
) {
  const har = buildPassiveHar(raw, scopeUrl);
  const result = await runIsolatedZap(har, signal);
  return {
    version: result.version,
    metrics: result.metrics,
    importedAt: new Date().toISOString(),
    alerts: normalizePassiveAlerts(result.alerts, scopeUrl, result.version),
    limitations: [
      "One previously captured HEAD response",
      "No replay or active scanning",
      "Alert does not prove exploitation",
    ],
  };
}
