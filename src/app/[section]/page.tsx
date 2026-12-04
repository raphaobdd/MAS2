import { notFound } from "next/navigation";
import { FeaturePage } from "@/features/feature-page";
import { JobsPage } from "@/features/jobs-page";
import { OperationalPage } from "@/features/operational-page";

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
  if (process.env.DATABASE_URL && section === "agents") return <JobsPage />;
  if (
    process.env.DATABASE_URL &&
    ["assets", "assessments", "findings", "reports", "connectors"].includes(
      section,
    )
  ) {
    return (
      <OperationalPage
        kind={
          section as
            | "assets"
            | "assessments"
            | "findings"
            | "reports"
            | "connectors"
        }
      />
    );
  }
  return <FeaturePage section={section as (typeof sections)[number]} />;
}
