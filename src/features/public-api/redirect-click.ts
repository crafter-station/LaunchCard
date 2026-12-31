import {
  announcedFirst,
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
  selectCards,
} from "@launch-card/core";
import { eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { placements, settings } from "@/lib/db/schema";
import { isKnownBot, isPrefetchRequest } from "./bot-filter";
import {
  isValidPlacementKey,
  sanitizePublicUrl,
} from "./get-placement-payload";
import {
  notExpiredLaunchSql,
  visibleForPlacementSql,
} from "./visible-launches";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,127}$/;

const REDIRECT_BASE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
};

interface RawRedirectLaunch {
  id: string;
  slug: string;
  name: string;
  priority: number;
  launch_at: number;
  teaser_days: number | null;
  recap_hours: number | null;
  teaser_url: string | null;
  product_hunt_url: string | null;
  website_url: string | null;
}

export type BackgroundTaskScheduler = (promise: Promise<unknown>) => void;

export interface RedirectResolution {
  placementId: string;
  placementKind: string;
  /** Null when the link leads to the brand because there is nothing to announce. */
  launchId: string | null;
  destination: string;
}

export function parseGoPath(
  path: string | undefined,
): { key: string; slug: string | null } | null {
  if (path === undefined || path.length === 0) {
    return null;
  }
  const segments = path.split("/");
  if (segments.length !== 1 && segments.length !== 2) {
    return null;
  }
  const key = segments[0];
  if (!isValidPlacementKey(key)) {
    return null;
  }
  if (segments.length === 1) {
    return { key, slug: null };
  }
  const slug = segments[1];
  if (slug === undefined || !SLUG_PATTERN.test(slug)) {
    return null;
  }
  return { key, slug };
}

function buildDestinationUrl(
  launch: RawRedirectLaunch,
  placementKind: string,
  nowMs: number,
): string | null {
  const launchAt = Number(launch.launch_at);
  const rawTarget =
    nowMs < launchAt
      ? (launch.teaser_url ?? launch.website_url)
      : (launch.product_hunt_url ?? launch.website_url);

  // Strict https: validation prevents open redirects or javascript:/data: URLs.
  const safeUrl = sanitizePublicUrl(rawTarget);
  if (safeUrl === null) {
    return null;
  }

  const parsed = new URL(safeUrl);
  parsed.searchParams.set("utm_source", "launchcard");
  parsed.searchParams.set("utm_medium", placementKind);
  parsed.searchParams.set("utm_campaign", launch.slug);
  return parsed.href;
}

export async function recordClick(
  db: Database,
  placementId: string,
  launchId: string,
  now: Date = new Date(),
): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  await db.execute(sql`
    insert into metrics_daily (day, placement_id, launch_id, impressions, clicks)
    values (${day}::date, ${placementId}::uuid, ${launchId}::uuid, 0, 1)
    on conflict (placement_id, launch_id, day)
    do update set clicks = metrics_daily.clicks + 1
  `);
}

