import type { APIRoute } from "astro";
import { handleAgentGuideRequest } from "@/features/placements/get-agent-guide";
import { db } from "@/lib/db/client";

const siteOrigin = new URL(import.meta.env.SITE).origin;

export const GET: APIRoute = ({ params, cache }) =>
  handleAgentGuideRequest({
    db,
    key: params.key,
    target: params.target,
    siteOrigin,
    setCache: (options) => cache.set(options),
  });
