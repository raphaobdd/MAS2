import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../src/db";
import { assets, connectors, jobs } from "../src/db/schema";
import { isPublicIPv4 } from "../src/lib/connector-guard";

const inventory = z.object({
  assets: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        identifier: z.string().trim().min(1).max(255),
        type: z.enum([
          "Web Application",
          "API",
          "Domain",
          "IP Address",
          "Network",
          "Server",
          "Repository",
          "Cloud Resource",
        ]),
        environment: z.enum([
          "Production",
          "Staging",
          "Development",
          "Internal",
        ]),
        criticality: z.enum(["Critical", "High", "Medium", "Low"]),
      }),
    )
    .max(500),
});

async function fetchInventory(baseUrl: string) {
  const url = new URL(baseUrl);
  const allowed = new Set(
    (process.env.CONNECTOR_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  if (
    url.protocol !== "https:" ||
    !allowed.has(url.hostname.toLowerCase()) ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new Error("Connector host is not allowed");
  const resolved = await lookup(url.hostname, { family: 4 });
  if (!isPublicIPv4(resolved.address))
    throw new Error("Connector address is not public");
  const raw = await new Promise<string>((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: "GET",
        timeout: 10000,
        lookup: (_hostname, _options, callback) =>
          callback(null, resolved.address, 4),
        headers: { accept: "application/json" },
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error(`Connector returned ${response.statusCode}`));
          return;
        }
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          body += chunk;
          if (body.length > 1_000_000)
            req.destroy(new Error("Connector response too large"));
        });
        response.on("end", () => resolve(body));
        response.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Connector timeout")));
    req.on("error", reject);
    req.end();
  });
  return inventory.parse(JSON.parse(raw));
}

async function runOnce() {
  const database = db();
  const claimed = await database.execute<{ id: string }>(sql`
    UPDATE jobs SET status = 'running', attempts = attempts + 1, updated_at = now()
    WHERE id = (SELECT id FROM jobs WHERE status = 'queued' AND kind = 'connector' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING id
  `);
  const jobId = claimed[0]?.id;
  if (!jobId) return false;
  const [job] = await database.select().from(jobs).where(eq(jobs.id, jobId));
  try {
    const [connector] = await database
      .select()
      .from(connectors)
      .where(
        and(
          eq(connectors.id, job.input.connectorId),
          eq(connectors.organizationId, job.organizationId),
          eq(connectors.status, "enabled"),
        ),
      );
    if (!connector) throw new Error("Enabled connector no longer exists");
    const result = await fetchInventory(connector.baseUrl);
    await database.transaction(async (tx) => {
      for (const item of result.assets) {
        const [existing] = await tx
          .select({ id: assets.id })
          .from(assets)
          .where(
            and(
              eq(assets.organizationId, job.organizationId),
              eq(assets.identifier, item.identifier),
            ),
          );
        if (existing)
          await tx
            .update(assets)
            .set({ ...item, status: "Monitored" })
            .where(
              and(
                eq(assets.id, existing.id),
                eq(assets.organizationId, job.organizationId),
              ),
            );
        else
          await tx.insert(assets).values({
            ...item,
            organizationId: job.organizationId,
            ownerId: job.ownerId,
            status: "Monitored",
          });
      }
      await tx
        .update(jobs)
        .set({
          status: "completed",
          result: { imported: String(result.assets.length) },
          updatedAt: new Date(),
        })
        .where(eq(jobs.id, job.id));
    });
  } catch (error) {
    await database
      .update(jobs)
      .set({
        status: "failed",
        error:
          error instanceof Error
            ? error.message.slice(0, 500)
            : "Unknown error",
        updatedAt: new Date(),
      })
      .where(eq(jobs.id, job.id));
  }
  return true;
}

async function main() {
  if (process.env.CONNECTOR_EXECUTION_APPROVED !== "true")
    throw new Error(
      "External connector execution is disabled pending policy validation",
    );
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  while (true)
    if (!(await runOnce()))
      await new Promise((resolve) => setTimeout(resolve, 3000));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
