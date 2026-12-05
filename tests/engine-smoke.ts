import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { runOnce } from "../scripts/engine-worker";
import { db } from "../src/db";
import { assessmentRuns, jobs } from "../src/db/schema";
import {
  planSchema,
  securitySchema,
  validatePlan,
} from "../src/lib/engine/definitions";

const base = process.env.MAS2_BASE_URL ?? "http://localhost:3000";
const run = randomBytes(5).toString("hex");
const password = `Mas2-${randomBytes(16).toString("hex")}!`;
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
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return {
      status: response.status,
      data: await response.json().catch(() => null),
      retryAfter: Number(response.headers.get("x-retry-after") ?? 0),
    };
  }
  async stream(path: string, lastEventId?: string) {
    return fetch(new URL(path, base), {
      headers: {
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(lastEventId ? { "last-event-id": lastEventId } : {}),
      },
      signal: AbortSignal.timeout(5000),
    });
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
  let result = await client.call("/api/auth/sign-up/email", "POST", {
    name,
    email,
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
      name,
      email,
      password,
    });
  }
  assert.equal(result.status, 200, `signup: ${JSON.stringify(result.data)}`);
  return client;
}
async function createRun(client: Client, assetId: string, name: string) {
  return (
    await expect(
      client,
      "/api/engine/runs",
      "POST",
      {
        name,
        assetId,
        objective: `Review synthetic evidence for ${name}`,
        evidence: [
          {
            source: "synthetic",
            content:
              "Synthetic record: a placeholder header is observed. No vulnerability is verified.",
          },
        ],
      },
      201,
    )
  ).run;
}
async function main() {
  const alice = await signup("Engine Alice", `engine-a-${run}@example.test`);
  const bob = await signup("Engine Bob", `engine-b-${run}@example.test`);
  const viewer = await signup("Engine Viewer", `engine-v-${run}@example.test`);
  await expect(
    alice,
    "/api/organizations",
    "POST",
    { name: `Engine Alpha ${run}` },
    201,
  );
  await expect(
    bob,
    "/api/organizations",
    "POST",
    { name: `Engine Beta ${run}` },
    201,
  );
  const asset = await expect(
    alice,
    "/api/assets",
    "POST",
    {
      name: "Synthetic API",
      type: "API",
      identifier: `https://synthetic-${run}.example.test`,
      environment: "Development",
      criticality: "Low",
    },
    201,
  );
  const other = await expect(
    bob,
    "/api/assets",
    "POST",
    {
      name: "Other API",
      type: "API",
      identifier: `https://other-${run}.example.test`,
      environment: "Development",
      criticality: "Low",
    },
    201,
  );
  await expect(
    alice,
    "/api/engine/runs",
    "POST",
    {
      name: "Cross org",
      assetId: other.id,
      objective: "Review synthetic evidence",
      evidence: [{ source: "synthetic", content: "test" }],
    },
    400,
  );
  const created = await createRun(alice, asset.id, "Alpha analysis");
  const id = created.id;
  await expect(bob, `/api/engine/runs/${id}`, "GET", undefined, 404);
  await expect(
    alice,
    `/api/engine/runs/${id}/action`,
    "POST",
    { action: "approve" },
    409,
  );
  await expect(
    alice,
    `/api/engine/runs/${id}/action`,
    "POST",
    { action: "plan" },
    200,
  );
  let detail = await expect(
    alice,
    `/api/engine/runs/${id}`,
    "GET",
    undefined,
    200,
  );
  assert.equal(detail.run.status, "PLANNING");
  assert.equal(detail.agentRuns.length, 0);
  for (let i = 0; i < 5; i++) {
    await runOnce();
    if (
      (await alice.call(`/api/engine/runs/${id}`)).data.run.status ===
      "AWAITING_APPROVAL"
    )
      break;
  }
  detail = await expect(alice, `/api/engine/runs/${id}`, "GET", undefined, 200);
  assert.equal(detail.run.status, "AWAITING_APPROVAL");
  assert.equal(detail.plans.length, 1);
  validatePlan(planSchema.parse(detail.plans[0].content));
  const invite = await expect(
    alice,
    "/api/organization/invitations",
    "POST",
    { email: `engine-v-${run}@example.test`, role: "VIEWER" },
    201,
  );
  const token = new URL(invite.inviteUrl).searchParams.get("token");
  await expect(viewer, "/api/invitations/accept", "POST", { token }, 200);
  await expect(
    viewer,
    `/api/engine/runs/${id}/action`,
    "POST",
    { action: "approve" },
    403,
  );
  await expect(
    alice,
    `/api/engine/runs/${id}/action`,
    "POST",
    { action: "approve" },
    200,
  );
  for (let i = 0; i < 5; i++) {
    await runOnce();
    if (
      (await alice.call(`/api/engine/runs/${id}`)).data.run.status ===
      "COMPLETED"
    )
      break;
  }
  detail = await expect(alice, `/api/engine/runs/${id}`, "GET", undefined, 200);
  assert.equal(detail.run.status, "COMPLETED");
  assert.equal(detail.agentRuns.length, 4);
  assert.ok(
    detail.agentRuns.every(
      (agent: { status: string }) => agent.status === "COMPLETED",
    ),
  );
  assert.ok(
    detail.report?.content.includes(
      "No vulnerability was technically verified",
    ),
  );
  assert.ok(
    detail.events.some(
      (event: { kind: string }) => event.kind === "run.completed",
    ),
  );
  assert.equal(detail.usage.length, 4);
  const deniedStream = await bob.stream(`/api/engine/runs/${id}/events`);
  assert.equal(deniedStream.status, 404);
  const stream = await alice.stream(
    `/api/engine/runs/${id}/events?after=${detail.events[0].id}`,
  );
  assert.equal(stream.status, 200);
  const eventReader = stream.body?.getReader();
  assert.ok(eventReader);
  const firstEvent = await eventReader.read();
  assert.ok(
    new TextDecoder().decode(firstEvent.value).includes("event: update"),
  );
  await eventReader.cancel();
  const cancelled = await createRun(alice, asset.id, "Cancel analysis");
  await expect(
    alice,
    `/api/engine/runs/${cancelled.id}/action`,
    "POST",
    { action: "plan" },
    200,
  );
  await expect(
    alice,
    `/api/engine/runs/${cancelled.id}/action`,
    "POST",
    { action: "cancel" },
    200,
  );
  assert.equal(
    (
      await expect(
        alice,
        `/api/engine/runs/${cancelled.id}`,
        "GET",
        undefined,
        200,
      )
    ).run.status,
    "CANCELLED",
  );
  const recovered = await createRun(alice, asset.id, "Recover analysis");
  await expect(
    alice,
    `/api/engine/runs/${recovered.id}/action`,
    "POST",
    { action: "plan" },
    200,
  );
  const [row] = await db()
    .select({ jobId: assessmentRuns.jobId })
    .from(assessmentRuns)
    .where(eq(assessmentRuns.id, recovered.id));
  assert.ok(row.jobId);
  await db()
    .update(jobs)
    .set({
      status: "running",
      attempts: 1,
      leaseOwner: "abandoned-worker",
      leaseUntil: sql`now() - interval '1 second'`,
    })
    .where(eq(jobs.id, row.jobId));
  assert.equal(await runOnce(), true);
  assert.equal(
    (
      await expect(
        alice,
        `/api/engine/runs/${recovered.id}`,
        "GET",
        undefined,
        200,
      )
    ).run.status,
    "AWAITING_APPROVAL",
  );
  await expect(
    alice,
    "/api/engine/runs",
    "POST",
    {
      name: "Oversized",
      assetId: asset.id,
      objective: "Review synthetic evidence",
      evidence: [{ source: "synthetic", content: "x".repeat(10001) }],
    },
    400,
  );
  const invalid = await createRun(alice, asset.id, "Invalid output analysis");
  await expect(
    alice,
    `/api/engine/runs/${invalid.id}/action`,
    "POST",
    { action: "plan" },
    200,
  );
  await runOnce();
  await expect(
    alice,
    `/api/engine/runs/${invalid.id}/action`,
    "POST",
    { action: "approve" },
    200,
  );
  process.env.MAS2_TEST_MODE = "true";
  process.env.MAS2_TEST_INVALID_AGENT = "security";
  for (let i = 0; i < 3; i++) await runOnce();
  delete process.env.MAS2_TEST_INVALID_AGENT;
  delete process.env.MAS2_TEST_MODE;
  const invalidDetail = await expect(
    alice,
    `/api/engine/runs/${invalid.id}`,
    "GET",
    undefined,
    200,
  );
  assert.equal(invalidDetail.run.status, "FAILED");
  assert.equal(invalidDetail.report, null);
  assert.equal(
    securitySchema.safeParse({
      observations: [
        {
          statement: "x",
          evidenceIds: [],
          hypothesis: "x",
          proposedVerification: "x",
          unexpected: true,
        },
      ],
    }).success,
    true,
  );
  assert.equal(
    planSchema.safeParse({ objectives: [], steps: [], limitations: [] })
      .success,
    false,
  );
  assert.throws(() =>
    validatePlan(
      planSchema.parse({
        objectives: ["x"],
        steps: ["orchestrator", "security", "validation", "report"].map(
          (agent) => ({
            agent,
            purpose: "x",
            capabilities: ["execute_scanner"],
            justification: "x",
            dependencies: [],
          }),
        ),
        limitations: ["x"],
      }),
    ),
  );
  console.log(
    `MAS2-003 smoke passed: run ${id}, four agents, approval, isolation, cancellation, recovery, limits.`,
  );
}
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
