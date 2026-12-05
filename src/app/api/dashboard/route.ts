import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  assessments,
  assets,
  auditEvents,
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
  return Response.json({
    organization: organization[0]?.name ?? "",
    assets: assetTotal[0].total,
    assetsByType: byType,
    assetsByCriticality: byCriticality,
    assessments: assessmentTotal[0].total,
    findings: findingTotal[0].total,
    findingsBySeverity: bySeverity,
    reports: reportTotal[0].total,
    activity,
  });
}
