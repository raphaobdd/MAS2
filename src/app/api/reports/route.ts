import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { reports, reportVersions } from "@/db/schema";
import { activeContext } from "@/lib/api";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select()
    .from(reports)
    .where(eq(reports.organizationId, context.organizationId))
    .orderBy(desc(reports.createdAt))
    .limit(100);
  const versions = rows.length
    ? await db()
        .select({
          reportId: reportVersions.reportId,
          id: reportVersions.id,
          version: reportVersions.version,
          createdAt: reportVersions.createdAt,
          language: reportVersions.language,
          contentHash: reportVersions.contentHash,
        })
        .from(reportVersions)
        .where(eq(reportVersions.organizationId, context.organizationId))
        .orderBy(desc(reportVersions.version))
    : [];
  return Response.json(
    rows.map((row) => ({
      ...row,
      versions: versions.filter((item) => item.reportId === row.id),
    })),
  );
}
