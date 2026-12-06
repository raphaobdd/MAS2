import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as tables from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";
import type { Permission } from "@/lib/permissions";

const schemas = {
  assessments: z.object({
    name: z.string().trim().min(1).max(200),
    assetId: z.uuid(),
  }),
  findings: z.object({
    title: z.string().trim().min(1).max(300),
    assetId: z.uuid(),
    assessmentId: z.uuid().optional(),
    severity: z.enum(["Critical", "High", "Medium", "Low", "Informational"]),
    evidence: z.string().max(10000).optional(),
  }),
  reports: z.object({
    name: z.string().trim().min(1).max(200),
    type: z.enum(["Executive", "Technical"]).default("Executive"),
  }),
  connectors: z.object({
    name: z.string().trim().min(1).max(100),
    baseUrl: z.url().max(2048),
  }),
};
type Params = { params: Promise<{ kind: string }> };

export async function GET(request: Request, { params }: Params) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const { kind } = await params;
  const database = db();
  switch (kind) {
    case "assets":
      return Response.json(
        await database
          .select()
          .from(tables.assets)
          .where(
            and(
              eq(tables.assets.organizationId, context.organizationId),
              isNull(tables.assets.archivedAt),
            ),
          )
          .orderBy(desc(tables.assets.createdAt))
          .limit(500),
      );
    case "assessments":
      return Response.json(
        await database
          .select()
          .from(tables.assessments)
          .where(eq(tables.assessments.organizationId, context.organizationId))
          .orderBy(desc(tables.assessments.createdAt))
          .limit(500),
      );
    case "findings":
      return Response.json(
        await database
          .select()
          .from(tables.findings)
          .where(eq(tables.findings.organizationId, context.organizationId))
          .orderBy(desc(tables.findings.createdAt))
          .limit(500),
      );
    case "reports":
      return Response.json(
        await database
          .select()
          .from(tables.reports)
          .where(eq(tables.reports.organizationId, context.organizationId))
          .orderBy(desc(tables.reports.createdAt))
          .limit(500),
      );
    case "connectors":
      return Response.json(
        await database
          .select()
          .from(tables.connectors)
          .where(eq(tables.connectors.organizationId, context.organizationId))
          .orderBy(desc(tables.connectors.createdAt))
          .limit(500),
      );
    case "jobs":
      return Response.json(
        await database
          .select()
          .from(tables.jobs)
          .where(eq(tables.jobs.organizationId, context.organizationId))
          .orderBy(desc(tables.jobs.createdAt))
          .limit(500),
      );
    default:
      return badRequest("Unknown resource");
  }
}

export async function POST(request: Request, { params }: Params) {
  const { kind } = await params;
  if (kind === "assets")
    return Response.json({ error: "Use /api/assets" }, { status: 410 });
  const permission: Record<string, Permission> = {
    assessments: "assessments.create",
    findings: "findings.write",
    reports: "reports.write",
    connectors: "connectors.write",
  };
  if (!permission[kind]) return badRequest("Unknown resource");
  const context = await authorize(request, permission[kind]);
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const database = db();
  if (kind === "assessments") {
    const parsed = schemas.assessments.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [target] = await database
      .select({ id: tables.assets.id })
      .from(tables.assets)
      .where(
        and(
          eq(tables.assets.id, parsed.data.assetId),
          eq(tables.assets.organizationId, context.organizationId),
          isNull(tables.assets.archivedAt),
        ),
      );
    if (!target) return badRequest("Asset not found in organization");
    const row = await database.transaction(async (tx) => {
      const [created] = await tx
        .insert(tables.assessments)
        .values({
          ...parsed.data,
          organizationId: context.organizationId,
          ownerId: context.userId,
        })
        .returning();
      await tx.insert(tables.auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "assessment.create",
        resource: "assessment",
        resourceId: created.id,
      });
      return created;
    });
    return Response.json(row, { status: 201 });
  }
  if (kind === "findings") {
    const parsed = schemas.findings.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [target] = await database
      .select({ id: tables.assets.id })
      .from(tables.assets)
      .where(
        and(
          eq(tables.assets.id, parsed.data.assetId),
          eq(tables.assets.organizationId, context.organizationId),
        ),
      );
    if (!target) return badRequest("Asset not found in organization");
    if (parsed.data.assessmentId) {
      const [assessment] = await database
        .select({ id: tables.assessments.id })
        .from(tables.assessments)
        .where(
          and(
            eq(tables.assessments.id, parsed.data.assessmentId),
            eq(tables.assessments.assetId, parsed.data.assetId),
            eq(tables.assessments.organizationId, context.organizationId),
          ),
        );
      if (!assessment)
        return badRequest("Assessment not found for asset in organization");
    }
    const row = await database.transaction(async (tx) => {
      const [created] = await tx
        .insert(tables.findings)
        .values({
          ...parsed.data,
          description: parsed.data.evidence ?? "Manual observation",
          severityRationale:
            "Severity selected by the author; technical verification pending.",
          classification: "Observation",
          reviewState: "Pending Review",
          confidence: "Low",
          organizationId: context.organizationId,
          ownerId: context.userId,
        })
        .returning();
      await tx.insert(tables.findingHistory).values({
        organizationId: context.organizationId,
        findingId: created.id,
        actorId: context.userId,
        event: "created",
        toValue: "Open",
        reason: "Manual observation",
      });
      await tx.insert(tables.auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "finding.create",
        resource: "finding",
        resourceId: created.id,
      });
      return created;
    });
    return Response.json(row, { status: 201 });
  }
  if (kind === "reports") {
    const parsed = schemas.reports.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const row = await database.transaction(async (tx) => {
      const [created] = await tx
        .insert(tables.reports)
        .values({
          ...parsed.data,
          organizationId: context.organizationId,
          ownerId: context.userId,
        })
        .returning();
      await tx.insert(tables.auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "report.create",
        resource: "report",
        resourceId: created.id,
      });
      return created;
    });
    return Response.json(row, { status: 201 });
  }
  const parsed = schemas.connectors.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const url = new URL(parsed.data.baseUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.hash)
    return badRequest("HTTPS URL without credentials required");
  const row = await database.transaction(async (tx) => {
    const [created] = await tx
      .insert(tables.connectors)
      .values({
        ...parsed.data,
        organizationId: context.organizationId,
        ownerId: context.userId,
      })
      .returning();
    await tx.insert(tables.auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "connector.create",
      resource: "connector",
      resourceId: created.id,
    });
    return created;
  });
  return Response.json(row, { status: 201 });
}
