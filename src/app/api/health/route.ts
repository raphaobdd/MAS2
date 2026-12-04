import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  if (!process.env.DATABASE_URL)
    return Response.json({ status: "ok", product: "MAS 2.0", mode: "demo" });
  try {
    await db().execute(sql`select 1`);
    return Response.json({
      status: "ok",
      product: "MAS 2.0",
      mode: "operational",
    });
  } catch {
    return Response.json(
      { status: "unavailable", product: "MAS 2.0", mode: "operational" },
      { status: 503 },
    );
  }
}
