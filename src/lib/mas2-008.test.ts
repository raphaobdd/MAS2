import assert from "node:assert/strict";
import { test } from "node:test";
import { diagnosticAdmission, diagnosticFingerprint } from "./ai-diagnostic";
import { globalAiAllowed, policySchema } from "./ai-policy";
import { mockProvider } from "./engine/providers";
import { generateReportContent } from "./report-orchestrator";
import {
  buildPassiveCapture,
  buildPassiveHar,
  normalizePassiveAlerts,
  passiveImportOptions,
} from "./security/zap-passive";

test("Mock plan reflects the approved technical scope and limits", async () => {
  const input = {
    objective: "Review synthetic laboratory headers",
    assetName: "Synthetic lab",
    evidence: [],
    mode: "technical" as const,
    scopeUrl: "https://localhost:64134/headers-missing",
    capabilities: ["web.http_metadata", "web.security_headers"],
    maxRequests: 1,
  };
  const plan = (
    await mockProvider.run(
      "orchestrator",
      "mock-v1",
      input,
      new AbortController().signal,
    )
  ).output as {
    technical: { scope: string; capabilities: string[]; maxRequests: number };
    steps: { capabilities: string[] }[];
    limitations: string[];
  };
  assert.equal(plan.technical.scope, input.scopeUrl);
  assert.deepEqual(plan.technical.capabilities, input.capabilities);
  assert.equal(plan.technical.maxRequests, 1);
  assert.deepEqual(plan.steps[0].capabilities, ["read_supplied_evidence"]);
  assert.doesNotMatch(plan.limitations.join(" "), /Evidence-only/);
  const evidenceOnly = (
    await mockProvider.run(
      "orchestrator",
      "mock-v1",
      { ...input, mode: "evidence_only" },
      new AbortController().signal,
    )
  ).output as { technical?: unknown };
  assert.equal(evidenceOnly.technical, undefined);
});

test("diagnostic gate limits concurrency and frequency without provider calls", () => {
  const now = Date.now();
  assert.equal(diagnosticAdmission(now, new Date(now + 10_000), null), "busy");
  assert.equal(
    diagnosticAdmission(now, null, new Date(now - 30_000)),
    "rate_limited",
  );
  assert.equal(
    diagnosticAdmission(now, new Date(now - 1), new Date(now - 60_000)),
    "reserved",
  );
  assert.notEqual(
    diagnosticFingerprint("cipher-A", "model", {}),
    diagnosticFingerprint("cipher-B", "model", {}),
  );
});

test("organization policy needs explicit categories and global emergency lock wins", () => {
  assert.equal(
    policySchema.safeParse({
      enabled: true,
      allowedProviders: ["openai"],
      dataCategories: ["objective", "asset_name", "agent_results"],
      maxCallsPerRun: 4,
      confirmTransmissionAndCharges: true,
    }).success,
    true,
  );
  assert.equal(
    policySchema.safeParse({
      enabled: true,
      allowedProviders: ["unknown"],
      dataCategories: [],
      maxCallsPerRun: 4,
    }).success,
    false,
  );
  const prior = process.env.AI_GLOBAL_EMERGENCY_DISABLE;
  try {
    process.env.AI_GLOBAL_EMERGENCY_DISABLE = "true";
    assert.equal(globalAiAllowed(), false);
  } finally {
    if (prior === undefined) delete process.env.AI_GLOBAL_EMERGENCY_DISABLE;
    else process.env.AI_GLOBAL_EMERGENCY_DISABLE = prior;
  }
});

test("passive HAR contract contains only sanitized recorded response", () => {
  const raw = {
    status: 200,
    headers: {
      "content-security-policy": "default-src 'self'",
      "set-cookie": "secret=never",
      "content-type": "text/html",
    },
    durationMs: 10,
    redirect: null,
  };
  const capture = buildPassiveCapture(
    raw,
    "https://localhost:64134/healthy?token=hidden",
  );
  const har = buildPassiveHar(
    raw,
    "https://localhost:64134/healthy?token=hidden",
  );
  assert.equal(capture.request.url, "https://localhost:64134/healthy");
  assert.equal(har.log.entries[0].request.method, "HEAD");
  assert.equal(har.log.entries[0].request.url, capture.request.url);
  assert.deepEqual(passiveImportOptions, {
    sendRequests: false,
    maxMessages: 1,
  });
  assert.doesNotMatch(JSON.stringify(har), /secret=never|token=hidden/);
});

test("passive alerts remain observations, deduplicate and reject out-of-scope URLs", () => {
  const alert = {
    pluginId: "10001",
    alert: "Synthetic header observation",
    riskcode: "1",
    url: "https://localhost:64134/healthy",
    evidence: "header absent",
    reference: "https://www.zaproxy.org/docs/",
  };
  const normalized = normalizePassiveAlerts(
    [alert, alert],
    alert.url,
    "2.17.1",
  );
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].occurrences, 2);
  assert.equal(normalized[0].classification, "observation");
  assert.equal(normalized[0].evidence.length, 2);
  assert.throws(
    () =>
      normalizePassiveAlerts(
        [{ ...alert, url: "https://example.com/" }],
        alert.url,
        "2.17.1",
      ),
    /outside approved scope/,
  );
});

test("legacy report path cannot bypass authorized external AI policy", async () => {
  await assert.rejects(
    generateReportContent("Synthetic report", [], true),
    /disabled/,
  );
  const report = await generateReportContent("Synthetic report", [], false);
  assert.equal(report.stages, "deterministic");
});
