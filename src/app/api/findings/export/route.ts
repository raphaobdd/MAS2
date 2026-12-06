import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets, findings } from "@/db/schema";
import { activeContext } from "@/lib/api";
import { csvCell } from "@/lib/finding-policy";
import { findingWhere } from "@/lib/finding-query";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select({ finding: findings, assetName: assets.name })
    .from(findings)
    .innerJoin(
      assets,
      and(
        eq(assets.organizationId, findings.organizationId),
        eq(assets.id, findings.assetId),
      ),
    )
    .where(findingWhere(new URL(request.url), context.organizationId))
    .orderBy(findings.createdAt)
    .limit(10000);
  const header = [
    "ID",
    "Asset",
    "Title",
    "Category",
    "Severity",
    "Confidence",
    "Classification",
    "Review",
    "Resolution",
    "First observed",
    "Last observed",
    "Evidence IDs",
  ];
  const lines = [
    header.map(csvCell).join(","),
    ...rows.map(({ finding: f, assetName }) =>
      [
        f.id,
        assetName,
        f.title,
        f.category,
        f.severity,
        f.confidence,
        f.classification,
        f.reviewState,
        f.status,
        f.firstObservedAt.toISOString(),
        f.lastObservedAt.toISOString(),
        f.evidenceIds.join(" "),
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return new Response(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="mas2-findings.csv"',
      "cache-control": "private, no-store",
    },
  });
}
