import { InvitationForm } from "@/features/invitation-form";

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <InvitationForm token={token ?? ""} />;
}
