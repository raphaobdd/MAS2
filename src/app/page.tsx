import DemoOverview from "@/features/demo-overview";
import { OperationalDashboard } from "@/features/operational-dashboard";
import { requireOperationalPage } from "@/lib/page-access";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!process.env.DATABASE_URL) return <DemoOverview />;
  await requireOperationalPage();
  return <OperationalDashboard />;
}
