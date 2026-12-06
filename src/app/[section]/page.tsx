import { notFound } from "next/navigation";
import { AssetsPage } from "@/features/assets-page";
import { EngineConsole } from "@/features/engine-console";
import { FeaturePage } from "@/features/feature-page";
import { FindingsCenter } from "@/features/findings-center";
import { OperationalPage } from "@/features/operational-page";
import { ReportsConsole } from "@/features/reports-console";
import { requireOperationalPage } from "@/lib/page-access";

export const dynamic = "force-dynamic";

const sections = [
  "assets",
  "assessments",
  "agents",
  "findings",
  "reports",
  "connectors",
  "settings",
] as const;
export function generateStaticParams() {
  return sections.map((section) => ({ section }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!sections.includes(section as (typeof sections)[number])) notFound();
  if (process.env.DATABASE_URL) {
    await requireOperationalPage();
    if (section === "settings") return <EngineConsole view="settings" />;
    if (section === "assets") return <AssetsPage />;
    if (section === "agents") return <EngineConsole view="agents" />;
    if (section === "assessments") return <EngineConsole view="assessments" />;
    if (section === "findings") return <FindingsCenter />;
    if (section === "reports") return <ReportsConsole />;
    return (
      <OperationalPage
        kind={section as "assessments" | "findings" | "reports" | "connectors"}
      />
    );
  }
  return <FeaturePage section={section as (typeof sections)[number]} />;
}
