import type { APIContext } from "astro";
import { db } from "@/lib/db/client";
import { purgeLaunches } from "@/lib/public-cache";
import { claimSync, syncLaunches } from "./sync-launches";

const siteOrigin = new URL(import.meta.env.SITE).origin;

/** Runs after a signed notice. It always clears the cache, as the sender expects. */
export async function refreshLaunches(cache: APIContext["cache"]) {
  try {
    await syncLaunches(db, siteOrigin);
  } catch (error) {
    console.error("Launches could not be synced", error);
  }
  await purgeLaunches(cache);
}

/** Safety net for lost notices. */
export async function refreshStaleLaunches(cache: APIContext["cache"]) {
  try {
    if ((await claimSync(db)) && (await syncLaunches(db, siteOrigin))) {
      await purgeLaunches(cache);
    }
  } catch (error) {
    console.error("Launches could not be synced", error);
  }
}
