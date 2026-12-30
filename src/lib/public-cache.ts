import type { APIContext } from "astro";

/** Entries expire within a minute, so a failed purge must not undo a saved change. */
export async function purgeLaunches(cache: APIContext["cache"]) {
  if (!process.env.VERCEL) return;
  try {
    await cache.invalidate({ tags: ["launches"] });
  } catch (error) {
    console.error("Public cache could not be purged", error);
  }
}
