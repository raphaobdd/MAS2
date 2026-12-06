import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { evidenceRecords } from "@/db/schema";
import { activeContext } from "@/lib/api";
import { evidenceIntegrity } from "@/lib/finding-policy";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const url = new URL(request.url);
  const page = Math.max(
    1,
    Math.min(1000, Number(url.searchParams.get("page")) || 1),
  );
  const rows = await db()
    .select()
    .from(evidenceRecords)
    .where(
      and(
        eq(evidenceRecords.organizationId, context.organizationId),
        eq(evidenceRecords.provenance, "authorized_tool"),
      ),
    )
    .orderBy(desc(evidenceRecords.createdAt))
    .limit(50)
    .offset((page - 1) * 50);
  return Response.json(
    rows.map((item) => ({
      ...item,
      integrity: evidenceIntegrity(item.content, item.contentHash),
    })),
  );
}