export async function resolveRedirectTarget(
  db: Database,
  key: string,
  slug: string | null,
  now: Date = new Date(),
  teaserFirst = false,
): Promise<RedirectResolution | null> {
  if (!isValidPlacementKey(key)) {
    return null;
  }
  if (slug !== null && !SLUG_PATTERN.test(slug)) {
    return null;
  }

  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const slugFilter =
    slug !== null
      ? sql`and l.slug = ${slug}`
      : sql`and ${notExpiredLaunchSql(nowIso)}`;

  const launchesJson = sql<RawRedirectLaunch[]>`coalesce(
    (
      select json_agg(
        row_data
        order by row_data.launch_at asc, row_data.priority desc, row_data.slug asc
      )
      from (
        select
          l.id,
          l.slug,
          l.name,
          l.priority,
          round(extract(epoch from l.launch_at) * 1000)::bigint as launch_at,
          l.teaser_days,
          l.recap_hours,
          l.teaser_url,
          l.product_hunt_url,
          l.website_url
        from launches l
        where ${visibleForPlacementSql}
          ${slugFilter}
        order by l.launch_at asc, l.priority desc, l.slug asc
        limit 20
      ) as row_data
    ),
    '[]'::json
  )`;

  const rows = await db
    .select({
      placementId: placements.id,
      publicKey: placements.publicKey,
      kind: placements.kind,
      teaserDays: settings.teaserDays,
      liveHours: settings.liveHours,
      recapHours: settings.recapHours,
      rotationMode: settings.rotationMode,
      rotationSeconds: settings.rotationSeconds,
      brandUrl: settings.brandUrl,
      launches: launchesJson,
    })
    .from(placements)
    .innerJoin(settings, eq(settings.id, 1))
    .where(eq(placements.publicKey, key))
    .limit(1);

  const row = rows[0];
  if (row === undefined) {
    return null;
  }

  const rawLaunches = Array.isArray(row.launches) ? row.launches : [];
  let selectedRaw: RawRedirectLaunch | undefined;
  if (slug !== null) {
    selectedRaw = rawLaunches[0];
  } else {
    const byId = new Map<string, RawRedirectLaunch>();
    const payloadLaunches: LaunchPayload[] = rawLaunches.map((item) => {
      byId.set(item.id, item);
      const launchAt = Number(item.launch_at);
      const teaserDays = item.teaser_days ?? row.teaserDays;
      const recapHours = item.recap_hours ?? row.recapHours;
      const liveUntil = launchAt + row.liveHours * HOUR_MS;
      return {
        id: item.id,
        slug: item.slug,
        name: item.name,
        logoUrl: null,
        coverUrl: null,
        accentColor: null,
        priority: item.priority,
        teaserAt: launchAt - teaserDays * DAY_MS,
        launchAt,
        liveUntil,
        recapUntil: liveUntil + recapHours * HOUR_MS,
        copy: {
          es: { tagline: "", description: null },
          en: { tagline: "", description: null },
        },
        href: "",
      };
    });

    // Aligns with /card/:key.png by using hourly turns when mode is carousel.
    const effectiveMode =
      row.rotationMode === "carousel" ? "time_slots" : row.rotationMode;

    const payload: PlacementPayload = {
      version: 1,
      key: row.publicKey,
      locale: "auto",
      style: DEFAULT_CARD_STYLE,
      rotation: {
        mode: effectiveMode,
        intervalMs: row.rotationSeconds * 1000,
      },
      brand: null,
      launches: payloadLaunches,
    };

    // Same choice as the image, so the link always opens what it shows.
    const { current, next } = selectCards(
      teaserFirst ? announcedFirst(payload, nowMs) : payload,
      nowMs,
    );
    const shown = current[0]?.launch ?? next;
    if (!shown) {
      const destination = sanitizePublicUrl(row.brandUrl);
      if (destination === null) return null;
      return {
        placementId: row.placementId,
        placementKind: row.kind,
        launchId: null,
        destination,
      };
    }
    selectedRaw = byId.get(shown.id);
  }

  if (selectedRaw === undefined) {
    return null;
  }

  const destination = buildDestinationUrl(selectedRaw, row.kind, nowMs);
  if (destination === null) {
    return null;
  }

  return {
    placementId: row.placementId,
    placementKind: row.kind,
    launchId: selectedRaw.id,
    destination,
  };
}

export async function handleGoRequest(options: {
  db: Database;
  path: string | undefined;
  teaserFirst?: boolean;
  headers: Headers;
  method?: string;
  now?: Date;
  schedule?: BackgroundTaskScheduler;
  countClick?: (
    db: Database,
    placementId: string,
    launchId: string,
    now: Date,
  ) => Promise<void>;
  logError?: (message: string, error: unknown) => void;
}): Promise<Response> {
  const {
    db,
    path,
    teaserFirst = false,
    headers,
    method = "GET",
    now = new Date(),
    schedule,
    countClick = recordClick,
    logError = console.error,
  } = options;

  const parsed = parseGoPath(path);
  if (parsed === null) {
    return new Response("Not found", {
      status: 404,
      headers: REDIRECT_BASE_HEADERS,
    });
  }

  let resolution: RedirectResolution | null;
  try {
    resolution = await resolveRedirectTarget(
      db,
      parsed.key,
      parsed.slug,
      now,
      teaserFirst,
    );
  } catch (error) {
    logError("Failed to resolve redirect target", error);
    return new Response("Service unavailable", {
      status: 503,
      headers: REDIRECT_BASE_HEADERS,
    });
  }

  if (resolution === null) {
    return new Response("Not found", {
      status: 404,
      headers: REDIRECT_BASE_HEADERS,
    });
  }

  const { launchId } = resolution;
  const shouldCount =
    launchId !== null &&
    method === "GET" &&
    !isKnownBot(headers.get("user-agent")) &&
    !isPrefetchRequest(headers);

  if (shouldCount) {
    const task = countClick(db, resolution.placementId, launchId, now).catch(
      (error) => {
        logError("Failed to record click metric", error);
      },
    );
    if (schedule !== undefined) {
      schedule(task);
    } else {
      void task;
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      ...REDIRECT_BASE_HEADERS,
      Location: resolution.destination,
    },
  });
}
