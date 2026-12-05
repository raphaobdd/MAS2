import { and, asc, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assets, auditEvents } from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";
import {
  assetInput,
  assetTypes,
  criticalities,
  environments,
} from "@/lib/asset-validation";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  query: z.string().trim().max(200).default(""),
  type: z.enum(assetTypes).optional(),
  environment: z.enum(environments).optional(),
  criticality: z.enum(criticalities).optional(),
  status: z.enum(["Pending", "Monitored", "Archived"]).optional(),
  sort: z
    .enum(["name", "type", "criticality", "createdAt", "updatedAt"])
    .default("createdAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
});

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const url = new URL(request.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return badRequest(parsed.error.message);
  const q = parsed.data;
  const predicates = [eq(assets.organizationId, context.organizationId)];
  if (q.status === "Archived") predicates.push(eq(assets.status, "Archived"));
  else {
    predicates.push(isNull(assets.archivedAt));
    if (q.status) predicates.push(eq(assets.status, q.status));
  }
  if (q.type) predicates.push(eq(assets.type, q.type));
  if (q.environment) predicates.push(eq(assets.environment, q.environment));
  if (q.criticality) predicates.push(eq(assets.criticality, q.criticality));
  if (q.query) {
    const search = or(
      ilike(assets.name, `%${q.query}%`),
      ilike(assets.identifier, `%${q.query}%`),
    );
    if (search) predicates.push(search);
  }
  const where = and(...predicates);
  const sortColumn = {
    name: assets.name,
    type: assets.type,
    criticality: assets.criticality,
    createdAt: assets.createdAt,
    updatedAt: assets.updatedAt,
  }[q.sort];
  const database = db();
  const [items, totals] = await Promise.all([
    database
      .select()
      .from(assets)
      .where(where)
      .orderBy(
        q.direction === "asc" ? asc(sortColumn) : desc(sortColumn),
        desc(assets.id),
      )
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    database.select({ count: count() }).from(assets).where(where),
  ]);
  return Response.json({
    items,
    total: totals[0].count,
    page: q.page,
    pageSize: q.pageSize,
  });
}

export async function POST(request: Request) {
  const context = await authorize(request, "assets.write");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = assetInput.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  try {
    const row = await db().transaction(async (tx) => {
      const [created] = await tx
        .insert(assets)
        .values({
          ...parsed.data,
          organizationId: context.organizationId,
          ownerId: context.userId,
        })
        .returning();
      await tx.insert(auditEvents).values({
        organizationId: context.organizationId,
        userId: context.userId,
        action: "asset.create",
        resource: "asset",
        resourceId: created.id,
      });
      return created;
    });
    return Response.json(row, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return Response.json(
        { error: "Identifier already exists in this organization" },
        { status: 409 },
      );
    throw error;
  }
}
