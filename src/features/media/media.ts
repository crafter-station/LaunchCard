import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { media } from "@/lib/db/schema";

export async function readImage(db: Database, id: string) {
  const [row] = await db
    .select({ data: media.data })
    .from(media)
    .where(eq(media.id, id));
  return row?.data ?? null;
}
