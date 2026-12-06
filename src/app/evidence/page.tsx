import { EvidenceExplorer } from "@/features/evidence-explorer";
import { requireOperationalPage } from "@/lib/page-access";

export const dynamic = "force-dynamic";
export default async function Page() {
  await requireOperationalPage();
  return <EvidenceExplorer />;
}
