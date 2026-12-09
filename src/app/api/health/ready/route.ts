import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  if (!process.env.DATABASE_URL)
    return Response.json(
      { ready: true, mode: "DEMO" },
      { headers: { "Cache-Control": "no-store" } },
    );
  try {
    await db().execute(sql`select 1`);
    return Response.json(
      { ready: true, mode: "LAB" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { ready: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
