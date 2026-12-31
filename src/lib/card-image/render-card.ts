import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  announcedFirst,
  CARD_THEMES,
  type CardFormat,
  type CardTheme,
  LOCALES,
  type Locale,
  type PlacementPayload,
  selectCards,
} from "@launch-card/core";
import { MARBLE_IMAGE } from "@launch-card/widget/art";
import { createElement } from "react";
import { type ImageSource, render } from "takumi-js";
import { z } from "zod";
import { BACKGROUND_IDS, backgroundUrl } from "@/features/media/backgrounds";
import { readImage } from "@/features/media/media";
import { MEDIA_PATH } from "@/features/media/media-path";
import {
  type CacheSetterOptions,
  getPlacementPayload,
  isValidPlacementKey,
} from "@/features/public-api/get-placement-payload";
import type { Database } from "@/lib/db/client";
import { cardImageCss, cardMarkup } from "./card-markup";
import { EmptyCard } from "./empty-card";
import { type FetchLike, fetchSafeImage } from "./safe-image";

// The Vercel adapter ships these files with the function (see astro.config.ts).
const CRAFTER_FONTS = [
  { name: "Crafter Sans", weight: 500, file: "crafter-sans-500" },
  { name: "Crafter Sans Text", weight: 400, file: "crafter-sans-text-400" },
  { name: "Crafter Sans Text", weight: 600, file: "crafter-sans-text-600" },
].map(({ name, weight, file }) => ({
  key: file,
  name,
  weight,
  data: () => readPublic(`fonts/${file}.woff2`),
}));

const readPublic = (path: string) =>
  readFile(join(process.cwd(), "public", path));

const SYSTEM_FONTS = [
  { name: "Geist", file: "geist" },
  { name: "Geist Mono", file: "geist-mono" },
].map(({ name, file }) => ({
  key: file,
  name,
  data: () => readPublic(`fonts/${file}.woff2`),
}));

/** Widths of the card in CSS pixels. The image has twice as many to stay sharp. */
const CARD_WIDTHS: Record<CardFormat, number> = {
  vertical: 360,
  floating: 360,
  agenda: 400,
  horizontal: 640,
  bar: 760,
};
const PIXEL_RATIO = 2;
const BRAND_ICONS = ["/brand/icon-light.svg", "/brand/icon-dark.svg"];

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const PNG_HEADERS: Record<string, string> = {
  "Content-Type": "image/png",
  "X-Content-Type-Options": "nosniff",
};

const cardQuery = z.strictObject({
  lang: z.enum(LOCALES).optional(),
  phase: z.literal("teaser").optional(),
  theme: z.enum(CARD_THEMES).optional(),
  cover: z.enum(BACKGROUND_IDS).optional(),
});

export function parseCardQuery(searchParams: URLSearchParams) {
  const entries = [...searchParams];
  const values = Object.fromEntries(entries);
  // A repeated parameter is ambiguous and would only multiply the cached copies.
  if (Object.keys(values).length !== entries.length) return null;
  return cardQuery.safeParse(values).data ?? null;
}

/** Shows a theme with its own art, whatever the card has configured. */
function withTheme(payload: PlacementPayload, theme: CardTheme) {
  return {
    ...payload,
    style: {
      ...payload.style,
      theme,
      format: "vertical" as const,
      showCover: false,
    },
  };
}

/** Shows one of the suggested covers, whatever the product has. */
function withCover(
  payload: PlacementPayload,
  coverUrl: string,
): PlacementPayload {
  return {
    ...payload,
    style: { ...payload.style, format: "vertical", showCover: true },
    launches: payload.launches.map((launch) => ({ ...launch, coverUrl })),
  };
}

function resolveCardLocale(
  requested: Locale | undefined,
  payloadLocale: PlacementPayload["locale"],
): Locale {
  if (requested !== undefined) {
    return requested;
  }
  if (payloadLocale !== "auto") {
    return payloadLocale;
  }
  return "en";
}

