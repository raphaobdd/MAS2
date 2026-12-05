import { and, asc, eq, gt, or } from "drizzle-orm";
import { db } from "@/db";
import { assessmentRuns, executionEvents } from "@/db/schema";
import { activeContext } from "@/lib/api";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const initial = await activeContext(request);
  if (initial instanceof Response) return initial;
  const { id } = await params;
  const [run] = await db()
    .select({ id: assessmentRuns.id })
    .from(assessmentRuns)
    .where(
      and(
        eq(assessmentRuns.id, id),
        eq(assessmentRuns.organizationId, initial.organizationId),
      ),
    );
  if (!run) return Response.json({ error: "Not found" }, { status: 404 });
  const encoder = new TextEncoder();
  let cursor =
    request.headers.get("last-event-id") ??
    new URL(request.url).searchParams.get("after") ??
    "";
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        const close = () => {
          if (!closed) {
            closed = true;
            controller.close();
          }
        };
        request.signal.addEventListener("abort", close, { once: true });
        const started = Date.now();
        while (!closed && Date.now() - started < 55000) {
          try {
            const context = await activeContext(request);
            if (
              context instanceof Response ||
              context.organizationId !== initial.organizationId ||
              context.userId !== initial.userId
            ) {
              controller.enqueue(
                encoder.encode("event: access-revoked\ndata: {}\n\n"),
              );
              close();
              break;
            }
            const [after] = cursor
              ? await db()
                  .select({ createdAt: executionEvents.createdAt })
                  .from(executionEvents)
                  .where(
                    and(
                      eq(
                        executionEvents.organizationId,
                        initial.organizationId,
                      ),
                      eq(executionEvents.runId, id),
                      eq(executionEvents.id, cursor),
                    ),
                  )
              : [];
            const rows = await db()
              .select()
              .from(executionEvents)
              .where(
                and(
                  eq(executionEvents.organizationId, initial.organizationId),
                  eq(executionEvents.runId, id),
                  ...(after
                    ? [
                        or(
                          gt(executionEvents.createdAt, after.createdAt),
                          and(
                            eq(executionEvents.createdAt, after.createdAt),
                            gt(executionEvents.id, cursor),
                          ),
                        ),
                      ]
                    : []),
                ),
              )
              .orderBy(asc(executionEvents.createdAt), asc(executionEvents.id))
              .limit(100);
            for (const event of rows) {
              controller.enqueue(
                encoder.encode(
                  `id: ${event.id}\nevent: update\ndata: ${JSON.stringify(event)}\n\n`,
                ),
              );
              cursor = event.id;
            }
            controller.enqueue(encoder.encode(": keepalive\n\n"));
            await new Promise((resolve) => setTimeout(resolve, 2000));
          } catch {
            close();
            break;
          }
        }
        close();
      })();
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
