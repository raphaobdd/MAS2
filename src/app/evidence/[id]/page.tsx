import { EvidenceExplorer } from "@/features/evidence-explorer";
import { requireOperationalPage } from "@/lib/page-access";

export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireOperationalPage();
  const { id } = await params;
  return <EvidenceExplorer id={id} />;
}
