import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as tables from "@/db/schema";
import { badRequest, owner, unauthorized, unavailable } from "@/lib/api";

const asset = z.object({
  name: z.string().trim().min(1).max(200),
  type: z.enum(["API", "Web", "Network", "Code"]),
  environment: z.enum(["Production", "Staging", "Development", "Internal"]),
  criticality: z.enum(["Critical", "High", "Medium", "Low"]),
});
const assessment = z.object({
  name: z.string().trim().min(1).max(200),
  assetId: z.uuid(),
});
const finding = z.object({
  title: z.string().trim().min(1).max(300),
  assetId: z.uuid(),
  assessmentId: z.uuid().optional(),
  severity: z.enum(["Critical", "High", "Medium", "Low"]),
  evidence: z.string().max(10000).optional(),
});
const report = z.object({
  name: z.string().trim().min(1).max(200),
  type: z.enum(["Executive", "Technical"]).default("Executive"),
});
const connector = z.object({
  name: z.string().trim().min(1).max(100),
  baseUrl: z.url().max(2048),
});
type Params = { params: Promise<{ kind: string }> };

export async function GET(request: Request, { params }: Params) {
  if (!process.env.DATABASE_URL) return unavailable();
  const userId = await owner(request);
  if (!userId) return unauthorized();
  const { kind } = await params;
  const database = db();
  switch (kind) {
    case "assets":
      return Response.json(
        await database
          .select()
          .from(tables.assets)
          .where(eq(tables.assets.ownerId, userId))
          .orderBy(desc(tables.assets.createdAt)),
      );
    case "assessments":
      return Response.json(
        await database
          .select()
          .from(tables.assessments)
          .where(eq(tables.assessments.ownerId, userId))
          .orderBy(desc(tables.assessments.createdAt)),
      );
    case "findings":
      return Response.json(
        await database
          .select()
          .from(tables.findings)
          .where(eq(tables.findings.ownerId, userId))
          .orderBy(desc(tables.findings.createdAt)),
      );
    case "reports":
      return Response.json(
        await database
          .select()
          .from(tables.reports)
          .where(eq(tables.reports.ownerId, userId))
          .orderBy(desc(tables.reports.createdAt)),
      );
    case "connectors":
      return Response.json(
        await database
          .select()
          .from(tables.connectors)
          .where(eq(tables.connectors.ownerId, userId))
          .orderBy(desc(tables.connectors.createdAt)),
      );
    case "jobs":
      return Response.json(
        await database
          .select()
          .from(tables.jobs)
          .where(eq(tables.jobs.ownerId, userId))
          .orderBy(desc(tables.jobs.createdAt)),
      );
    default:
      return badRequest("Unknown resource");
  }
}

export async function POST(request: Request, { params }: Params) {
  if (!process.env.DATABASE_URL) return unavailable();
  const userId = await owner(request);
  if (!userId) return unauthorized();
  const { kind } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const database = db();
  if (kind === "assets") {
    const parsed = asset.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [row] = await database
      .insert(tables.assets)
      .values({ ...parsed.data, ownerId: userId })
      .returning();
    return Response.json(row, { status: 201 });
  }
  if (kind === "assessments") {
    const parsed = assessment.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [target] = await database
      .select({ id: tables.assets.id })
      .from(tables.assets)
      .where(
        and(
          eq(tables.assets.id, parsed.data.assetId),
          eq(tables.assets.ownerId, userId),
        ),
      );
    if (!target) return badRequest("Asset not found");
    const [row] = await database
      .insert(tables.assessments)
      .values({ ...parsed.data, ownerId: userId })
      .returning();
    return Response.json(row, { status: 201 });
  }
  if (kind === "findings") {
    const parsed = finding.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [target] = await database
      .select({ id: tables.assets.id })
      .from(tables.assets)
      .where(
        and(
          eq(tables.assets.id, parsed.data.assetId),
          eq(tables.assets.ownerId, userId),
        ),
      );
    if (!target) return badRequest("Asset not found");
    if (parsed.data.assessmentId) {
      const [assessmentRow] = await database
        .select({ id: tables.assessments.id })
        .from(tables.assessments)
        .where(
          and(
            eq(tables.assessments.id, parsed.data.assessmentId),
            eq(tables.assessments.assetId, parsed.data.assetId),
            eq(tables.assessments.ownerId, userId),
          ),
        );
      if (!assessmentRow) return badRequest("Assessment not found for asset");
    }
    const [row] = await database
      .insert(tables.findings)
      .values({ ...parsed.data, ownerId: userId })
      .returning();
    return Response.json(row, { status: 201 });
  }
  if (kind === "reports") {
    const parsed = report.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const [row] = await database
      .insert(tables.reports)
      .values({ ...parsed.data, ownerId: userId })
      .returning();
    return Response.json(row, { status: 201 });
  }
  if (kind === "connectors") {
    const parsed = connector.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const url = new URL(parsed.data.baseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.hash)
      return badRequest("HTTPS URL without credentials required");
    const [row] = await database
      .insert(tables.connectors)
      .values({ ...parsed.data, ownerId: userId })
      .returning();
    return Response.json(row, { status: 201 });
  }
  return badRequest("Unknown resource");
}
