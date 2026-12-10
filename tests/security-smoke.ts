import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { runOnce } from "../scripts/engine-worker";
import { db } from "../src/db";
import {
  evidenceRecords,
  executionAuthorizations,
  findings,
  toolRuns,
} from "../src/db/schema";
import { resolveDestination } from "../src/lib/security/network";
import { analyzeHeaders, registry } from "../src/lib/security/registry";
import { buildPassiveCapture } from "../src/lib/security/zap-passive";

const base = process.env.MAS2_BASE_URL ?? "http://localhost:3000";
const openssl =
  process.env.MAS2_OPENSSL ?? "C:\\Program Files\\Git\\usr\\bin\\openssl.exe";
const dir = mkdtempSync(join(tmpdir(), "mas2-security-"));
const key = join(dir, "key.pem");
const cert = join(dir, "cert.pem");
class Client {
  private cookies = new Map<string, string>();
  async call(path: string, method = "GET", body?: unknown) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        origin: base,
        ...(body ? { "content-type": "application/json" } : {}),
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const value of response.headers.getSetCookie()) {
      const [pair] = value.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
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
  let result = await client.call(path, method, body);
  if (path === "/api/auth/sign-up/email" && result.status === 429) {
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        (Math.min(60, Math.max(1, result.retryAfter)) + 1) * 1000,
      ),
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
async function main() {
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
    (req, res) => {
      requests++;
      if (req.url === "/redirect") {
        res.writeHead(302, {
          location: "https://example.test/out?token=synthetic-secret",
        });
        res.end();
        return;
      }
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
      throw new Error("Fixture port unavailable");
    const scope = `https://localhost:${address.port}/`;
    process.env.SECURITY_LAB_ORIGIN = new URL(scope).origin;
    process.env.SECURITY_LAB_CA_FILE = cert;
    assert.equal((await resolveDestination(scope, scope)).address, "127.0.0.1");
    await assert.rejects(resolveDestination(`${scope}outside`, scope), /scope/);
    await assert.rejects(
      resolveDestination("http://169.254.169.254/", "http://169.254.169.254/"),
      /Metadata/,
    );
    const observed = analyzeHeaders(
      { status: 200, headers: {}, durationMs: 1, redirect: null },
      true,
    );
    assert.equal(
      observed.find((x) => x.name === "strict-transport-security")?.state,
      "absent",
    );
    const zapAvailable = registry["web.passive_analysis"].available;
    const sanitized = buildPassiveCapture(
      {
        status: 200,
        headers: {
          "content-type": "text/plain",
          "set-cookie": "session=secret",
          authorization: "secret",
        },
        durationMs: 1,
        redirect: null,
      },
      `${scope}?token=secret`,
    );
    assert.equal(sanitized.request.method, "HEAD");
    assert.equal(sanitized.request.url, scope);
    assert.equal(sanitized.response.headers["set-cookie"], undefined);
    assert.equal(sanitized.body, null);
    assert.equal(sanitized.replayAllowed, false);
    const labDestination = await resolveDestination(scope, scope);
    if (!zapAvailable)
      await assert.rejects(
        registry["web.passive_analysis"].execute({
          destination: labDestination,
          signal: AbortSignal.timeout(1000),
          prior: { status: 200, headers: {}, durationMs: 1, redirect: null },
        }),
        /unavailable/,
      );
    const savedCa = process.env.SECURITY_LAB_CA_FILE;
    delete process.env.SECURITY_LAB_CA_FILE;
    await assert.rejects(
      registry["web.tls_inspection"].execute({
        destination: labDestination,
        signal: AbortSignal.timeout(5000),
      }),
      /Lab CA/,
    );
    process.env.SECURITY_LAB_CA_FILE = savedCa;
    const redirected = await registry["web.http_metadata"].execute({
      destination: await resolveDestination(
        `${new URL(scope).origin}/redirect`,
        `${new URL(scope).origin}/redirect`,
      ),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(redirected.status, 302);
    assert.equal(redirected.redirect, "https://example.test/out");
    assert.equal(requests, 1);

    const suffix = randomBytes(5).toString("hex");
    const client = new Client();
    await expect(
      client,
      "/api/auth/sign-up/email",
      "POST",
      {
        name: "Security Lab",
        email: `security-${suffix}@example.test`,
        password: `Mas2-${randomBytes(16).toString("hex")}!`,
      },
      200,
    );
    await expect(
      client,
      "/api/organizations",
      "POST",
      { name: `Security Lab ${suffix}` },
      201,
    );
    const toolsView = await expect(
      client,
      "/api/security/tools",
      "GET",
      undefined,
      200,
    );
    const zapView = toolsView.find(
      (tool: { id: string }) => tool.id === "web.passive_analysis",
    );
    assert.equal(typeof zapView.available, "boolean");
    assert.equal(typeof zapView.isolationVerified, "boolean");
    if (zapView.available) assert.equal(zapView.runtimeVersion, "2.17.1");
    const asset = await expect(
      client,
      "/api/assets",
      "POST",
      {
        name: "Local HTTPS fixture",
        type: "Web Application",
        identifier: scope,
        environment: "Development",
        criticality: "Low",
      },
      201,
    );
    await expect(
      client,
      "/api/engine/runs",
      "POST",
      {
        name: "Unavailable tool",
        assetId: asset.id,
        objective: "Attempt unavailable passive analysis",
        mode: "technical",
        scopeUrl: scope,
        requestedCapabilities: ["web.http_metadata", "web.passive_analysis"],
        declaredAuthorization: true,
        evidence: [],
      },
      zapAvailable ? 201 : 400,
    );
    await expect(
      client,
      "/api/engine/runs",
      "POST",
      {
        name: "Undeclared",
        assetId: asset.id,
        objective: "Attempt undeclared assessment",
        mode: "technical",
        scopeUrl: scope,
        requestedCapabilities: ["web.http_metadata"],
        declaredAuthorization: false,
        evidence: [],
      },
      400,
    );
    const created = await expect(
      client,
      "/api/engine/runs",
      "POST",
      {
        name: "Authorized lab",
        assetId: asset.id,
        objective: "Inspect local HTTPS fixture metadata",
        mode: "technical",
        scopeUrl: scope,
        requestedCapabilities: [
          "web.http_metadata",
          "web.security_headers",
          "web.tls_inspection",
          ...(zapAvailable ? ["web.passive_analysis"] : []),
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
      { action: "approve" },
      409,
    );
    assert.equal(requests, 1);
    await expect(
      client,
      `/api/engine/runs/${id}/action`,
      "POST",
      { action: "plan" },
      200,
    );
    await runOnce();
    let detail = await expect(
      client,
      `/api/engine/runs/${id}`,
      "GET",
      undefined,
      200,
    );
    assert.equal(detail.run.status, "AWAITING_APPROVAL");
    assert.deepEqual(detail.plans[0].content.technical.capabilities, [
      "web.http_metadata",
      "web.security_headers",
      "web.tls_inspection",
      ...(zapAvailable ? ["web.passive_analysis"] : []),
    ]);
    await expect(
      client,
      `/api/engine/runs/${id}/action`,
      "POST",
      { action: "approve", validMinutes: 15 },
      200,
    );
    await runOnce();
    detail = await expect(
      client,
      `/api/engine/runs/${id}`,
      "GET",
      undefined,
      200,
    );
    assert.equal(detail.run.status, "COMPLETED", JSON.stringify(detail.events));
    assert.equal(detail.toolRuns.length, zapAvailable ? 4 : 3);
    assert.ok(
      detail.toolRuns.every(
        (t: { status: string }) => t.status === "COMPLETED",
      ),
    );
    assert.equal(detail.authorization.requestsUsed, 2);
    assert.equal(requests, 2);
    assert.equal(detail.evidence.length, zapAvailable ? 4 : 3);
    if (zapAvailable) {
      const zapRun = detail.toolRuns.find(
        (t: { toolId: string }) => t.toolId === "web.passive_analysis",
      );
      assert.equal(zapRun?.toolVersion, "2.17.1");
      assert.ok(zapRun?.output?.alerts?.length > 0);
      assert.ok(zapRun?.output?.metrics?.startupMs > 0);
      assert.ok(zapRun?.output?.metrics?.processingMs >= 0);
    }
    assert.ok(detail.report?.content);
    const stored = await db()
      .select()
      .from(evidenceRecords)
      .where(
        and(
          eq(evidenceRecords.organizationId, detail.run.organizationId),
          eq(evidenceRecords.runId, id),
        ),
      );
    assert.ok(
      stored.every(
        (e) =>
          e.source === "technical" &&
          e.provenance === "authorized_tool" &&
          e.contentHash,
      ),
    );
    if (zapAvailable) {
      const zapEvidence = stored.find(
        (row) => row.toolId === "web.passive_analysis",
      );
      assert.equal(zapEvidence?.toolVersion, "2.17.1");
      const observations = await db()
        .select()
        .from(findings)
        .where(
          and(
            eq(findings.organizationId, detail.run.organizationId),
            eq(findings.runId, id),
          ),
        );
      assert.ok(
        observations.some(
          (row) => zapEvidence && row.evidenceIds.includes(zapEvidence.id),
        ),
      );
    }
    await expect(
      client,
      `/api/engine/runs/${id}/action`,
      "POST",
      { action: "revoke" },
      200,
    );
    const [auth] = await db()
      .select()
      .from(executionAuthorizations)
      .where(eq(executionAuthorizations.runId, id));
    assert.ok(auth.revokedAt);
    const rows = await db()
      .select()
      .from(toolRuns)
      .where(eq(toolRuns.runId, id));
    assert.equal(rows.length, zapAvailable ? 4 : 3);
    const expired = await expect(
      client,
      "/api/engine/runs",
      "POST",
      {
        name: "Expired lab",
        assetId: asset.id,
        objective: "Check expired authorization in lab",
        mode: "technical",
        scopeUrl: scope,
        requestedCapabilities: ["web.http_metadata"],
        declaredAuthorization: true,
        evidence: [],
      },
      201,
    );
    await expect(
      client,
      `/api/engine/runs/${expired.run.id}/action`,
      "POST",
      { action: "plan" },
      200,
    );
    await runOnce();
    await expect(
      client,
      `/api/engine/runs/${expired.run.id}/action`,
      "POST",
      { action: "approve" },
      200,
    );
    await db()
      .update(executionAuthorizations)
      .set({ validUntil: new Date(Date.now() - 1000) })
      .where(eq(executionAuthorizations.runId, expired.run.id));
    await runOnce();
    const expiredDetail = await expect(
      client,
      `/api/engine/runs/${expired.run.id}`,
      "GET",
      undefined,
      200,
    );
    assert.equal(expiredDetail.run.status, "FAILED");
    assert.equal(requests, 2);
    const cancelled = await expect(
      client,
      "/api/engine/runs",
      "POST",
      {
        name: "Cancelled lab",
        assetId: asset.id,
        objective: "Check cancellation before tools",
        mode: "technical",
        scopeUrl: scope,
        requestedCapabilities: ["web.http_metadata"],
        declaredAuthorization: true,
        evidence: [],
      },
      201,
    );
    await expect(
      client,
      `/api/engine/runs/${cancelled.run.id}/action`,
      "POST",
      { action: "plan" },
      200,
    );
    await runOnce();
    await expect(
      client,
      `/api/engine/runs/${cancelled.run.id}/action`,
      "POST",
      { action: "approve" },
      200,
    );
    await expect(
      client,
      `/api/engine/runs/${cancelled.run.id}/action`,
      "POST",
      { action: "cancel" },
      200,
    );
    await runOnce();
    assert.equal(requests, 2);
    console.log(
      JSON.stringify({
        status: detail.run.status,
        tools: rows.map((r) => r.toolId),
        evidence: stored.length,
        requests,
        report: Boolean(detail.report),
        revoked: Boolean(auth.revokedAt),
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
