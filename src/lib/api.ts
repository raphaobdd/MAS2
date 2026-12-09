import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, session as sessions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { can, type Permission, type Role } from "@/lib/permissions";

export type Identity = { userId: string; email: string; sessionId: string };
export type TenantContext = Identity & { organizationId: string; role: Role };

export async function identity(request: Request): Promise<Identity | null> {
  if (!process.env.DATABASE_URL) return null;
  const current = await auth.api.getSession({ headers: request.headers });
  if (!current) return null;
  return {
    userId: current.user.id,
    email: current.user.email,
    sessionId: current.session.id,
  };
}

export async function activeContext(
  request: Request,
): Promise<TenantContext | Response> {
  if (!process.env.DATABASE_URL) return unavailable();
  const user = await identity(request);
  if (!user) return unauthorized();
  const database = db();
  const [current] = await database
    .select({ organizationId: sessions.activeOrganizationId })
    .from(sessions)
    .where(
      and(eq(sessions.id, user.sessionId), eq(sessions.userId, user.userId)),
    );
  if (!current?.organizationId)
    return Response.json(
      {
        error: "Choose or create an organization",
        code: "organization_required",
      },
      { status: 409 },
    );
  const [membership] = await database
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, current.organizationId),
        eq(memberships.userId, user.userId),
      ),
    );
  if (
    !membership ||
    !["OWNER", "ADMIN", "ANALYST", "VIEWER"].includes(membership.role)
  )
    return forbidden();
  return {
    ...user,
    organizationId: current.organizationId,
    role: membership.role as Role,
  };
}

export async function authorize(
  request: Request,
  permission: Permission,
): Promise<TenantContext | Response> {
  const context = await activeContext(request);
  if (context instanceof Response) return context;
  return can(context.role, permission) ? context : forbidden();
}

export const unauthorized = () =>
  Response.json({ error: "Authentication required" }, { status: 401 });
export const forbidden = () =>
  Response.json({ error: "Forbidden" }, { status: 403 });
export const unavailable = () =>
  Response.json({ error: "Database not configured" }, { status: 503 });
export const badRequest = (error: string) =>
  Response.json({ error }, { status: 400 });

export async function parseJsonBody(
  request: Request,
  maxBytes = 65536,
): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > maxBytes) throw new Error("Request body too large");
  if (!request.body) throw new Error("Request body is missing");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Request body too large");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
  );
}
