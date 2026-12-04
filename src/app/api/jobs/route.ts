import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { connectors, jobs, reports } from "@/db/schema";
import { badRequest, owner, unauthorized, unavailable } from "@/lib/api";

const input = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("report"), reportId: z.uuid() }),
  z.object({ kind: z.literal("connector"), connectorId: z.uuid() }),
]);

export async function POST(request: Request) {
  if (!process.env.DATABASE_URL) return unavailable();
  const userId = await owner(request);
  if (!userId) return unauthorized();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = input.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const database = db();
  let jobInput: Record<string, string>;
  if (parsed.data.kind === "report") {
    const [report] = await database
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(eq(reports.id, parsed.data.reportId), eq(reports.ownerId, userId)),
      );
    if (!report) return badRequest("Report not found");
    jobInput = { reportId: report.id };
  } else {
    const [connector] = await database
      .select({ id: connectors.id })
      .from(connectors)
      .where(
        and(
          eq(connectors.id, parsed.data.connectorId),
          eq(connectors.ownerId, userId),
          eq(connectors.status, "enabled"),
        ),
      );
    if (!connector) return badRequest("Enabled connector not found");
    jobInput = { connectorId: connector.id };
  }
  const [job] = await database
    .insert(jobs)
    .values({ ownerId: userId, kind: parsed.data.kind, input: jobInput })
    .returning();
  return Response.json(job, { status: 201 });
}
