import {
  BACKDROPS,
  BORDER_EFFECTS,
  type BrandPayload,
  CARD_FORMATS,
  CARD_THEMES,
  type CardStyle,
  COLOR_SCHEMES,
  CURSOR_EFFECTS,
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type Locale,
  PLACEMENT_KEY_PATTERN,
  type PlacementPayload,
} from "@launch-card/core";
import { eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { placements, settings } from "@/lib/db/schema";
import {
  notExpiredLaunchSql,
  visibleForPlacementSql,
} from "./visible-launches";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/;
const MAX_URL_LENGTH = 2048;
const MAX_LAUNCHES_PER_RESPONSE = 20;

export const PUBLIC_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "X-Content-Type-Options": "nosniff",
};

interface RawTranslation {
  tagline: string;
  description: string | null;
}

interface RawLaunchRow {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  accent_color: string | null;
  priority: number;
  launch_at: number;
  teaser_days: number | null;
  recap_hours: number | null;
  translations: Partial<Record<Locale, RawTranslation>>;
}

export interface CacheSetterOptions {
  maxAge: number;
  swr: number;
  tags: string[];
}

export function isValidPlacementKey(key: string | undefined): key is string {
  return key !== undefined && PLACEMENT_KEY_PATTERN.test(key);
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

function absoluteMedia(value: string | null, origin: string) {
  return value?.startsWith("/") ? `${origin}${value}` : value;
}

export function sanitizePublicUrl(
  value: string | null | undefined,
  allowLocalhostOrigin?: string,
): string | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_URL_LENGTH
  ) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return null;
  }
  if (parsed.protocol === "https:") {
    return parsed.href;
  }
  if (
    allowLocalhostOrigin !== undefined &&
    isLocalhostOrigin(allowLocalhostOrigin) &&
    parsed.origin === allowLocalhostOrigin
  ) {
    return parsed.href;
  }
  return null;
}

export function sanitizeHexColor(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return HEX_COLOR_PATTERN.test(normalized) ? normalized : null;
}

function pickEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function normalizeStyle(style: Partial<CardStyle> | null): CardStyle {
  if (style === null || typeof style !== "object") {
    return { ...DEFAULT_CARD_STYLE };
  }
  const radius =
    typeof style.radius === "number" && Number.isFinite(style.radius)
      ? Math.max(0, Math.min(32, Math.round(style.radius)))
      : DEFAULT_CARD_STYLE.radius;

  return {
    format: pickEnum(style.format, CARD_FORMATS, DEFAULT_CARD_STYLE.format),
    theme: pickEnum(style.theme, CARD_THEMES, DEFAULT_CARD_STYLE.theme),
    colorScheme: pickEnum(
      style.colorScheme,
      COLOR_SCHEMES,
      DEFAULT_CARD_STYLE.colorScheme,
    ),
    accentColor: sanitizeHexColor(style.accentColor),
    radius,
    backdrop: pickEnum(style.backdrop, BACKDROPS, DEFAULT_CARD_STYLE.backdrop),
    borderEffect: pickEnum(
      style.borderEffect,
      BORDER_EFFECTS,
      DEFAULT_CARD_STYLE.borderEffect,
    ),
    cursorEffect: pickEnum(
      style.cursorEffect,
      CURSOR_EFFECTS,
      DEFAULT_CARD_STYLE.cursorEffect,
    ),
    showCover:
      typeof style.showCover === "boolean"
        ? style.showCover
        : DEFAULT_CARD_STYLE.showCover,
    showCountdown:
      typeof style.showCountdown === "boolean"
        ? style.showCountdown
        : DEFAULT_CARD_STYLE.showCountdown,
    showNext:
      typeof style.showNext === "boolean"
        ? style.showNext
        : DEFAULT_CARD_STYLE.showNext,
  };
}

function buildCopy(
  translations: Partial<Record<Locale, RawTranslation>>,
): Record<Locale, { tagline: string; description: string | null }> {
  const es = translations.es ??
    translations.en ?? { tagline: "", description: null };
  const en = translations.en ??
    translations.es ?? { tagline: "", description: null };
  return {
    es: { tagline: es.tagline, description: es.description ?? null },
    en: { tagline: en.tagline, description: en.description ?? null },
  };
}

function resolveBrand(
  row: {
    showBrand: boolean;
    brandName: string;
    brandUrl: string;
    brandLogoLightUrl: string | null;
    brandLogoDarkUrl: string | null;
  },
  origin: string,
): BrandPayload | null {
  if (!row.showBrand) {
    return null;
  }
  const safeUrl =
    sanitizePublicUrl(row.brandUrl, origin) ?? "https://crafter.run/";
  const defaultLight = `${origin}/brand/icon-light.svg`;
  const defaultDark = `${origin}/brand/icon-dark.svg`;
  return {
    name: row.brandName,
    url: safeUrl,
    logoLightUrl:
      sanitizePublicUrl(row.brandLogoLightUrl, origin) ?? defaultLight,
    logoDarkUrl: sanitizePublicUrl(row.brandLogoDarkUrl, origin) ?? defaultDark,
  };
}

const LUMA_IMAGES = "https://images.lumacdn.com/";

/** Luma originals weigh up to 4 MB. Its own resizer brings them down to card size. */
export function smallerCover(url: string | null): string | null {
  if (!url?.startsWith(LUMA_IMAGES)) return url;
  const path = url.slice(LUMA_IMAGES.length);
  return path.startsWith("cdn-cgi/")
    ? url
    : `${LUMA_IMAGES}cdn-cgi/image/format=auto,fit=scale-down,quality=80,width=1080/${path}`;
}

