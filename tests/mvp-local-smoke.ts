import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const base = "http://localhost:3000";
const stateFile = process.env.MAS2_MVP_SESSION_FILE;
class Client {
  cookies = new Map<string, string>();
  async call(path: string, method = "GET", body?: unknown) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        origin: base,
        ...(body ? { "content-type": "application/json" } : {}),
        cookie: [...this.cookies]
          .map(([key, value]) => `${key}=${value}`)
          .join("; "),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const value of response.headers.getSetCookie()) {
      const [pair] = value.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const contentType = response.headers.get("content-type") ?? "";
    return {
      status: response.status,
      data: contentType.includes("json")
        ? await response.json()
        : await response.arrayBuffer(),
      retryAfter: Number(response.headers.get("retry-after") ?? 0),
    };
  }
}
async function expect(
  client: Client,
  path: string,
  method = "GET",
  body?: unknown,
  status = 200,
) {
  let result = await client.call(path, method, body);
  if (path === "/api/auth/sign-up/email" && result.status === 429) {
    await new Promise((resolve) =>
      setTimeout(resolve, (result.retryAfter + 1) * 1000),
    );
    result = await client.call(path, method, body);
  }
  assert.equal(
    result.status,
    status,
    `${path}: ${JSON.stringify(result.data)}`,
  );
  return result.data;
}
async function waitFor(client: Client, id: string, status: string) {
  for (let i = 0; i < 80; i++) {
    const detail = await expect(client, `/api/engine/runs/${id}`);
    if (detail.run.status === status) return detail;
    if (["FAILED", "REJECTED", "CANCELLED"].includes(detail.run.status))
      throw new Error(
        `Run ended as ${detail.run.status}: ${JSON.stringify(detail.events)}`,
      );
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Run did not reach ${status}`);
}
async function main() {
  const client = new Client();
  if (process.argv.includes("--resume")) {
    assert.ok(stateFile);
    const saved = JSON.parse(readFileSync(stateFile, "utf8"));
    client.cookies = new Map(saved.cookies);
    const detail = await expect(client, `/api/engine/runs/${saved.runId}`);
    assert.equal(detail.run.status, "COMPLETED");
    const report = await expect(
      client,
      `/api/reports/${saved.reportId}/export?versionId=${saved.versionId}&format=json`,
    );
    assert.equal(report.snapshot.run.id, saved.runId);
    console.log("MVP persistence after restart verified.");
    return;
  }
  const live = await fetch(`${base}/api/health/live`);
  assert.equal(live.status, 200);
  const ready = await fetch(`${base}/api/health/ready`);
  assert.equal(ready.status, 200);
  assert.equal((await fetch(`${base}/api/health`)).status, 401);
  const lab = await fetch("https://localhost:64134/headers-missing").catch(
    () => null,
  );
  assert.equal(
    lab,
    null,
    "Untrusted default CA should reject the lab certificate",
  );
  const suffix = randomBytes(5).toString("hex");
  const email = `mvp-${suffix}@example.test`;
  const password = `Mas2-${randomBytes(16).toString("hex")}!`;
  await expect(client, "/api/auth/sign-up/email", "POST", {
    name: "MVP Lab",
    email,
    password,
  });
  await expect(
    client,
    "/api/organizations",
    "POST",
    { name: `MVP Lab ${suffix}` },
    201,
  );
  const health = await expect(client, "/api/health");
  assert.equal(health.database, "connected");
  assert.equal(health.workers.engine.online, true);
  await expect(
    client,
    "/api/engine/runs",
    "POST",
    { name: "oversized", padding: "x".repeat(70000) },
    400,
  );
  const scope = "https://localhost:64134/headers-missing";
  const asset = await expect(
    client,
    "/api/assets",
    "POST",
    {
      name: "MVP synthetic lab",
      type: "Web Application",
      identifier: scope,
      environment: "Development",
      criticality: "High",
    },
    201,
  );
  const created = await expect(
    client,
    "/api/engine/runs",
    "POST",
    {
      name: "MVP local assessment",
      assetId: asset.id,
      objective: "Inspect synthetic lab headers",
      mode: "technical",
      scopeUrl: scope,
      requestedCapabilities: [
        "web.http_metadata",
        "web.security_headers",
        "web.tls_inspection",
      ],
      declaredAuthorization: true,
      requestedMaxRequests: 2,
      evidence: [],
    },
    201,
  );
  const id = created.run.id;
  await expect(client, `/api/engine/runs/${id}/action`, "POST", {
    action: "plan",
  });
  const planned = await waitFor(client, id, "AWAITING_APPROVAL");
  assert.ok(planned.plans[0]);
  await expect(client, `/api/engine/runs/${id}/action`, "POST", {
    action: "approve",
    validMinutes: 15,
  });
  const detail = await waitFor(client, id, "COMPLETED");
  assert.equal(detail.agentRuns.length, 4);
  assert.equal(detail.toolRuns.length, 3);
  assert.equal(detail.evidence.length, 3);
  const findings = await expect(
    client,
    `/api/findings?assetId=${asset.id}&pageSize=10`,
  );
  assert.ok(findings.total >= 3);
  const finding = findings.items[0];
  await expect(client, `/api/findings/${finding.id}`, "PATCH", {
    reviewState: "Confirmed",
  });
  const evidence = await expect(
    client,
    `/api/evidence/${detail.evidence[0].id}`,
  );
  assert.equal(evidence.integrity, "valid");
  const executive = await expect(
    client,
    "/api/reports/generate",
    "POST",
    {
      assessmentId: detail.run.assessmentId,
      type: "Executive",
      language: "pt-BR",
    },
    201,
  );
  const technical = await expect(
    client,
    "/api/reports/generate",
    "POST",
    {
      assessmentId: detail.run.assessmentId,
      type: "Technical",
      language: "en",
    },
    201,
  );
  for (const report of [executive, technical]) {
    const json = await expect(
      client,
      `/api/reports/${report.reportId}/export?versionId=${report.versionId}&format=json`,
    );
    assert.ok(json.snapshot.findings.length >= 3);
    const pdf = await expect(
      client,
      `/api/reports/${report.reportId}/export?versionId=${report.versionId}&format=pdf`,
    );
    assert.ok(pdf.byteLength > 4000);
  }
  const csv = await expect(client, "/api/findings/export");
  assert.ok(csv.byteLength > 100);
  for (const page of [
    "/",
    "/assets",
    "/assessments",
    "/agents",
    "/evidence",
    "/findings",
    "/reports",
    "/settings",
    "/organizations",
  ]) {
    const html = await expect(client, page);
    assert.ok(html.byteLength > 1000, `Empty UI response: ${page}`);
  }
  if (stateFile)
    writeFileSync(
      stateFile,
      JSON.stringify({
        email,
        password,
        cookies: [...client.cookies],
        runId: id,
        reportId: executive.reportId,
        versionId: executive.versionId,
      }),
    );
  console.log(
    JSON.stringify({
      status: detail.run.status,
      agents: detail.agentRuns.length,
      tools: detail.toolRuns.length,
      evidence: detail.evidence.length,
      findings: findings.total,
      executive: executive.reportId,
      technical: technical.reportId,
    }),
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
