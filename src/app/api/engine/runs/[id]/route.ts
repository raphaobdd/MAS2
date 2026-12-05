import { activeContext } from "@/lib/api";
import { runDetails } from "@/lib/engine/store";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  const { id } = await params;
  const detail = await runDetails(context.organizationId, id);
  return detail
    ? Response.json(detail)
    : Response.json({ error: "Not found" }, { status: 404 });
}
