import { eq, inArray, sql } from "drizzle-orm";
import { listLaunches, saveTaglines } from "@/features/launches/launches";
import { getSettings } from "@/features/settings/settings";
import type { Database } from "@/lib/db/client";
import { launches, settings } from "@/lib/db/schema";
import { fetchLaunchFeed } from "./launch-feed";
import { planSync } from "./plan-sync";

/** Copies the feed. A run that stops halfway is completed by the next one. */
export async function syncLaunches(
  db: Database,
  siteOrigin: string,
  readFeed: typeof fetchLaunchFeed = fetchLaunchFeed,
): Promise<boolean> {
  const [feed, local, timing] = await Promise.all([
    readFeed(),
    listLaunches(db),
    getSettings(db),
  ]);
  const { create, update, pause } = planSync({
    feed,
    local,
    timing,
    siteOrigin,
    now: Date.now(),
  });

  if (pause.length > 0) {
    await db
      .update(launches)
      .set({ status: "paused" })
      .where(
        inArray(
          launches.id,
          pause.map(({ id }) => id),
        ),
      );
  }
  for (const { launch, fields } of update) {
    const { taglineEs, taglineEn, ...values } = fields;
    await saveTaglines(db, launch.id, { es: taglineEs, en: taglineEn });
    await db.update(launches).set(values).where(eq(launches.id, launch.id));
  }
  for (const { taglineEs, taglineEn, ...values } of create) {
    const [created] = await db
      .insert(launches)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: launches.id });
    if (created) {
      await saveTaglines(db, created.id, { es: taglineEs, en: taglineEn });
    }
  }
  return create.length + update.length + pause.length > 0;
}

/** Lets a single request start the periodic sync, even when many arrive at once. */
export async function claimSync(db: Database): Promise<boolean> {
  const claimed = await db
    .update(settings)
    .set({ launchesSyncedAt: sql`now()` })
    .where(
      sql`${settings.launchesSyncedAt} is null
        or ${settings.launchesSyncedAt} < now() - interval '5 minutes'`,
    )
    .returning({ id: settings.id });
  return claimed.length > 0;
}
