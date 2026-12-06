import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  assessments,
  assets,
  auditEvents,
  findingHistory,
  findings,
  organizations,
  reports,
} from "@/db/schema";
import { activeContext } from "@/lib/api";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const database = db();
  const org = context.organizationId;
  const [
    assetTotal,
    byType,
    byCriticality,
    assessmentTotal,
    findingTotal,
    bySeverity,
    reportTotal,
    activity,
    organization,
  ] = await Promise.all([
    database
      .select({ total: count() })
      .from(assets)
      .where(and(eq(assets.organizationId, org), isNull(assets.archivedAt))),
    database
      .select({ key: assets.type, value: count() })
      .from(assets)
      .where(and(eq(assets.organizationId, org), isNull(assets.archivedAt)))
      .groupBy(assets.type),
    database
      .select({ key: assets.criticality, value: count() })
      .from(assets)
      .where(and(eq(assets.organizationId, org), isNull(assets.archivedAt)))
      .groupBy(assets.criticality),
    database
      .select({ total: count() })
      .from(assessments)
      .where(eq(assessments.organizationId, org)),
    database
      .select({ total: count() })
      .from(findings)
      .where(eq(findings.organizationId, org)),
    database
      .select({ key: findings.severity, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, org))
      .groupBy(findings.severity),
    database
      .select({ total: count() })
      .from(reports)
      .where(and(eq(reports.organizationId, org), eq(reports.status, "Ready"))),
    database
      .select({
        id: auditEvents.id,
        action: auditEvents.action,
        resource: auditEvents.resource,
        createdAt: auditEvents.createdAt,
      })
      .from(auditEvents)
      .where(eq(auditEvents.organizationId, org))
      .orderBy(desc(auditEvents.createdAt))
      .limit(8),
    database
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, org)),
  ]);
  const [
    openBySeverity,
    byCategory,
    byReview,
    byResolution,
    byOrigin,
    byClassification,
    affectedCriticality,
    topAssets,
    history,
    resolutionTime,
  ] = await Promise.all([
    database
      .select({ key: findings.severity, value: count() })
      .from(findings)
      .where(and(eq(findings.organizationId, org), eq(findings.status, "Open")))
      .groupBy(findings.severity),
    database
      .select({ key: findings.category, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, org))
      .groupBy(findings.category),
    database
      .select({ key: findings.reviewState, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, org))
      .groupBy(findings.reviewState),
    database
      .select({ key: findings.status, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, org))
      .groupBy(findings.status),
    database
      .select({ key: findings.origin, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, org))
      .groupBy(findings.origin),
    database
      .select({ key: findings.classification, value: count() })
      .from(findings)
      .where(eq(findings.organizationId, org))
      .groupBy(findings.classification),
    database
      .select({ key: assets.criticality, value: count() })
      .from(findings)
      .innerJoin(
        assets,
        and(
          eq(assets.id, findings.assetId),
          eq(assets.organizationId, findings.organizationId),
        ),
      )
      .where(and(eq(findings.organizationId, org), eq(findings.status, "Open")))
      .groupBy(assets.criticality),
    database
      .select({
        id: assets.id,
        name: assets.name,
        criticality: assets.criticality,
        value: count(),
      })
      .from(findings)
      .innerJoin(
        assets,
        and(
          eq(assets.id, findings.assetId),
          eq(assets.organizationId, findings.organizationId),
        ),
      )
      .where(and(eq(findings.organizationId, org), eq(findings.status, "Open")))
      .groupBy(assets.id, assets.name, assets.criticality)
      .orderBy(desc(count()))
      .limit(5),
    database
      .select({
        month: sql<string>`to_char(date_trunc('month', ${findingHistory.createdAt}), 'YYYY-MM')`,
        value: count(),
      })
      .from(findingHistory)
      .where(eq(findingHistory.organizationId, org))
      .groupBy(sql`date_trunc('month', ${findingHistory.createdAt})`)
      .orderBy(sql`date_trunc('month', ${findingHistory.createdAt})`)
      .limit(24),
    database
      .select({
        days: sql<
          number | null
        >`round(avg(extract(epoch from (${findings.resolvedAt} - ${findings.firstObservedAt}))/86400)::numeric, 1)`,
      })
      .from(findings)
      .where(
        and(eq(findings.organizationId, org), eq(findings.status, "Resolved")),
      ),
  ]);
  return Response.json({
    organization: organization[0]?.name ?? "",
    assets: assetTotal[0].total,
    assetsByType: byType,
    assetsByCriticality: byCriticality,
    assessments: assessmentTotal[0].total,
    findings: findingTotal[0].total,
    findingsBySeverity: bySeverity,
    risk: {
      openBySeverity,
      byCategory,
      byReview,
      byResolution,
      byOrigin,
      byClassification,
      affectedCriticality,
      topAssets,
      history,
      averageResolutionDays: resolutionTime[0]?.days ?? null,
    },
    reports: reportTotal[0].total,
    activity,
  });
}
