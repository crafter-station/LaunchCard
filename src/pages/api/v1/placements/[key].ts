import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { refreshStaleLaunches } from "@/features/launch-sync/refresh-launches";
import {
  handlePlacementRequest,
  PUBLIC_CORS_HEADERS,
} from "@/features/public-api/get-placement-payload";
import { db } from "@/lib/db/client";

const siteOrigin = new URL(import.meta.env.SITE).origin;

export const GET: APIRoute = async ({ params, url, cache }) => {
  waitUntil(refreshStaleLaunches(cache));
  return handlePlacementRequest({
    db,
    key: params.key,
    siteOrigin,
    search: url.search,
    setCache: (options) => cache.set(options),
  });
};

export const OPTIONS: APIRoute = () => {
  return new Response(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
};
