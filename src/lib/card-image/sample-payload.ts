import { DEFAULT_CARD_STYLE, type PlacementPayload } from "@launch-card/core";

const DAY_MS = 86_400_000;

export function samplePayload(origin: string, now: number): PlacementPayload {
  const launch = (slug: string, name: string, days: number) => {
    const launchAt = now + days * DAY_MS;
    return {
      id: slug,
      slug,
      name,
      logoUrl: null,
      coverUrl: null,
      accentColor: null,
      priority: 0,
      teaserAt: launchAt - 3 * DAY_MS,
      launchAt,
      liveUntil: launchAt + DAY_MS,
      recapUntil: launchAt + 2 * DAY_MS,
      copy: {
        es: { tagline: "Resume textos largos en segundos", description: null },
        en: { tagline: "Summarize long texts in seconds", description: null },
      },
      href: `${origin}/go/SampleCard000000/${slug}`,
    };
  };
  return {
    version: 1,
    key: "SampleCard000000",
    locale: "es",
    style: { ...DEFAULT_CARD_STYLE, theme: "crafter", radius: 0 },
    rotation: { mode: "priority", intervalMs: 8000 },
    brand: {
      name: "Crafter Station",
      url: "https://crafter.run/",
      logoLightUrl: `${origin}/brand/icon-light.svg`,
      logoDarkUrl: `${origin}/brand/icon-dark.svg`,
    },
    launches: [
      launch("distilled", "Distilled", 2),
      launch("openhero", "openhero", 9),
    ],
  };
}
