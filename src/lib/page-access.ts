import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { memberships, session } from "@/db/schema";
import { auth } from "@/lib/auth";

export async function requireOperationalPage() {
  const current = await auth.api.getSession({ headers: await headers() });
  if (!current) redirect("/login");
  const database = db();
  const [selected] = await database
    .select({ organizationId: session.activeOrganizationId })
    .from(session)
    .where(eq(session.id, current.session.id));
  if (!selected?.organizationId) redirect("/onboarding");
  const [member] = await database
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, selected.organizationId),
        eq(memberships.userId, current.user.id),
      ),
    );
  if (!member) redirect("/organizations");
  return {
    userId: current.user.id,
    organizationId: selected.organizationId,
    role: member.role,
  };
}
