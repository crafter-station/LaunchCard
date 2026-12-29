import type {
  CardStyle,
  LaunchPayload,
  PlacementPayload,
} from "@launch-card/core";
import {
  productHuntDay,
  productHuntLaunchAt,
} from "@/features/launches/launch-date";

const HOUR_MS = 3_600_000;

export interface PreviewSettings {
  teaserDays: number;
  liveHours: number;
  recapHours: number;
  brandName: string;
}

export interface PreviewLaunch {
  name: string;
  day: string;
  accentColor: string | null;
  taglineEs: string | null;
  taglineEn: string | null;
}

const previewDay = (day: string) =>
  day || productHuntDay(new Date(Date.now() + 72 * HOUR_MS));

export function launchesAfter(launches: PreviewLaunch[], day: string) {
  return launches.filter((launch) => launch.day > previewDay(day)).slice(0, 2);
}

function toPayload(
  launch: PreviewLaunch,
  index: number,
  settings: PreviewSettings,
): LaunchPayload {
  const launchAt = productHuntLaunchAt(previewDay(launch.day)).getTime();
  const liveUntil = launchAt + settings.liveHours * HOUR_MS;
  const spanish = launch.taglineEs || "Aquí irá la frase del producto";
  return {
    id: String(index),
    slug: String(index),
    name: launch.name || "Tu producto",
    logoUrl: null,
    coverUrl: null,
    accentColor: launch.accentColor,
    priority: 0,
    teaserAt: launchAt - settings.teaserDays * 24 * HOUR_MS,
    launchAt,
    liveUntil,
    recapUntil: liveUntil + settings.recapHours * HOUR_MS,
    copy: {
      es: { tagline: spanish, description: null },
      en: { tagline: launch.taglineEn || spanish, description: null },
    },
    href: location.origin,
  };
}

export function buildPreview({
  launches,
  settings,
  style,
  showBrand = true,
}: {
  launches: PreviewLaunch[];
  settings: PreviewSettings;
  style: CardStyle;
  showBrand?: boolean;
}): PlacementPayload {
  return {
    version: 1,
    key: "PreviewOnly00000",
    locale: "auto",
    style,
    rotation: { mode: "priority", intervalMs: 8000 },
    brand: showBrand
      ? {
          name: settings.brandName,
          url: location.origin,
          logoLightUrl: `${location.origin}/brand/icon-light.svg`,
          logoDarkUrl: `${location.origin}/brand/icon-dark.svg`,
        }
      : null,
    launches: launches.map((launch, index) =>
      toPayload(launch, index, settings),
    ),
  };
}
