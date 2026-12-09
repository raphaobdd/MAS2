import { and, asc, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  assessments,
  assets,
  auditEvents,
  findingHistory,
  findings,
} from "@/db/schema";
import { activeContext, authorize, badRequest, parseJsonBody } from "@/lib/api";
import { severities } from "@/lib/finding-policy";
import { findingWhere } from "@/lib/finding-query";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const url = new URL(request.url);
  const page = Math.max(
    1,
    Math.min(10000, Number(url.searchParams.get("page")) || 1),
  );
  const pageSize = Math.max(
    1,
    Math.min(100, Number(url.searchParams.get("pageSize")) || 20),
  );
  const order =
    url.searchParams.get("order") === "oldest"
      ? asc(findings.lastObservedAt)
      : desc(findings.lastObservedAt);
  const where = findingWhere(url, context.organizationId);
  const database = db();
  const [rows, totals, severity, status, review] = await Promise.all([
    database
      .select({
        finding: findings,
        assetName: assets.name,
        criticality: assets.criticality,
      })
      .from(findings)
      .innerJoin(
        assets,
        and(
          eq(assets.organizationId, findings.organizationId),
          eq(assets.id, findings.assetId),
        ),
      )
      .where(where)
      .orderBy(order, desc(findings.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    database.select({ total: count() }).from(findings).where(where),
    database
      .select({ key: findings.severity, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, context.organizationId))
      .groupBy(findings.severity),
    database
      .select({ key: findings.status, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, context.organizationId))
      .groupBy(findings.status),
    database
      .select({ key: findings.reviewState, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, context.organizationId))
      .groupBy(findings.reviewState),
  ]);
  return Response.json({
    items: rows.map(({ finding, assetName, criticality }) => ({
      ...finding,
      assetName,
      assetCriticality: criticality,
    })),
    total: totals[0]?.total ?? 0,
    page,
    pageSize,
    indicators: { severity, status, review },
  });
}
const creation = z.object({
  assetId: z.uuid(),
  assessmentId: z.uuid().optional(),
  title: z.string().trim().min(3).max(300),
  description: z.string().trim().min(5).max(5000),
  severity: z.enum(severities),
  severityRationale: z.string().trim().min(5).max(1000),
  category: z.string().trim().min(2).max(120),
  location: z.string().trim().max(1000).default(""),
  impact: z.string().trim().max(2000).default(""),
  recommendation: z.string().trim().max(2000).default(""),
});
export async function POST(request: Request) {
  const context = await authorize(request, "findings.write");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = creation.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const [asset] = await db()
    .select({ id: assets.id })
    .from(assets)
    .where(
      and(
        eq(assets.id, parsed.data.assetId),
        eq(assets.organizationId, context.organizationId),
      ),
    );
  if (!asset) return badRequest("Asset not found in organization");
  if (parsed.data.assessmentId) {
    const [assessment] = await db()
      .select({ id: assessments.id })
      .from(assessments)
      .where(
        and(
          eq(assessments.id, parsed.data.assessmentId),
          eq(assessments.assetId, asset.id),
          eq(assessments.organizationId, context.organizationId),
        ),
      );
    if (!assessment) return badRequest("Assessment not found for asset");
  }
  const row = await db().transaction(async (tx) => {
    const [created] = await tx
      .insert(findings)
      .values({
        ...parsed.data,
        organizationId: context.organizationId,
        ownerId: context.userId,
        origin: "manual",
        classification: "Observation",
        reviewState: "Pending Review",
        status: "Open",
        confidence: "Low",
      })
      .returning();
    await tx.insert(findingHistory).values({
      organizationId: context.organizationId,
      findingId: created.id,
      actorId: context.userId,
      event: "created",
      toValue: "Open",
      reason: "Manual observation",
    });
    await tx.insert(auditEvents).values({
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
