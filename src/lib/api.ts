import { auth } from "@/lib/auth";

export async function owner(request: Request) {
  if (!process.env.DATABASE_URL) return null;
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}

export const unauthorized = () =>
  Response.json({ error: "Authentication required" }, { status: 401 });
export const unavailable = () =>
  Response.json({ error: "Database not configured" }, { status: 503 });
export const badRequest = (error: string) =>
  Response.json({ error }, { status: 400 });
