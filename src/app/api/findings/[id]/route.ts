import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  assets,
  auditEvents,
  evidenceRecords,
  findingHistory,
  findings,
  memberships,
} from "@/db/schema";
import { activeContext, authorize, badRequest, parseJsonBody } from "@/lib/api";
import {
  canResolve,
  canReview,
  evidenceIntegrity,
  resolutionStates,
  reviewStates,
} from "@/lib/finding-policy";

type Params = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Params) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  const database = db();
  const [row] = await database
    .select({
      finding: findings,
      assetName: assets.name,
      assetCriticality: assets.criticality,
    })
    .from(findings)
    .innerJoin(
      assets,
      and(
        eq(assets.id, findings.assetId),
        eq(assets.organizationId, findings.organizationId),
      ),
    )
    .where(
      and(
        eq(findings.id, id),
        eq(findings.organizationId, context.organizationId),
      ),
    );
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });
  const [history, evidence] = await Promise.all([
    database
      .select()
      .from(findingHistory)
      .where(
        and(
          eq(findingHistory.organizationId, context.organizationId),
          eq(findingHistory.findingId, id),
        ),
      )
      .orderBy(desc(findingHistory.createdAt)),
    row.finding.evidenceIds.length
      ? database
          .select()
          .from(evidenceRecords)
          .where(
            and(
              eq(evidenceRecords.organizationId, context.organizationId),
              inArray(evidenceRecords.id, row.finding.evidenceIds),
            ),
          )
      : Promise.resolve([]),
  ]);
  return Response.json({
    ...row.finding,
    assetName: row.assetName,
    assetCriticality: row.assetCriticality,
    history,
    evidence: evidence.map((item) => ({
      ...item,
      integrity: evidenceIntegrity(item.content, item.contentHash),
    })),
    missingEvidenceIds: row.finding.evidenceIds.filter(
      (evidenceId) => !evidence.some((item) => item.id === evidenceId),
    ),
  });
}

const patch = z
  .object({
    reviewState: z.enum(reviewStates).optional(),
    status: z.enum(resolutionStates).optional(),
    assigneeId: z.string().nullable().optional(),
    reason: z.string().trim().max(1000).optional(),
  })
  .refine(
    (value) =>
      [value.reviewState, value.status, value.assigneeId].filter(
        (v) => v !== undefined,
      ).length === 1,
    "Change one field at a time",
  );
export async function PATCH(request: Request, { params }: Params) {
  const context = await authorize(request, "findings.write");
  if (context instanceof Response) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return badRequest("Invalid id");
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = patch.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  const { reviewState, status, assigneeId, reason } = parsed.data;
  const result = await db().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(findings)
      .where(
        and(
          eq(findings.id, id),
          eq(findings.organizationId, context.organizationId),
        ),
      )
      .for("update");
    if (!current) return { error: "Not found", status: 404 };
    if (reviewState) {
      if (!canReview(current.reviewState, reviewState))
        return { error: "Invalid review transition", status: 409 };
      if (reviewState === "False Positive" && !reason)
        return { error: "Reason required for false positive", status: 400 };
    }
    if (status) {
      if (!canResolve(current.status, status))
        return { error: "Invalid resolution transition", status: 409 };
      if (["Resolved", "Risk Accepted"].includes(status) && !reason)
        return {
          error: "Reason required for resolution or risk acceptance",
          status: 400,
        };
      if (
        status === "Risk Accepted" &&
        context.role !== "OWNER" &&
        context.role !== "ADMIN"
      )
        return { error: "Only OWNER or ADMIN may accept risk", status: 403 };
    }
    if (assigneeId) {
      const [member] = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(
          and(
            eq(memberships.organizationId, context.organizationId),
            eq(memberships.userId, assigneeId),
          ),
        );
      if (!member)
        return { error: "Assignee must belong to organization", status: 400 };
    }
    const event = reviewState
      ? "review_changed"
      : status
        ? status === "Open" && current.status === "Resolved"
          ? "reopened"
          : "resolution_changed"
        : "assignee_changed";
    const fromValue = reviewState
      ? current.reviewState
      : status
        ? current.status
        : current.assigneeId;
    const toValue = reviewState ?? status ?? assigneeId ?? null;
    const [updated] = await tx
      .update(findings)
      .set({
        ...(reviewState ? { reviewState } : {}),
        ...(status
          ? {
              status,
              resolvedAt: status === "Resolved" ? new Date() : null,
              resolutionVerifiedAt: null,
            }
          : {}),
        ...(assigneeId !== undefined ? { assigneeId } : {}),
        updatedAt: new Date(),
      })
      .where(eq(findings.id, id))
      .returning();
    await tx.insert(findingHistory).values({
      organizationId: context.organizationId,
      findingId: id,
      actorId: context.userId,
      event,
      fromValue,
      toValue,
      reason,
    });
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: `finding.${event}`,
      resource: "finding",
      resourceId: id,
    });
    return { finding: updated };
  });
  return "error" in result
    ? Response.json({ error: result.error }, { status: Number(result.status) })
    : Response.json(result.finding);
}
