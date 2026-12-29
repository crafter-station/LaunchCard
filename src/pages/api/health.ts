import type { APIRoute } from "astro";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

export const GET: APIRoute = async () => {
  const runtime = process.versions.bun ? "bun" : "node";
  try {
    await db.execute(sql`select 1`);
    return Response.json({ runtime, database: "ok" });
  } catch (error) {
    console.error("Database health check failed", error);
    return Response.json({ runtime, database: "unavailable" }, { status: 503 });
  }
};
