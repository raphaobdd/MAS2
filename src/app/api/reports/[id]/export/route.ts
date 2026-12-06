import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reports, reportVersions } from "@/db/schema";
import { activeContext, badRequest } from "@/lib/api";
import { hashPlan } from "@/lib/engine/store";
import { renderReportPdf } from "@/lib/report-pdf";
import type { ReportSnapshot } from "@/lib/reporting";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const { id } = await params;
  const url = new URL(request.url);
  const versionId = url.searchParams.get("versionId");
  const format = url.searchParams.get("format");
  if (
    !z.uuid().safeParse(id).success ||
    !z.uuid().safeParse(versionId).success ||
    !["pdf", "json"].includes(format ?? "")
  )
    return badRequest("Invalid export request");
  const [[report], [version]] = await Promise.all([
    db()
      .select()
      .from(reports)
      .where(
        and(
          eq(reports.id, id),
          eq(reports.organizationId, context.organizationId),
        ),
      ),
    db()
      .select()
      .from(reportVersions)
      .where(
        and(
          eq(reportVersions.id, versionId ?? ""),
          eq(reportVersions.reportId, id),
          eq(reportVersions.organizationId, context.organizationId),
        ),
      ),
  ]);
  if (!report || !version)
    return Response.json({ error: "Not found" }, { status: 404 });
  if (hashPlan(version.snapshot) !== version.contentHash)
    return Response.json(
      { error: "Report snapshot integrity mismatch" },
      { status: 409 },
    );
  const headers = {
    "cache-control": "private, no-store",
    "content-disposition": `attachment; filename="mas2-${report.type.toLowerCase()}-v${version.version}.${format}"`,
  };
  if (format === "json")
    return new Response(
      JSON.stringify({
        reportId: report.id,
        version: version.version,
        contentHash: version.contentHash,
        snapshot: version.snapshot,
      }),
      {
        headers: {
          ...headers,
          "content-type": "application/json; charset=utf-8",
        },
      },
    );
  const pdf = await renderReportPdf(
    version.snapshot as ReportSnapshot,
    report.id,
    version.version,
  );
  return new Response(Buffer.from(pdf), {
    headers: { ...headers, "content-type": "application/pdf" },
  });
}
