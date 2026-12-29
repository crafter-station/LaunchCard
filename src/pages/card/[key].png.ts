import type { APIRoute } from "astro";
import { handleCardImageRequest } from "@/lib/card-image/render-card";
import { db } from "@/lib/db/client";

const FALLBACK_SITE_ORIGIN = "https://launchcard.muelle.run";

export const GET: APIRoute = async ({ params, url, site, cache }) => {
  return handleCardImageRequest({
    db,
    key: params.key,
    searchParams: url.searchParams,
    siteOrigin: site?.origin ?? FALLBACK_SITE_ORIGIN,
    setCache: (options) => cache.set(options),
  });
};
