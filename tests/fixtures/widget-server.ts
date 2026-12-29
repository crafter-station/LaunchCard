import { resolve } from "node:path";
import { DEFAULT_CARD_STYLE, type PlacementPayload } from "@launch-card/core";

const PORT = 4331;
const ORIGIN = `http://localhost:${PORT}`;
const fixturesDir = import.meta.dir;
const repoRoot = resolve(fixturesDir, "../..");
const widgetFile = resolve(repoRoot, "public/v1.js");

const COVER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#18181b"/><text x="160" y="96" fill="#fafafa" font-family="sans-serif" font-size="18" text-anchor="middle">Distilled Cover</text></svg>`;
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect width="36" height="36" rx="8" fill="#27272a"/><circle cx="18" cy="18" r="8" fill="#fafafa"/></svg>`;

function buildPayloads(now: number): Record<string, PlacementPayload> {
  const brand = {
    name: "Crafter Station",
    url: "https://crafter.run",
    logoLightUrl: `${ORIGIN}/brand/icon-light.svg`,
    logoDarkUrl: `${ORIGIN}/brand/icon-dark.svg`,
  };

  const distilledTeaser = {
    id: "launch-distilled",
    slug: "distilled",
    name: "Distilled",
    logoUrl: `${ORIGIN}/assets/logo.svg`,
    coverUrl: `${ORIGIN}/assets/cover.svg`,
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
    href: `${ORIGIN}/go/petdex/distilled`,
  };

  const openheroNext = {
    id: "launch-openhero",
    slug: "openhero",
    name: "openhero",
    logoUrl: `${ORIGIN}/assets/logo.svg`,
    coverUrl: `${ORIGIN}/assets/cover.svg`,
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
    href: `${ORIGIN}/go/petdex/openhero`,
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

  return {
    PetdexVertical01: {
      version: 1,
      key: "PetdexVertical01",
      locale: "auto",
      style: { ...DEFAULT_CARD_STYLE, format: "vertical", colorScheme: "dark" },
      rotation: { mode: "carousel", intervalMs: 8000 },
      brand,
      launches: [distilledTeaser, openheroNext],
    },
    PetdexHorizont02: {
      version: 1,
      key: "PetdexHorizont02",
      locale: "auto",
      style: {
        ...DEFAULT_CARD_STYLE,
        format: "horizontal",
        colorScheme: "light",
      },
      rotation: { mode: "carousel", intervalMs: 8000 },
      brand,
      launches: [distilledLive, openheroNext],
    },
    PetdexBarRecap03: {
      version: 1,
      key: "PetdexBarRecap03",
      locale: "auto",
      style: { ...DEFAULT_CARD_STYLE, format: "bar", colorScheme: "dark" },
      rotation: { mode: "carousel", intervalMs: 8000 },
      brand,
      launches: [distilledRecap, openheroNext],
    },
    PetdexFloating04: {
      version: 1,
      key: "PetdexFloating04",
      locale: "auto",
      style: {
        ...DEFAULT_CARD_STYLE,
        format: "floating",
        colorScheme: "dark",
        showCover: false,
      },
      rotation: { mode: "carousel", intervalMs: 8000 },
      brand,
      launches: [distilledLive, openheroNext],
    },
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

  const server = Bun.serve({
    port: PORT,
    async fetch(req) {
      const url = new URL(req.url);
      const { pathname } = url;

      if (pathname === "/v1.js") {
        return new Response(Bun.file(widgetFile), {
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "no-store",
          },
        });
      }

      if (pathname === "/react-app.js") {
        return new Response(await getReactBundle(), {
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }

      if (pathname === "/assets/cover.svg") {
        return new Response(COVER_SVG, {
          headers: { "content-type": "image/svg+xml" },
        });
      }

      if (pathname === "/assets/logo.svg") {
        return new Response(LOGO_SVG, {
          headers: { "content-type": "image/svg+xml" },
        });
      }

      if (pathname.startsWith("/brand/")) {
        const name = pathname.slice("/brand/".length);
        const file = Bun.file(resolve(repoRoot, "public/brand", name));
        if (await file.exists()) {
          return new Response(file, {
            headers: { "content-type": "image/svg+xml" },
          });
        }
      }

      if (pathname.startsWith("/api/v1/placements/")) {
        const key = decodeURIComponent(
          pathname.slice("/api/v1/placements/".length),
        );
        if (key === "PetdexError50005") {
          return new Response("Internal error", { status: 500 });
        }
        if (key === "PetdexBadJson007") {
          return new Response("{broken json", {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        const payloads = buildPayloads(Date.now());
        const data = payloads[key];
        if (!data) {
          return new Response(JSON.stringify({ error: "Not found" }), {
            status: 404,
            headers: { "content-type": "application/json" },
          });
        }
        return Response.json(data, {
          headers: { "access-control-allow-origin": "*" },
        });
      }

      if (pathname.endsWith(".html")) {
        const file = Bun.file(resolve(fixturesDir, pathname.slice(1)));
        if (await file.exists()) {
          return new Response(file, {
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
      }

      return new Response("Not found", { status: 404 });
    },
  });

  return { server, origin: ORIGIN };
}

if (import.meta.main) {
  const { origin } = await startFixtureServer();
  console.log(`Widget fixture server running at ${origin}`);
}
