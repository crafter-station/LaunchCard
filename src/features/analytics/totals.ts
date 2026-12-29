import { desc, eq, gte, sum } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { launches, metricsDaily, placements } from "@/lib/db/schema";

export function listTotals(db: Database, since: Date) {
  const clicks = sum(metricsDaily.clicks).mapWith(Number);
  return db
    .select({
      launch: launches.name,
      placement: placements.name,
      impressions: sum(metricsDaily.impressions).mapWith(Number),
      clicks,
    })
    .from(metricsDaily)
    .innerJoin(launches, eq(launches.id, metricsDaily.launchId))
    .innerJoin(placements, eq(placements.id, metricsDaily.placementId))
    .where(gte(metricsDaily.day, since.toISOString().slice(0, 10)))
    .groupBy(launches.id, launches.name, placements.id, placements.name)
    .orderBy(desc(clicks));
}
