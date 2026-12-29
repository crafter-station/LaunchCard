import { ROTATION_MODES } from "@launch-card/core";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { httpsUrl } from "@/lib/validation";

export const settingsInput = z.object({
  isPaused: z.boolean(),
  teaserDays: z.number().int().min(0).max(60),
  liveHours: z.number().int().min(1).max(72),
  recapHours: z.number().int().min(0).max(720),
  rotationMode: z.enum(ROTATION_MODES),
  rotationSeconds: z.number().int().min(3).max(60),
  brandName: z.string().trim().min(1).max(60),
  brandUrl: httpsUrl,
});

export async function getSettings(db: Database) {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!row) throw new Error("Settings row is missing. Run the migrations.");
  return row;
}

export async function updateSettings(
  db: Database,
  input: z.infer<typeof settingsInput>,
) {
  await db.update(settings).set(input).where(eq(settings.id, 1));
}
