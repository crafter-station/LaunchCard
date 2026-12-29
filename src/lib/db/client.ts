import { DATABASE_URL } from "astro:env/server";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export const db = drizzle({
  client: neon(DATABASE_URL),
  schema,
  casing: "snake_case",
});