export async function renderPlacementCardPng(options: {
  payload: PlacementPayload;
  siteOrigin: string;
  locale: Locale;
  now?: Date;
  fetchImpl?: FetchLike | undefined;
}): Promise<Uint8Array> {
  const { payload, siteOrigin, locale, now = new Date(), fetchImpl } = options;
  const nowMs = now.getTime();

  // PNG cannot animate a carousel, so it uses hourly turns when carousel is active.
  const effectivePayload: PlacementPayload =
    payload.rotation.mode === "carousel"
      ? {
          ...payload,
          rotation: { ...payload.rotation, mode: "time_slots" },
        }
      : payload;

  const selection = selectCards(effectivePayload, nowMs);
  const active = selection.current[0] ?? null;
  const displayLaunch = active?.launch ?? selection.next ?? null;
  const displayPhase =
    active?.phase ?? (selection.next !== null ? "teaser" : null);

  const sources: ImageSource[] = [];
  const load = async (url: string | null) => {
    const icon = BRAND_ICONS.find((path) => url === `${siteOrigin}${path}`);
    const data = icon
      ? await readPublic(icon)
      : await fetchSafeImage(url, siteOrigin, { fetchImpl });
    if (url === null || data === null) return null;
    if (!sources.some(({ src }) => src === url))
      sources.push({ src: url, data });
    return url;
  };

  let markup: string | null = null;
  if (displayLaunch !== null && displayPhase !== null) {
    const { style, brand } = payload;
    const drawn =
      style.format === "agenda" ? effectivePayload.launches : [displayLaunch];
    // Images that cannot be loaded are removed so the card draws its fallback.
    const loaded = new Map(
      await Promise.all(
        drawn.map(async (launch) => {
          const [logoUrl, coverUrl] = await Promise.all([
            load(launch.logoUrl),
            style.showCover ? load(launch.coverUrl) : null,
          ]);
          return [launch.id, { ...launch, logoUrl, coverUrl }] as const;
        }),
      ),
    );
    if (brand) {
      await Promise.all([load(brand.logoLightUrl), load(brand.logoDarkUrl)]);
    }
    markup = cardMarkup({
      payload: {
        ...effectivePayload,
        launches: effectivePayload.launches.map(
          (launch) => loaded.get(launch.id) ?? launch,
        ),
      },
      resolved: {
        launch: loaded.get(displayLaunch.id) ?? displayLaunch,
        phase: displayPhase,
      },
      locale,
      now: nowMs,
      allowLocalhostHttp: siteOrigin.startsWith("http://localhost"),
    });
    if (markup !== null && style.theme === "marble") {
      const marble = await readPublic(MARBLE_IMAGE);
      markup = markup.replaceAll(
        new URL(MARBLE_IMAGE, displayLaunch.href).href,
        `data:image/webp;base64,${marble.toString("base64")}`,
      );
    }
  }

  // Disable Takumi's own network fetching and emoji CDN lookups so every
  // external asset goes exclusively through fetchSafeImage.
  const png = await render(
    markup ??
      createElement(EmptyCard, {
        style: payload.style,
        brand: payload.brand,
        locale,
      }),
    {
      width: CARD_WIDTHS[payload.style.format] * PIXEL_RATIO,
      devicePixelRatio: PIXEL_RATIO,
      format: "png",
      emoji: false,
      ...(markup !== null && { css: cardImageCss }),
      fonts: payload.style.theme === "crafter" ? CRAFTER_FONTS : SYSTEM_FONTS,
      images: {
        sources,
        allowUrl: () => false,
        throwOnError: false,
      },
    },
  );

  return new Uint8Array(png);
}

/** Stored images come straight from the database instead of a request to this same site. */
function withStoredMedia(
  db: Database,
  siteOrigin: string,
  fetchImpl: FetchLike = fetch,
): FetchLike {
  return async (input, init) => {
    const url = new URL(String(input));
    const id = url.pathname.match(MEDIA_PATH)?.[1];
    if (url.origin !== siteOrigin || !id) return fetchImpl(input, init);
    const data = await readImage(db, id);
    return data
      ? new Response(new Uint8Array(data), {
          headers: { "Content-Type": "image/webp" },
        })
      : new Response(null, { status: 404 });
  };
}

export async function handleCardImageRequest(options: {
  db: Database;
  key: string | undefined;
  searchParams: URLSearchParams;
  siteOrigin: string;
  now?: Date;
  fetchImpl?: FetchLike | undefined;
  setCache?: (cache: CacheSetterOptions) => void;
  logError?: (message: string, error: unknown) => void;
}): Promise<Response> {
  const {
    db,
    key,
    searchParams,
    siteOrigin,
    now = new Date(),
    fetchImpl,
    setCache,
    logError = console.error,
  } = options;

  const parsedQuery = parseCardQuery(searchParams);
  if (parsedQuery === null) {
    return new Response("Invalid query parameters", {
      status: 400,
      headers: NO_STORE_HEADERS,
    });
  }

  if (!isValidPlacementKey(key)) {
    setCache?.({ maxAge: 15, swr: 30, tags: [] });
    return new Response("Not found", {
      status: 404,
      headers: NO_STORE_HEADERS,
    });
  }

  let payload: PlacementPayload | null;
  try {
    payload = await getPlacementPayload(db, key, siteOrigin, now);
  } catch (error) {
    logError("Failed to load placement for card image", error);
    return new Response("Service unavailable", {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }

  if (payload === null) {
    setCache?.({ maxAge: 15, swr: 30, tags: [`placement:${key}`] });
    return new Response("Not found", {
      status: 404,
      headers: NO_STORE_HEADERS,
    });
  }

  const locale = resolveCardLocale(parsedQuery.lang, payload.locale);

  let pngBytes: Uint8Array;
  try {
    if (parsedQuery.phase) payload = announcedFirst(payload, now.getTime());
    if (parsedQuery.theme) payload = withTheme(payload, parsedQuery.theme);
    if (parsedQuery.cover) {
      const path = backgroundUrl(parsedQuery.cover);
      payload = withCover(payload, new URL(path, siteOrigin).href);
    }
    pngBytes = await renderPlacementCardPng({
      payload,
      siteOrigin,
      locale,
      now,
      fetchImpl: withStoredMedia(db, siteOrigin, fetchImpl),
    });
  } catch (error) {
    logError("Failed to render card PNG", error);
    return new Response("Service unavailable", {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }

  setCache?.({
    maxAge: 60,
    swr: 60,
    tags: ["launches", `placement:${key}`],
  });

  return new Response(new Uint8Array(pngBytes), {
    status: 200,
    headers: PNG_HEADERS,
  });
}
