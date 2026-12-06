import { and, eq, ilike, type SQL } from "drizzle-orm";
import { findings } from "@/db/schema";

export function findingWhere(url: URL, organizationId: string) {
  const p = url.searchParams;
  const filters: SQL[] = [eq(findings.organizationId, organizationId)];
  const search = p.get("q")?.trim().slice(0, 100);
  if (search)
    filters.push(
      ilike(
        findings.title,
        `%${search.replaceAll("%", "\\%").replaceAll("_", "\\_")}%`,
      ),
    );
  for (const [key, column] of [
    ["assetId", findings.assetId],
    ["assessmentId", findings.assessmentId],
  ] as const) {
    const value = p.get(key);
    if (value && /^[0-9a-f-]{36}$/i.test(value))
      filters.push(eq(column, value));
  }
  for (const [key, column] of [
    ["severity", findings.severity],
    ["confidence", findings.confidence],
    ["origin", findings.origin],
    ["reviewState", findings.reviewState],
    ["status", findings.status],
  ] as const) {
    const value = p.get(key)?.slice(0, 80);
    if (value) filters.push(eq(column, value));
  }
  return and(...filters);
}
