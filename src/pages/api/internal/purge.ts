import { LAUNCHCARD_PURGE_SECRET } from "astro:env/server";
import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { handlePurgeRequest } from "@/features/launch-sync/purge-webhook";
import { refreshLaunches } from "@/features/launch-sync/refresh-launches";

export const POST: APIRoute = ({ request, cache }) =>
  handlePurgeRequest({
    request,
    secret: LAUNCHCARD_PURGE_SECRET,
    // The sender only waits 1.8 seconds, so the sync goes on after the reply.
    refresh: () => waitUntil(refreshLaunches(cache)),
  });
