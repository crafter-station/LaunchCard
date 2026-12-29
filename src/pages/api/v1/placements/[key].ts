import type { APIRoute } from "astro";
import {
  handlePlacementRequest,
  PUBLIC_CORS_HEADERS,
} from "@/features/public-api/get-placement-payload";
import { db } from "@/lib/db/client";

const siteOrigin = new URL(import.meta.env.SITE).origin;

export const GET: APIRoute = async ({ params, url, cache }) => {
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
