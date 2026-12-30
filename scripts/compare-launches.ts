import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { z } from "zod";
import { fetchLaunchFeed } from "../src/features/launch-sync/launch-feed";
import { planSync } from "../src/features/launch-sync/plan-sync";
import { listLaunches } from "../src/features/launches/launches";
import { getSettings } from "../src/features/settings/settings";
import * as schema from "../src/lib/db/schema";

// Read-only: reports what a sync would change.
const url = z.string().min(1).parse(process.env.DATABASE_URL);
const db = drizzle({ client: neon(url), schema, casing: "snake_case" });

const [feed, local, timing] = await Promise.all([
  fetchLaunchFeed(),
  listLaunches(db),
  getSettings(db),
]);
const plan = planSync({
  feed,
  local,
  timing,
  siteOrigin: "https://launchcard.crafter.run",
  now: Date.now(),
});

const names = (items: { name: string }[]) =>
  items.map(({ name }) => name).join(", ") || "none";

console.log(`In the feed: ${names(feed)}`);
console.log(`To create: ${names(plan.create)}`);
console.log(`To pause: ${names(plan.pause)}`);
console.log(`Only in LaunchCard, left alone: ${names(plan.onlyLocal)}`);
for (const { launch, fields, changed } of plan.update) {
  console.log(`To update: ${launch.name}`);
  for (const field of changed) {
    console.log(`  ${field}:`, launch[field], "->", fields[field]);
  }
}
