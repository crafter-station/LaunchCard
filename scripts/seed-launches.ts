import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { z } from "zod";
import {
  fromLimaInput,
  productHuntLaunchAt,
} from "../src/features/launches/launch-date";
import { launches } from "../src/lib/db/schema";

const calendar = [
  ["Distilled", "distilled", "2027-02-06"],
  ["openhero", "openhero", "2027-02-07"],
  ["Maca", "maca", "2027-02-13"],
  ["Mdverse", "mdverse", "2027-02-14"],
  ["Makeables", "makeables", "2027-02-21"],
  ["Hoja", "hoja", "2027-02-27"],
  ["GPT Chain", "gpt-chain", "2027-02-28"],
] as const;

const url = z.string().min(1).parse(process.env.DATABASE_URL);
const db = drizzle({ client: neon(url), casing: "snake_case" });

if ((await db.$count(launches)) > 0) {
  console.log("Launches already exist. Nothing to add.");
} else {
  const added = await db
    .insert(launches)
    .values(
      calendar.map(([name, slug, day]) => ({
        name,
        slug,
        launchAt: productHuntLaunchAt(day),
        eventAt: fromLimaInput(`${day}T10:00`),
      })),
    )
    .onConflictDoNothing()
    .returning({ slug: launches.slug });

  console.log(`Draft launches added: ${added.length}`);
}
