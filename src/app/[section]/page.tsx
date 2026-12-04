import { notFound } from "next/navigation";
import { FeaturePage } from "@/features/feature-page";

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
  return <FeaturePage section={section as (typeof sections)[number]} />;
}
