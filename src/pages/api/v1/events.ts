import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import {
  EVENTS_PREFLIGHT_HEADERS,
  handleEventRequest,
} from "@/features/public-api/record-impression";
import { db } from "@/lib/db/client";

export const POST: APIRoute = async ({ request }) => {
  return handleEventRequest({
    db,
    request,
    schedule: (promise) => waitUntil(promise),
  });
};

export const OPTIONS: APIRoute = () => {
  return new Response(null, { status: 204, headers: EVENTS_PREFLIGHT_HEADERS });
};
