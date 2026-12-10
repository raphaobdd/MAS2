import { z } from "zod";
import { activeContext, badRequest, parseJsonBody } from "@/lib/api";
import { registry, type ToolId } from "@/lib/security/registry";
import {
  diagnoseTool,
  toolRequirements,
} from "@/lib/security/tool-diagnostics";

export async function POST(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  let input: unknown;
  try {
    input = await parseJsonBody(request, 256);
  } catch {
    return badRequest("Invalid diagnostic request");
  }
  const id = z.string().safeParse((input as { id?: unknown })?.id);
  if (!id.success || !(id.data in registry)) return badRequest("Unknown tool");
  const toolId = id.data as ToolId;
  return Response.json({
    id: toolId,
    ...diagnoseTool(toolId),
    requirements: toolRequirements(toolId),
    noTargetContacted: true,
    noScannerStarted: true,
  });
}
