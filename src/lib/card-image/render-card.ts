import {
  LOCALES,
  type Locale,
  type PlacementPayload,
  selectCards,
} from "@launch-card/core";
import { createElement } from "react";
import { type ImageSource, render } from "takumi-js";
import {
  type CacheSetterOptions,
  getPlacementPayload,
  isValidPlacementKey,
} from "@/features/public-api/get-placement-payload";
import type { Database } from "@/lib/db/client";
import { LaunchCardImage } from "./launch-card";
import { type FetchLike, fetchSafeImage } from "./safe-image";

export const CARD_IMAGE_WIDTH = 840;
export const CARD_IMAGE_HEIGHT = 440;

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const PNG_HEADERS: Record<string, string> = {
  "Content-Type": "image/png",
  "X-Content-Type-Options": "nosniff",
};

export function parseCardQuery(
  searchParams: URLSearchParams,
): { lang: Locale | null } | null {
  let lang: Locale | null = null;
  let seenLang = false;

  for (const [key, value] of searchParams.entries()) {
    if (key !== "lang" || seenLang) {
      return null;
    }
    if (!(LOCALES as readonly string[]).includes(value)) {
      return null;
    }
    lang = value as Locale;
    seenLang = true;
  }

  return { lang };
}

function resolveCardLocale(
  requested: Locale | null,
  payloadLocale: PlacementPayload["locale"],
): Locale {
  if (requested !== null) {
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
  const displayNext = active !== null ? selection.next : null;

  const [logoBytes, coverBytes] =
    displayLaunch !== null
      ? await Promise.all([
          fetchSafeImage(displayLaunch.logoUrl, siteOrigin, { fetchImpl }),
          payload.style.showCover
            ? fetchSafeImage(displayLaunch.coverUrl, siteOrigin, { fetchImpl })
            : Promise.resolve(null),
        ])
      : [null, null];

  const sources: ImageSource[] = [];
  let logoSrc: string | null = null;
  let coverSrc: string | null = null;

  if (logoBytes !== null) {
    logoSrc = "launch-logo";
    sources.push({ src: logoSrc, data: logoBytes });
  }
  if (coverBytes !== null) {
    coverSrc = "launch-cover";
    sources.push({ src: coverSrc, data: coverBytes });
  }

  const element = createElement(LaunchCardImage, {
    launch: displayLaunch,
    phase: displayPhase,
    next: displayNext,
    style: payload.style,
    brand: payload.brand,
    locale,
    nowMs,
    logoSrc,
    coverSrc,
  });

  // Disable Takumi's own network fetching and emoji CDN lookups so every
  // external asset goes exclusively through fetchSafeImage.
  const png = await render(element, {
    width: CARD_IMAGE_WIDTH,
    height: CARD_IMAGE_HEIGHT,
    format: "png",
    emoji: false,
    images: {
      sources,
      allowUrl: () => false,
      throwOnError: false,
    },
  });

  return new Uint8Array(png);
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
    pngBytes = await renderPlacementCardPng({
      payload,
      siteOrigin,
      locale,
      now,
      fetchImpl,
    });
  } catch (error) {
    logError("Failed to render card PNG", error);
    return new Response("Service unavailable", {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }

  setCache?.({
    maxAge: 300,
    swr: 600,
    tags: ["launches", `placement:${key}`],
  });

  return new Response(new Uint8Array(pngBytes), {
    status: 200,
    headers: PNG_HEADERS,
  });
}
