import { eq } from "drizzle-orm";
import { z } from "zod";
import { isBackgroundUrl } from "@/features/media/backgrounds";
import { MEDIA_PATH } from "@/features/media/media-path";
import type { Database } from "@/lib/db/client";
import { launches } from "@/lib/db/schema";

/** Only images served by this site. Without one, the cover from Signals is used. */
export const customCoverInput = z.object({
  id: z.uuid(),
  coverUrl: z
    .string()
    .refine((url) => isBackgroundUrl(url) || MEDIA_PATH.test(url))
    .optional(),
});

export async function setCustomCover(
  db: Database,
  { id, coverUrl }: z.infer<typeof customCoverInput>,
) {
  await db
    .update(launches)
    .set({ customCoverUrl: coverUrl ?? null })
    .where(eq(launches.id, id));
}
