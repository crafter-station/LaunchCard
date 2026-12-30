import { LAUNCHCARD_PURGE_SECRET } from "astro:env/server";
import type { APIRoute } from "astro";
import { handlePurgeRequest } from "@/features/launch-sync/purge-webhook";
import { invalidateLaunches } from "@/lib/public-cache";

export const POST: APIRoute = ({ request, cache }) =>
  handlePurgeRequest({
    request,
    secret: LAUNCHCARD_PURGE_SECRET,
    purge: () => invalidateLaunches(cache),
  });
