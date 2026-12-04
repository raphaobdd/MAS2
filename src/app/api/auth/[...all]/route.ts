import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);
export const GET = (request: Request) =>
  process.env.DATABASE_URL
    ? handler.GET(request)
    : Response.json({ error: "Database not configured" }, { status: 503 });
export const POST = (request: Request) =>
  process.env.DATABASE_URL
    ? handler.POST(request)
    : Response.json({ error: "Database not configured" }, { status: 503 });
