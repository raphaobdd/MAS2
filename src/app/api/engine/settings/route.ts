import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agentSettings, auditEvents } from "@/db/schema";
import { activeContext, authorize, badRequest } from "@/lib/api";
import { agentIds, agents } from "@/lib/engine/definitions";

const schema = z.object({
  agentId: z.enum(agentIds),
  provider: z.enum(["mock", "openai"]),
  model: z.string().trim().min(1).max(100),
});
export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const rows = await db()
    .select()
    .from(agentSettings)
    .where(eq(agentSettings.organizationId, context.organizationId));
  return Response.json({
    agents: agentIds.map((id) => ({
      ...agents[id],
      provider: rows.find((row) => row.agentId === id)?.provider ?? "mock",
      model: rows.find((row) => row.agentId === id)?.model ?? "mock-v1",
    })),
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
    externalEnabled: process.env.AI_EXTERNAL_EXECUTION_APPROVED === "true",
  });
}
export async function PUT(request: Request) {
  const context = await authorize(request, "agents.configure");
  if (context instanceof Response) return context;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message);
  if (
    parsed.data.provider === "openai" &&
    (!process.env.OPENAI_API_KEY ||
      process.env.AI_EXTERNAL_EXECUTION_APPROVED !== "true")
  )
    return Response.json(
      { error: "External AI is not enabled or configured" },
      { status: 403 },
    );
  if (parsed.data.provider === "mock" && parsed.data.model !== "mock-v1")
    return badRequest("Mock provider supports mock-v1 only");
  const result = await db().transaction(async (tx) => {
    const [row] = await tx
      .insert(agentSettings)
      .values({ organizationId: context.organizationId, ...parsed.data })
      .onConflictDoUpdate({
        target: [agentSettings.organizationId, agentSettings.agentId],
        set: {
          provider: parsed.data.provider,
          model: parsed.data.model,
          updatedAt: new Date(),
        },
      })
      .returning();
    await tx.insert(auditEvents).values({
      organizationId: context.organizationId,
      userId: context.userId,
      action: "agent.settings.update",
      resource: "agent",
      resourceId: parsed.data.agentId,
    });
    return row;
  });
  return Response.json(result);
}
