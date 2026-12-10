import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const base = process.env.MAS2_BASE_URL ?? "http://localhost:3000";
const run = randomBytes(6).toString("hex");
const password = `Mas2-${randomBytes(16).toString("hex")}!`;

class Client {
  private cookies = new Map<string, string>();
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
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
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

async function signup(name: string, email: string) {
  const client = new Client();
  await expect(
    client,
    "/api/auth/sign-up/email",
    "POST",
    { name, email, password },
    200,
  );
  return client;
}

async function main() {
  const alice = await signup("Smoke Alice", `alice-${run}@example.test`);
  const bob = await signup("Smoke Bob", `bob-${run}@example.test`);
  const viewer = await signup("Smoke Viewer", `viewer-${run}@example.test`);
  const orgA = await expect(
    alice,
    "/api/organizations",
    "POST",
    { name: `Alpha ${run}` },
    201,
  );
  const orgB = await expect(
    bob,
    "/api/organizations",
    "POST",
    { name: `Beta ${run}` },
    201,
  );
  assert.notEqual(orgA.id, orgB.id);
  assert.equal((await alice.call("/api/engine/policy")).data.enabled, false);
  assert.equal((await bob.call("/api/engine/policy")).data.enabled, false);
  await expect(
    alice,
    "/api/engine/policy",
    "PUT",
    {
      enabled: true,
      allowedProviders: [],
      dataCategories: ["objective", "asset_name"],
      maxCallsPerRun: 4,
      confirmTransmissionAndCharges: true,
    },
    400,
  );
  await expect(
    alice,
    "/api/engine/providers",
    "PUT",
    {
      provider: "openai",
      model: "synthetic-model-008",
      apiKey: "synthetic-smoke-key-008-only",
      enabled: true,
      isDefault: false,
      limits: { maxOutputTokens: 1000, timeoutMs: 20000 },
    },
    200,
  );
  await expect(
    alice,
    "/api/engine/policy",
    "PUT",
    {
      enabled: true,
      allowedProviders: ["openai"],
      dataCategories: ["objective", "asset_name"],
      maxCallsPerRun: 4,
      confirmTransmissionAndCharges: true,
    },
    200,
  );
  assert.equal((await alice.call("/api/engine/policy")).data.enabled, true);
  assert.equal((await bob.call("/api/engine/policy")).data.enabled, false);
  await expect(
    alice,
    "/api/engine/policy",
    "PUT",
    {
      enabled: false,
      allowedProviders: ["openai"],
      dataCategories: ["objective", "asset_name"],
      maxCallsPerRun: 4,
    },
    200,
  );
  assert.equal((await alice.call("/api/engine/policy")).data.enabled, false);
  await expect(
    alice,
    "/api/engine/providers?provider=openai",
    "DELETE",
    undefined,
    200,
  );
  const assetA = await expect(
    alice,
    "/api/assets",
    "POST",
    {
      name: "Alpha API",
      type: "API",
      identifier: `https://alpha-${run}.example.test`,
      environment: "Production",
      criticality: "High",
      tags: ["synthetic"],
    },
    201,
  );
  const assetB = await expect(
    bob,
    "/api/assets",
    "POST",
    {
      name: "Beta domain",
      type: "Domain",
      identifier: `beta-${run}.example.test`,
      environment: "Staging",
      criticality: "Medium",
    },
    201,
  );
  assert.equal((await alice.call("/api/assets")).data.total, 1);
  assert.equal((await bob.call("/api/assets")).data.total, 1);
  await expect(alice, `/api/assets/${assetB.id}`, "GET", undefined, 404);
  await expect(
    alice,
    "/api/resources/assessments",
    "POST",
    { name: "Cross org", assetId: assetB.id },
    400,
  );
  const reportB = await expect(
    bob,
    "/api/resources/reports",
    "POST",
    { name: "Beta report", type: "Executive" },
    201,
  );
  await expect(
    alice,
    "/api/jobs",
    "POST",
    { kind: "report", reportId: reportB.id },
    400,
  );
  const invite = await expect(
    alice,
    "/api/organization/invitations",
    "POST",
    { email: `viewer-${run}@example.test`, role: "VIEWER" },
    201,
  );
  const token = new URL(invite.inviteUrl).searchParams.get("token");
  assert.ok(token);
  await expect(viewer, "/api/invitations/accept", "POST", { token }, 200);
  await expect(viewer, "/api/invitations/accept", "POST", { token }, 400);
  await expect(
    viewer,
    "/api/engine/policy",
    "PUT",
    {
      enabled: false,
      allowedProviders: [],
      dataCategories: [],
      maxCallsPerRun: 4,
    },
    403,
  );
  assert.equal((await viewer.call("/api/assets")).data.total, 1);
  await expect(
    viewer,
    "/api/assets",
    "POST",
    {
      name: "Denied",
      type: "Domain",
      identifier: "denied.example.test",
      environment: "Staging",
      criticality: "Low",
    },
    403,
  );
  await expect(
    viewer,
    `/api/assets/${assetA.id}`,
    "PATCH",
    { name: "Denied edit" },
    403,
  );
  await expect(
    viewer,
    "/api/organizations/active",
    "POST",
    { organizationId: orgB.id },
    403,
  );
  const members = await expect(
    alice,
    "/api/organization/members",
    "GET",
    undefined,
    200,
  );
  const ownerMember = members.find(
    (member: { role: string }) => member.role === "OWNER",
  );
  const viewerMember = members.find(
    (member: { role: string }) => member.role === "VIEWER",
  );
  assert.ok(ownerMember && viewerMember);
  await expect(
    alice,
    "/api/organization/members",
    "PATCH",
    { memberId: ownerMember.id, role: "ADMIN" },
    409,
  );
  await expect(
    alice,
    "/api/organization/members",
    "DELETE",
    { memberId: ownerMember.id },
    409,
  );
  await expect(
    viewer,
    "/api/organization/members",
    "PATCH",
    { memberId: viewerMember.id, role: "OWNER" },
    403,
  );
  const dashboard = await expect(
    alice,
    "/api/dashboard",
    "GET",
    undefined,
    200,
  );
  assert.equal(dashboard.assets, 1);
  assert.equal(dashboard.assessments, 0);
  assert.equal(dashboard.findings, 0);
  await expect(
    alice,
    `/api/assets/${assetA.id}`,
    "PATCH",
    { name: "Alpha API updated" },
    200,
  );
  await expect(
    alice,
    `/api/assets/${assetA.id}`,
    "PATCH",
    { archived: true },
    200,
  );
  assert.equal((await alice.call("/api/assets")).data.total, 0);
  assert.equal((await alice.call("/api/assets?status=Archived")).data.total, 1);
  const audit = await expect(alice, "/api/audit", "GET", undefined, 200);
  assert.ok(
    audit.some(
      (event: { action: string; resourceId: string }) =>
        event.action === "asset.create" && event.resourceId === assetA.id,
    ),
  );
  assert.ok(
    audit.some(
      (event: { action: string; resourceId: string }) =>
        event.action === "asset.update" && event.resourceId === assetA.id,
    ),
  );
  assert.ok(
    audit.some(
      (event: { action: string; resourceId: string }) =>
        event.action === "asset.archive" && event.resourceId === assetA.id,
    ),
  );
  console.log(
    `MAS2-002 smoke passed. Synthetic run ${run}; archived asset ${assetA.id}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
