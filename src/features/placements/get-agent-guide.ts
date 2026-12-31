import { eq } from "drizzle-orm";
import {
  type CacheSetterOptions,
  isValidPlacementKey,
} from "@/features/public-api/get-placement-payload";
import type { Database } from "@/lib/db/client";
import { placements } from "@/lib/db/schema";
import { agentGuide, EMBED_TARGETS } from "./agent-prompt";

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export async function handleAgentGuideRequest(options: {
  db: Database;
  key: string | undefined;
  target: string | undefined;
  siteOrigin: string;
  setCache: (cache: CacheSetterOptions) => void;
}): Promise<Response> {
  const { db, key, siteOrigin, setCache } = options;
  const target = EMBED_TARGETS.find((name) => name === options.target);
  const [placement] =
    target && isValidPlacementKey(key)
      ? await db
          .select({ style: placements.style })
          .from(placements)
          .where(eq(placements.publicKey, key))
          .limit(1)
      : [];
  if (!target || !key || !placement) {
    return new Response("Not found", { status: 404, headers: HEADERS });
  }

  setCache({ maxAge: 60, swr: 60, tags: [`placement:${key}`] });
  return new Response(
    agentGuide(target, siteOrigin, key, placement.style.format),
    { headers: { ...HEADERS, "Content-Type": "text/markdown; charset=utf-8" } },
  );
}
