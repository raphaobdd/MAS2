import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { runOnce } from "../scripts/engine-worker";
import { db } from "../src/db";
import { evidenceRecords } from "../src/db/schema";
import {
  canResolve,
  canReview,
  csvCell,
  evidenceIntegrity,
  findingFingerprint,
} from "../src/lib/finding-policy";

const base = process.env.MAS2_BASE_URL ?? "http://localhost:3000";
const openssl =
  process.env.MAS2_OPENSSL ?? "C:\\Program Files\\Git\\usr\\bin\\openssl.exe";
const dir = mkdtempSync(join(tmpdir(), "mas2-reports-"));
const key = join(dir, "key.pem");
const cert = join(dir, "cert.pem");
const suffix = randomBytes(5).toString("hex");
const password = `Mas2-${randomBytes(16).toString("hex")}!`;
class Client {
  private cookies = new Map<string, string>();
  async raw(path: string, method = "GET", body?: unknown) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        origin: base,
        ...(body ? { "content-type": "application/json" } : {}),
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return response;
  }
  async call(path: string, method = "GET", body?: unknown) {
    const response = await this.raw(path, method, body);
    return {
      status: response.status,
      data: await response.json().catch(() => null),
      retryAfter: Number(
        response.headers.get("retry-after") ??
          response.headers.get("x-retry-after") ??
          0,
      ),
    };
  }
}
async function expect(
  client: Client,
  path: string,
  method: string,
  body: unknown,
  status: number,
) {
  const result = await client.call(path, method, body);
  assert.equal(
    result.status,
    status,
    `${method} ${path}: ${JSON.stringify(result.data)}`,
  );
  return result.data;
}
async function signup(label: string) {
  const client = new Client();
  let result = await client.call("/api/auth/sign-up/email", "POST", {
    name: label,
    email: `${label.replaceAll(" ", "-").toLowerCase()}-${suffix}@example.test`,
    password,
  });
  if (result.status === 429) {
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        (Math.min(60, Math.max(1, result.retryAfter)) + 1) * 1000,
      ),
    );
    result = await client.call("/api/auth/sign-up/email", "POST", {
      name: label,
      email: `${label.replaceAll(" ", "-").toLowerCase()}-${suffix}@example.test`,
      password,
    });
  }
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return {
    client,
    userId: result.data.user.id,
    email: `${label.replaceAll(" ", "-").toLowerCase()}-${suffix}@example.test`,
  };
}
async function invite(
  owner: Client,
  member: ReturnType<typeof signup> extends Promise<infer T> ? T : never,
  role: string,
) {
  const invitation = await expect(
    owner,
    "/api/organization/invitations",
    "POST",
    { email: member.email, role },
    201,
  );
  const token = new URL(invitation.inviteUrl).searchParams.get("token");
  await expect(
    member.client,
    "/api/invitations/accept",
    "POST",
    { token },
    200,
  );
}
async function technicalRun(
  client: Client,
  assetId: string,
  scope: string,
  name: string,
) {
  const created = await expect(
    client,
    "/api/engine/runs",
    "POST",
    {
      name,
      assetId,
      objective: `Inspect synthetic laboratory headers for ${name}`,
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
  await expect(
    client,
    `/api/engine/runs/${id}/action`,
    "POST",
    { action: "plan" },
    200,
  );
  await runOnce();
  await expect(
    client,
    `/api/engine/runs/${id}/action`,
    "POST",
    { action: "approve" },
    200,
  );
  await runOnce();
  const detail = await expect(
    client,
    `/api/engine/runs/${id}`,
    "GET",
    undefined,
    200,
  );
  assert.equal(detail.run.status, "COMPLETED", JSON.stringify(detail.events));
  return detail;
}
async function main() {
  assert.ok(canReview("Pending Review", "Confirmed"));
  assert.ok(!canReview("False Positive", "Confirmed"));
  assert.ok(!canResolve("Resolved", "Risk Accepted"));
  assert.equal(evidenceIntegrity("abc", "bad"), "mismatch");
  assert.equal(csvCell("=2+2"), '"\'=2+2"');
  const fingerprint = findingFingerprint({
    organizationId: "a",
    assetId: "b",
    location: "x",
    ruleId: "r",
    context: "HEAD",
  });
  assert.equal(
    fingerprint,
    findingFingerprint({
      organizationId: "a",
      assetId: "b",
      location: "x",
      ruleId: "r",
      context: "HEAD",
    }),
  );
  assert.notEqual(
    fingerprint,
    findingFingerprint({
      organizationId: "other",
      assetId: "b",
      location: "x",
      ruleId: "r",
      context: "HEAD",
    }),
  );
  const generated = spawnSync(
    openssl,
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost",
    ],
    { stdio: "pipe" },
  );
  assert.equal(generated.status, 0, generated.stderr.toString());
  let requests = 0;
  const fixture = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (_req, res) => {
      requests++;
      res.writeHead(200, {
        "content-type": "text/plain",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'self'",
        "content-length": "0",
      });
      res.end();
    },
  );
  await new Promise<void>((resolve) => fixture.listen(0, "127.0.0.1", resolve));
  try {
    const address = fixture.address();
    if (!address || typeof address === "string")
      throw new Error("No fixture port");
    const scope = `https://localhost:${address.port}/`;
    process.env.SECURITY_LAB_ORIGIN = new URL(scope).origin;
    process.env.SECURITY_LAB_CA_FILE = cert;
    const owner = await signup("Report Owner");
    const other = await signup("Report Other");
    const viewer = await signup("Report Viewer");
    const analyst = await signup("Report Analyst");
    const createdOrg = await expect(
      owner.client,
      "/api/organizations",
      "POST",
      { name: `MAS2-005 Lab ${suffix}` },
      201,
    );
    if (process.env.MAS2_SCREENSHOT_SESSION_FILE)
      writeFileSync(
        process.env.MAS2_SCREENSHOT_SESSION_FILE,
        JSON.stringify({
          email: owner.email,
          password,
          organizationId: createdOrg.id,
        }),
      );
    await expect(
      other.client,
      "/api/organizations",
      "POST",
      { name: `Other Org ${suffix}` },
      201,
    );
    await invite(owner.client, viewer, "VIEWER");
    await invite(owner.client, analyst, "ANALYST");
    const asset = await expect(
      owner.client,
      "/api/assets",
      "POST",
      {
        name: "Synthetic HTTPS lab",
        type: "Web Application",
        identifier: scope,
        environment: "Development",
        criticality: "High",
      },
      201,
    );
    const first = await technicalRun(
      owner.client,
      asset.id,
      scope,
      "First run",
    );
    assert.equal(first.toolRuns.length, 3);
    const firstList = await expect(
      owner.client,
      `/api/findings?assetId=${asset.id}`,
      "GET",
      undefined,
      200,
    );
    assert.ok(firstList.total >= 3);
    const finding =
      firstList.items.find((item: { title: string }) =>
        item.title.startsWith("strict-transport-security"),
      ) ?? firstList.items[0];
    assert.equal(finding.occurrenceCount, 1);
    const detail = await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "GET",
      undefined,
      200,
    );
    assert.ok(detail.evidence.length > 0);
    assert.ok(
      detail.evidence.every(
        (item: { integrity: string }) => item.integrity === "valid",
      ),
    );
    assert.equal(detail.reviewState, "Pending Review");
    await expect(
      other.client,
      `/api/findings/${finding.id}`,
      "GET",
      undefined,
      404,
    );
    await expect(
      other.client,
      `/api/evidence/${detail.evidence[0].id}`,
      "GET",
      undefined,
      404,
    );
    await expect(
      viewer.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { reviewState: "Confirmed" },
      403,
    );
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { reviewState: "False Positive" },
      400,
    );
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { reviewState: "Confirmed" },
      200,
    );
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { assigneeId: analyst.userId },
      200,
    );
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { status: "In Progress" },
      200,
    );
    await expect(
      analyst.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { status: "Risk Accepted", reason: "Synthetic test" },
      403,
    );
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { status: "Resolved" },
      400,
    );
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { status: "Resolved", reason: "Declared resolved in synthetic lab" },
      200,
    );
    const second = await technicalRun(
      owner.client,
      asset.id,
      scope,
      "Second run",
    );
    const secondList = await expect(
      owner.client,
      `/api/findings?assetId=${asset.id}`,
      "GET",
      undefined,
      200,
    );
    assert.equal(secondList.total, firstList.total);
    const recurrent = secondList.items.find(
      (item: { id: string }) => item.id === finding.id,
    );
    assert.equal(recurrent.occurrenceCount, 2);
    assert.equal(recurrent.status, "Open");
    const recurrenceDetail = await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "GET",
      undefined,
      200,
    );
    assert.ok(
      recurrenceDetail.history.some(
        (item: { event: string }) => item.event === "reopened",
      ),
    );
    assert.equal(recurrenceDetail.evidence.length, 2);
    assert.equal(requests, 2);
    const evidenceId = recurrenceDetail.evidence[0].id;
    await db()
      .update(evidenceRecords)
      .set({ content: "tampered" })
      .where(eq(evidenceRecords.id, evidenceId));
    const corrupt = await expect(
      owner.client,
      `/api/evidence/${evidenceId}`,
      "GET",
      undefined,
      200,
    );
    assert.equal(corrupt.integrity, "mismatch");
    await db()
      .update(evidenceRecords)
      .set({ content: recurrenceDetail.evidence[0].content })
      .where(eq(evidenceRecords.id, evidenceId));
    const executive = await expect(
      owner.client,
      "/api/reports/generate",
      "POST",
      {
        assessmentId: second.run.assessmentId,
        type: "Executive",
        language: "pt-BR",
      },
      201,
    );
    const technical = await expect(
      owner.client,
      "/api/reports/generate",
      "POST",
      {
        assessmentId: second.run.assessmentId,
        type: "Technical",
        language: "en",
      },
      201,
    );
    await expect(
      other.client,
      `/api/reports/${executive.reportId}/export?versionId=${executive.versionId}&format=json`,
      "GET",
      undefined,
      404,
    );
    const json1 = await expect(
      owner.client,
      `/api/reports/${executive.reportId}/export?versionId=${executive.versionId}&format=json`,
      "GET",
      undefined,
      200,
    );
    assert.equal(json1.snapshot.findings.length, secondList.total);
    assert.equal(json1.snapshot.run.mockProvider, true);
    const pdf1 = await owner.client.raw(
      `/api/reports/${executive.reportId}/export?versionId=${executive.versionId}&format=pdf`,
    );
    assert.equal(pdf1.status, 200);
    const bytes1 = Buffer.from(await pdf1.arrayBuffer());
    assert.equal(bytes1.subarray(0, 4).toString(), "%PDF");
    const pdf2 = await owner.client.raw(
      `/api/reports/${technical.reportId}/export?versionId=${technical.versionId}&format=pdf`,
    );
    assert.equal(pdf2.status, 200);
    const bytes2 = Buffer.from(await pdf2.arrayBuffer());
    assert.equal(bytes2.subarray(0, 4).toString(), "%PDF");
    mkdirSync("examples", { recursive: true });
    writeFileSync("examples/mas2-005-executive.pdf", bytes1);
    writeFileSync("examples/mas2-005-technical.pdf", bytes2);
    await expect(
      owner.client,
      `/api/findings/${finding.id}`,
      "PATCH",
      { reviewState: "Inconclusive", reason: "Further review required" },
      200,
    );
    const executiveV2 = await expect(
      owner.client,
      "/api/reports/generate",
      "POST",
      {
        assessmentId: second.run.assessmentId,
        reportId: executive.reportId,
        type: "Executive",
        language: "pt-BR",
      },
      201,
    );
    assert.equal(executiveV2.version, 2);
    const oldAgain = await expect(
      owner.client,
      `/api/reports/${executive.reportId}/export?versionId=${executive.versionId}&format=json`,
      "GET",
      undefined,
      200,
    );
    const newJson = await expect(
      owner.client,
      `/api/reports/${executive.reportId}/export?versionId=${executiveV2.versionId}&format=json`,
      "GET",
      undefined,
      200,
    );
    assert.equal(oldAgain.contentHash, json1.contentHash);
    assert.notEqual(newJson.contentHash, json1.contentHash);
    const csv = await owner.client.raw(
      `/api/findings/export?assetId=${asset.id}`,
    );
    assert.equal(csv.status, 200);
    assert.ok((await csv.text()).includes(finding.title));
    const manual = await expect(
      owner.client,
      "/api/findings",
      "POST",
      {
        assetId: asset.id,
        assessmentId: second.run.assessmentId,
        title: "=2+2 synthetic formula",
        description: "Synthetic manual observation",
        category: "Synthetic",
        severity: "Low",
        severityRationale: "Manually classified for test",
        impact: "None demonstrated",
        recommendation: "Review",
      },
      201,
    );
    const csv2 = await owner.client.raw(
      `/api/findings/export?assetId=${asset.id}`,
    );
    assert.ok((await csv2.text()).includes("'=2+2 synthetic formula"));
    await expect(
      viewer.client,
      `/api/findings/${manual.id}`,
      "PATCH",
      { status: "Resolved", reason: "No" },
      403,
    );
    const dashboard = await expect(
      owner.client,
      "/api/dashboard",
      "GET",
      undefined,
      200,
    );
    assert.ok(
      dashboard.risk.byCategory.some(
        (item: { key: string }) => item.key === "HTTP Security Headers",
      ),
    );
    console.log(
      JSON.stringify({
        firstRun: first.run.id,
        secondRun: second.run.id,
        findingCount: firstList.total,
        recurring: recurrent.occurrenceCount,
        evidenceIntegrity: corrupt.integrity,
        reports: [executive.reportId, technical.reportId],
        versions: 2,
        pdfBytes: [bytes1.length, bytes2.length],
        fixtureRequests: requests,
      }),
    );
  } finally {
    await new Promise<void>((resolve) => fixture.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
    delete process.env.SECURITY_LAB_ORIGIN;
    delete process.env.SECURITY_LAB_CA_FILE;
  }
}
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
