import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  LOCALES,
  type Locale,
  type PlacementPayload,
  selectCards,
} from "@launch-card/core";
import {
  createArt,
  createProductHuntLogo,
  createSeal,
  MARBLE_IMAGE,
  resolveAccent,
  toSvgText,
} from "@launch-card/widget/art";
import { formatDayMonth } from "@launch-card/widget/messages";
import { createElement } from "react";
import { type ImageSource, render } from "takumi-js";
import { readImage } from "@/features/media/media";
import { MEDIA_PATH } from "@/features/media/media-path";
import {
  type CacheSetterOptions,
  getPlacementPayload,
  isValidPlacementKey,
} from "@/features/public-api/get-placement-payload";
import type { Database } from "@/lib/db/client";
import { LaunchCardImage } from "./launch-card";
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
  data: () => readFile(join(process.cwd(), "public/fonts", `${file}.woff2`)),
}));

async function readMarble() {
  const image = await readFile(join(process.cwd(), "public", MARBLE_IMAGE));
  return `data:image/webp;base64,${image.toString("base64")}`;
}

export const CARD_IMAGE_WIDTH = 840;
export const CARD_IMAGE_HEIGHT = 680;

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

  let artSrc: string | null = null;
  let sealSrc: string | null = null;
  if (displayLaunch !== null && displayPhase !== null) {
    const { theme, accentColor } = payload.style;
    const light = payload.style.colorScheme === "light";
    const accent = resolveAccent(
      theme,
      accentColor ?? displayLaunch.accentColor,
      light,
    );
    const encoder = new TextEncoder();
    const { day, month } = formatDayMonth(locale, displayLaunch.launchAt);
    for (const [src, color] of [
      ["ph-badge", "#ff6154"],
      ["ph-cta", accent],
    ] as const) {
      sources.push({
        src,
        data: encoder.encode(toSvgText(createProductHuntLogo(color))),
      });
    }
    artSrc = "launch-art";
    sealSrc = "launch-seal";
    sources.push(
      {
        src: artSrc,
        data: encoder.encode(
          toSvgText(
            createArt({
              theme,
              accent,
              seed: displayLaunch.slug,
              phase: displayPhase,
              light,
              ...(theme === "marble" && { image: await readMarble() }),
            }),
          ),
        ),
      },
      {
        src: sealSrc,
        data: encoder.encode(
          toSvgText(
            displayPhase === "live"
              ? createSeal(accent, "LIVE", "")
              : createSeal(accent, day, month),
          ),
        ),
      },
    );
  }

  const element = createElement(LaunchCardImage, {
    launch: displayLaunch,
    phase: displayPhase,
    style: payload.style,
    brand: payload.brand,
    locale,
    nowMs,
    logoSrc,
    coverSrc,
    artSrc,
    sealSrc,
  });

  // Disable Takumi's own network fetching and emoji CDN lookups so every
  // external asset goes exclusively through fetchSafeImage.
  const png = await render(element, {
    width: CARD_IMAGE_WIDTH,
    height: CARD_IMAGE_HEIGHT,
    format: "png",
    emoji: false,
    ...(payload.style.theme === "crafter" && { fonts: CRAFTER_FONTS }),
    images: {
      sources,
      allowUrl: () => false,
      throwOnError: false,
    },
  });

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
    maxAge: 300,
    swr: 600,
    tags: ["launches", `placement:${key}`],
  });

  return new Response(new Uint8Array(pngBytes), {
    status: 200,
    headers: PNG_HEADERS,
  });
}
