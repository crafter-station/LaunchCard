import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { handleGoRequest } from "@/features/public-api/redirect-click";
import { db } from "@/lib/db/client";

export const GET: APIRoute = async ({ params, request, url }) => {
  return handleGoRequest({
    db,
    path: params.path,
    teaserFirst: url.searchParams.get("phase") === "teaser",
    headers: request.headers,
    method: request.method,
    schedule: (promise) => waitUntil(promise),
  });
};
