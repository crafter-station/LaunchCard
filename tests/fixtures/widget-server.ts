import { resolve } from "node:path";
import {
  type CardStyle,
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
} from "@launch-card/core";

const HOST_PORT = 4331;
const fixturesDir = import.meta.dir;
const repoRoot = resolve(fixturesDir, "../..");
const widgetFile = resolve(repoRoot, "public/v1.js");

const COVER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#18181b"/><stop offset="100%" stop-color="#27272a"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="256" cy="44" r="56" fill="#ff6154" opacity="0.22"/><text x="160" y="96" fill="#fafafa" font-family="sans-serif" font-size="18" font-weight="600" text-anchor="middle">Distilled Cover</text></svg>`;
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect width="36" height="36" rx="8" fill="#27272a"/><circle cx="18" cy="18" r="8" fill="#fafafa"/></svg>`;

function buildPayloads(
  now: number,
  apiOrigin: string,
): Record<string, PlacementPayload> {
  const brand = {
    name: "Crafter Station",
    url: "https://crafter.run",
    logoLightUrl: `${apiOrigin}/brand/icon-light.svg`,
    logoDarkUrl: `${apiOrigin}/brand/icon-dark.svg`,
  };

  const distilledTeaser = {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "distilled",
    name: "Distilled",
    logoUrl: `${apiOrigin}/assets/logo.svg`,
    coverUrl: `${apiOrigin}/assets/cover.svg`,
    accentColor: "#ff6154",
    priority: 10,
    teaserAt: now - 3_600_000,
    launchAt: now + 90_000_000,
    liveUntil: now + 176_400_000,
    recapUntil: now + 262_800_000,
    copy: {
      es: { tagline: "Destila ideas largas en segundos", description: null },
      en: { tagline: "Distill long ideas in seconds", description: null },
    },
    href: `${apiOrigin}/go/petdex/distilled`,
  };

  const openheroNext = {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "openhero",
    name: "openhero",
    logoUrl: `${apiOrigin}/assets/logo.svg`,
    coverUrl: `${apiOrigin}/assets/cover.svg`,
    accentColor: "#38bdf8",
    priority: 5,
    teaserAt: now + 176_400_000,
    launchAt: now + 262_800_000,
    liveUntil: now + 349_200_000,
    recapUntil: now + 435_600_000,
    copy: {
      es: { tagline: "Perfiles open source sin esfuerzo", description: null },
      en: { tagline: "Effortless open source profiles", description: null },
    },
    href: `${apiOrigin}/go/petdex/openhero`,
  };

  const macaUpcoming = {
    id: "33333333-3333-4333-8333-333333333333",
    slug: "maca",
    name: "Maca",
    logoUrl: null,
    coverUrl: null,
    accentColor: "#e8a855",
    priority: 3,
    teaserAt: now + 500_000_000,
    launchAt: now + 604_800_000,
    liveUntil: now + 691_200_000,
    recapUntil: now + 777_600_000,
    copy: {
      es: { tagline: "Automatiza tareas creativas", description: null },
      en: { tagline: "Automate creative workflows", description: null },
    },
    href: `${apiOrigin}/go/petdex/maca`,
  };

  const distilledLive = {
    ...distilledTeaser,
    teaserAt: now - 172_800_000,
    launchAt: now - 3_600_000,
    liveUntil: now + 82_800_000,
    recapUntil: now + 169_200_000,
  };

  const distilledRecap = {
    ...distilledTeaser,
    teaserAt: now - 259_200_000,
    launchAt: now - 90_000_000,
    liveUntil: now - 3_600_000,
    recapUntil: now + 82_800_000,
  };

  const makeTheme = (
    key: string,
    style: Partial<CardStyle>,
    launches: LaunchPayload[] = [distilledLive, openheroNext],
  ): PlacementPayload => ({
    version: 1,
    key,
    locale: "auto",
    style: { ...DEFAULT_CARD_STYLE, ...style },
    rotation: { mode: "carousel", intervalMs: 8000 },
    brand,
    launches,
  });

  return {
    PetdexVertical01: makeTheme(
      "PetdexVertical01",
      { format: "vertical", colorScheme: "dark" },
      [distilledTeaser, openheroNext],
    ),
    PetdexHorizont02: makeTheme("PetdexHorizont02", {
      format: "horizontal",
      colorScheme: "light",
    }),
    PetdexBarRecap03: makeTheme(
      "PetdexBarRecap03",
      { format: "bar", colorScheme: "dark" },
      [distilledRecap, openheroNext],
    ),
    PetdexFloating04: makeTheme("PetdexFloating04", {
      format: "floating",
      colorScheme: "dark",
      showCover: false,
    }),
    PetdexEmptyArr08: {
      version: 1,
      key: "PetdexEmptyArr08",
      locale: "auto",
      style: { ...DEFAULT_CARD_STYLE },
      rotation: { mode: "carousel", intervalMs: 8000 },
      brand: null,
      launches: [],
    },
    PetdexCarousel09: {
      version: 1,
      key: "PetdexCarousel09",
      locale: "auto",
      style: { ...DEFAULT_CARD_STYLE, format: "vertical", colorScheme: "dark" },
      rotation: { mode: "carousel", intervalMs: 2000 },
      brand,
      launches: [
        distilledLive,
        {
          ...openheroNext,
          teaserAt: now - 172_800_000,
          launchAt: now - 3_600_000,
          liveUntil: now + 82_800_000,
          recapUntil: now + 169_200_000,
        },
      ],
    },
    ThemeMonoDark001: makeTheme("ThemeMonoDark001", {
      theme: "mono",
      colorScheme: "dark",
      borderEffect: "hairline",
    }),
    ThemeMonoLight02: makeTheme("ThemeMonoLight02", {
      theme: "mono",
      colorScheme: "light",
      backdrop: "dots",
    }),
    ThemeAuroraDk003: makeTheme("ThemeAuroraDk003", {
      theme: "aurora",
      colorScheme: "dark",
      borderEffect: "gradient",
      accentColor: "#7c3aed",
    }),
    ThemeAuroraLt004: makeTheme("ThemeAuroraLt004", {
      theme: "aurora",
      colorScheme: "light",
      borderEffect: "gradient",
      accentColor: "#2563eb",
    }),
    ThemeGlassDk0005: makeTheme("ThemeGlassDk0005", {
      theme: "glass",
      colorScheme: "dark",
      borderEffect: "beam",
    }),
    ThemeGlassLt0006: makeTheme("ThemeGlassLt0006", {
      theme: "glass",
      colorScheme: "light",
      borderEffect: "hairline",
    }),
    ThemeBlueprDk007: makeTheme("ThemeBlueprDk007", {
      theme: "blueprint",
      colorScheme: "dark",
      accentColor: "#38bdf8",
    }),
    ThemeBlueprLt008: makeTheme("ThemeBlueprLt008", {
      theme: "blueprint",
      colorScheme: "light",
      accentColor: "#0284c7",
    }),
    ThemePixelDk0009: makeTheme("ThemePixelDk0009", {
      theme: "pixel",
      colorScheme: "dark",
      radius: 0,
    }),
    ThemePixelLt0010: makeTheme("ThemePixelLt0010", {
      theme: "pixel",
      colorScheme: "light",
      radius: 0,
    }),
    ThemeAndesDk0011: makeTheme("ThemeAndesDk0011", {
      theme: "andes",
      colorScheme: "dark",
      backdrop: "noise",
      accentColor: "#e8a855",
    }),
    ThemeAndesLt0012: makeTheme("ThemeAndesLt0012", {
      theme: "andes",
      colorScheme: "light",
      backdrop: "dots",
      accentColor: "#c25934",
    }),
    ThemeHoloDk00013: makeTheme("ThemeHoloDk00013", {
      theme: "holo",
      colorScheme: "dark",
      cursorEffect: "tilt",
    }),
    ThemeHoloLt00014: makeTheme("ThemeHoloLt00014", {
      theme: "holo",
      colorScheme: "light",
      cursorEffect: "spotlight",
    }),
    ThemeAgendaDk015: makeTheme(
      "ThemeAgendaDk015",
      {
        format: "agenda",
        theme: "mono",
        colorScheme: "dark",
        backdrop: "grid",
      },
      [distilledLive, openheroNext, macaUpcoming],
    ),
    ThemeAgendaAn016: makeTheme(
      "ThemeAgendaAn016",
      {
        format: "agenda",
        theme: "andes",
        colorScheme: "light",
        borderEffect: "gradient",
        accentColor: "#c25934",
      },
      [distilledLive, openheroNext, macaUpcoming],
    ),
  };
}

let reactBundleCache: string | null = null;

async function getReactBundle(): Promise<string> {
  if (reactBundleCache) return reactBundleCache;
  const built = await Bun.build({
    entrypoints: [resolve(fixturesDir, "react-app.tsx")],
    target: "browser",
    format: "esm",
    minify: true,
  });
  if (!built.success || !built.outputs[0]) {
    throw new Error("Failed to bundle react-app.tsx");
  }
  reactBundleCache = await built.outputs[0].text();
  return reactBundleCache;
}

export async function startFixtureServer() {
  await getReactBundle();
  const receivedEvents: Array<{ key: string; launchId: string }> = [];

  const apiServer = Bun.serve({
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const { pathname } = url;
      const apiOrigin = `http://localhost:${apiServer.port}`;

      if (pathname === "/api/v1/events") {
        const corsHeaders = {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "POST, OPTIONS",
          "access-control-allow-headers": "Content-Type",
          "access-control-max-age": "86400",
          "cache-control": "no-store",
        };
        if (req.method === "OPTIONS") {
          return new Response(null, { status: 204, headers: corsHeaders });
        }
        if (req.method === "POST") {
          const contentType = req.headers.get("content-type") ?? "";
          if (!contentType.toLowerCase().startsWith("application/json")) {
            return new Response(null, { status: 415, headers: corsHeaders });
          }
          try {
            const parsed = (await req.json()) as {
              key?: string;
              launchId?: string;
            };
            if (
              typeof parsed.key === "string" &&
              typeof parsed.launchId === "string"
            ) {
              receivedEvents.push({
                key: parsed.key,
                launchId: parsed.launchId,
              });
            }
          } catch {}
          return new Response(null, { status: 204, headers: corsHeaders });
        }
      }

      if (pathname === "/v1.js") {
        return new Response(Bun.file(widgetFile), {
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "no-store",
          },
        });
      }

      if (pathname === "/assets/cover.svg") {
        return new Response(COVER_SVG, {
          headers: {
            "content-type": "image/svg+xml",
            "access-control-allow-origin": "*",
          },
        });
      }

      if (pathname === "/assets/logo.svg") {
        return new Response(LOGO_SVG, {
          headers: {
            "content-type": "image/svg+xml",
            "access-control-allow-origin": "*",
          },
        });
      }

      if (pathname.startsWith("/brand/")) {
        const name = pathname.slice("/brand/".length);
        const file = Bun.file(resolve(repoRoot, "public/brand", name));
        if (await file.exists()) {
          return new Response(file, {
            headers: {
              "content-type": "image/svg+xml",
              "access-control-allow-origin": "*",
            },
          });
        }
      }

      if (pathname.startsWith("/api/v1/placements/")) {
        const key = decodeURIComponent(
          pathname.slice("/api/v1/placements/".length),
        );
        if (key === "PetdexError50005") {
          return new Response("Internal error", {
            status: 500,
            headers: { "access-control-allow-origin": "*" },
          });
        }
        if (key === "PetdexBadJson007") {
          return new Response("{broken json", {
            status: 200,
            headers: {
              "content-type": "application/json",
              "access-control-allow-origin": "*",
            },
          });
        }
        const payloads = buildPayloads(Date.now(), apiOrigin);
        const data = payloads[key];
        if (!data) {
          return new Response(JSON.stringify({ error: "Not found" }), {
            status: 404,
            headers: {
              "content-type": "application/json",
              "access-control-allow-origin": "*",
            },
          });
        }
        return Response.json(data, {
          headers: { "access-control-allow-origin": "*" },
        });
      }

      return new Response("Not found", {
        status: 404,
        headers: { "access-control-allow-origin": "*" },
      });
    },
  });

  const apiOrigin = `http://localhost:${apiServer.port}`;
  const hostOrigin = `http://localhost:${HOST_PORT}`;

  const hostServer = Bun.serve({
    port: HOST_PORT,
    async fetch(req) {
      const url = new URL(req.url);
      const { pathname } = url;

      if (pathname === "/react-app.js") {
        return new Response(await getReactBundle(), {
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }

      if (pathname.endsWith(".html")) {
        const file = Bun.file(resolve(fixturesDir, pathname.slice(1)));
        if (await file.exists()) {
          const html = (await file.text()).replaceAll(
            'src="/v1.js',
            `src="${apiOrigin}/v1.js`,
          );
          return new Response(html, {
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
      }

      return new Response("Not found", { status: 404 });
    },
  });

  return {
    origin: hostOrigin,
    apiOrigin,
    getReceivedEvents() {
      return [...receivedEvents];
    },
    clearReceivedEvents() {
      receivedEvents.length = 0;
    },
    stop() {
      hostServer.stop(true);
      apiServer.stop(true);
    },
  };
}

if (import.meta.main) {
  const { origin, apiOrigin } = await startFixtureServer();
  console.log(`Host fixtures at ${origin} | Widget & API at ${apiOrigin}`);
}
