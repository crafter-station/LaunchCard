import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { refreshStaleLaunches } from "@/features/launch-sync/refresh-launches";
import { handleCardImageRequest } from "@/lib/card-image/render-card";
import { db } from "@/lib/db/client";

const siteOrigin = new URL(import.meta.env.SITE).origin;

export const GET: APIRoute = async ({ params, url, cache }) => {
  waitUntil(refreshStaleLaunches(cache));
  return handleCardImageRequest({
    db,
    key: params.key,
    searchParams: url.searchParams,
    siteOrigin,
    setCache: (options) => cache.set(options),
  });
};
