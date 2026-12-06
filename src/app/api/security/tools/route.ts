import { activeContext } from "@/lib/api";
import { registry } from "@/lib/security/registry";

export async function GET(request: Request) {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  return Response.json(
    Object.values(registry).map(
      ({
        id,
        name,
        version,
        description,
        category,
        capability,
        assetTypes,
        authorization,
        timeoutMs,
        maxRequests,
        available,
      }) => ({
        id,
        name,
        version,
        description,
        category,
        capability,
        assetTypes,
        authorization,
        timeoutMs,
        maxRequests,
        available,
      }),
    ),
  );
}
