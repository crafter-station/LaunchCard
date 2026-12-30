import type { APIContext } from "astro";

export async function invalidateLaunches(cache: APIContext["cache"]) {
  if (!process.env.VERCEL) return;
  await cache.invalidate({ tags: ["launches"] });
}

/** Entries expire within a minute, so a failed purge must not undo a saved change. */
export async function purgeLaunches(cache: APIContext["cache"]) {
  try {
    await invalidateLaunches(cache);
  } catch (error) {
    console.error("Public cache could not be purged", error);
  }
}
