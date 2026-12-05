import { notFound, redirect } from "next/navigation";
import { AssetsPage } from "@/features/assets-page";
import { FeaturePage } from "@/features/feature-page";
import { JobsPage } from "@/features/jobs-page";
import { OperationalPage } from "@/features/operational-page";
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
    if (section === "settings") redirect("/organizations");
    if (section === "assets") return <AssetsPage />;
    if (section === "agents") return <JobsPage />;
    return (
      <OperationalPage
        kind={section as "assessments" | "findings" | "reports" | "connectors"}
      />
    );
  }
  return <FeaturePage section={section as (typeof sections)[number]} />;
}
