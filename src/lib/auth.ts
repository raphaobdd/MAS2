import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import * as schema from "@/db/schema";

if (
  process.env.DATABASE_URL &&
  (!process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL)
) {
  throw new Error(
    "BETTER_AUTH_SECRET and BETTER_AUTH_URL are required with DATABASE_URL",
  );
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret:
    process.env.BETTER_AUTH_SECRET ??
    "demo-only-disabled-auth-secret-not-for-production",
  database: process.env.DATABASE_URL
    ? drizzleAdapter(db(), { provider: "pg", schema })
    : undefined,
  emailAndPassword: { enabled: true },
});