export async function getPlacementPayload(
  db: Database,
  key: string,
  origin: string,
  now: Date = new Date(),
): Promise<PlacementPayload | null> {
  if (!isValidPlacementKey(key)) {
    return null;
  }

  const normalizedOrigin = origin.endsWith("/") ? origin.slice(0, -1) : origin;
  const nowIso = now.toISOString();

  // Single SQL round-trip for neon-http (no interactive transactions).
  const launchesJson = sql<RawLaunchRow[]>`coalesce(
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
          l.logo_url,
          coalesce(l.custom_cover_url, l.cover_url) as cover_url,
          l.accent_color,
          l.priority,
          round(extract(epoch from l.launch_at) * 1000)::bigint as launch_at,
          l.teaser_days,
          l.recap_hours,
          coalesce(
            (
              select json_object_agg(
                lt.locale,
                json_build_object('tagline', lt.tagline, 'description', lt.description)
              )
              from launch_translations lt
              where lt.launch_id = l.id
            ),
            '{}'::json
          ) as translations
        from launches l
        where ${visibleForPlacementSql}
          and ${notExpiredLaunchSql(nowIso)}
        order by l.launch_at asc, l.priority desc, l.slug asc
        limit ${MAX_LAUNCHES_PER_RESPONSE}
      ) as row_data
    ),
    '[]'::json
  )`;

  const rows = await db
    .select({
      publicKey: placements.publicKey,
      locale: placements.locale,
      style: placements.style,
      showBrand: placements.showBrand,
      teaserDays: settings.teaserDays,
      liveHours: settings.liveHours,
      recapHours: settings.recapHours,
      rotationMode: settings.rotationMode,
      rotationSeconds: settings.rotationSeconds,
      brandName: settings.brandName,
      brandUrl: settings.brandUrl,
      brandLogoLightUrl: settings.brandLogoLightUrl,
      brandLogoDarkUrl: settings.brandLogoDarkUrl,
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

  const encodedKey = encodeURIComponent(row.publicKey);
  const rawLaunches = Array.isArray(row.launches) ? row.launches : [];

  const launches: LaunchPayload[] = rawLaunches.map((item) => {
    const launchAt = Number(item.launch_at);
    const teaserDays = item.teaser_days ?? row.teaserDays;
    const recapHours = item.recap_hours ?? row.recapHours;
    const teaserAt = launchAt - teaserDays * DAY_MS;
    const liveUntil = launchAt + row.liveHours * HOUR_MS;
    const recapUntil = liveUntil + recapHours * HOUR_MS;

    return {
      id: item.id,
      slug: item.slug,
      name: item.name,
      logoUrl: sanitizePublicUrl(
        absoluteMedia(item.logo_url, normalizedOrigin),
        normalizedOrigin,
      ),
      coverUrl: sanitizePublicUrl(
        smallerCover(absoluteMedia(item.cover_url, normalizedOrigin)),
        normalizedOrigin,
      ),
      accentColor: sanitizeHexColor(item.accent_color),
      priority: item.priority,
      teaserAt,
      launchAt,
      liveUntil,
      recapUntil,
      copy: buildCopy(item.translations ?? {}),
      href: `${normalizedOrigin}/go/${encodedKey}/${encodeURIComponent(item.slug)}`,
    };
  });

  return {
    version: 1,
    key: row.publicKey,
    locale: row.locale ?? "auto",
    style: normalizeStyle(row.style),
    rotation: {
      mode: row.rotationMode,
      intervalMs: row.rotationSeconds * 1000,
    },
    brand: resolveBrand(row, normalizedOrigin),
    launches,
  };
}

export async function handlePlacementRequest(options: {
  db: Database;
  key: string | undefined;
  siteOrigin: string;
  search?: string;
  now?: Date;
  setCache?: (cache: CacheSetterOptions) => void;
  logError?: (message: string, error: unknown) => void;
}): Promise<Response> {
  const {
    db,
    key,
    siteOrigin,
    search = "",
    now = new Date(),
    setCache,
    logError = console.error,
  } = options;

  if (search !== "") {
    return Response.json(
      { error: "Query parameters are not allowed" },
      {
        status: 400,
        headers: { ...PUBLIC_CORS_HEADERS, "Cache-Control": "no-store" },
      },
    );
  }

  if (!isValidPlacementKey(key)) {
    setCache?.({ maxAge: 15, swr: 30, tags: [] });
    return Response.json(
      { error: "Placement not found" },
      { status: 404, headers: PUBLIC_CORS_HEADERS },
    );
  }

  let payload: PlacementPayload | null;
  try {
    payload = await getPlacementPayload(db, key, siteOrigin, now);
  } catch (error) {
    logError("Failed to load placement payload", error);
    return Response.json(
      { error: "Service unavailable" },
      {
        status: 503,
        headers: { ...PUBLIC_CORS_HEADERS, "Cache-Control": "no-store" },
      },
    );
  }

  if (payload === null) {
    setCache?.({ maxAge: 15, swr: 30, tags: [`placement:${key}`] });
    return Response.json(
      { error: "Placement not found" },
      { status: 404, headers: PUBLIC_CORS_HEADERS },
    );
  }

  setCache?.({
    maxAge: 60,
    swr: 300,
    tags: ["launches", `placement:${key}`],
  });

  return Response.json(payload, {
    status: 200,
    headers: PUBLIC_CORS_HEADERS,
  });
}
