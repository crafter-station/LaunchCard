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
  ROTATION_MODES,
} from "@launch-card/core";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_LAUNCHES = 50;

export function validatePlacementKey(
  raw: string | null | undefined,
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return PLACEMENT_KEY_PATTERN.test(trimmed) ? trimmed : null;
}

export function isLocalhostOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function sanitizeUrl(
  raw: string | null | undefined,
  allowLocalhostHttp: boolean,
): string | null {
  if (!raw || typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === "https:") return parsed.href;
    if (
      allowLocalhostHttp &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeColor(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(
  list: readonly T[],
  value: unknown,
): value is T {
  return (
    typeof value === "string" && (list as readonly string[]).includes(value)
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function boundedString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  return value.length <= maxLen ? value : value.slice(0, maxLen);
}

function parseStyle(raw: unknown): CardStyle | null {
  if (!isRecord(raw)) return null;
  const format = isOneOf(CARD_FORMATS, raw.format)
    ? raw.format
    : DEFAULT_CARD_STYLE.format;
  const theme = isOneOf(CARD_THEMES, raw.theme)
    ? raw.theme
    : DEFAULT_CARD_STYLE.theme;
  const colorScheme = isOneOf(COLOR_SCHEMES, raw.colorScheme)
    ? raw.colorScheme
    : DEFAULT_CARD_STYLE.colorScheme;
  const backdrop = isOneOf(BACKDROPS, raw.backdrop)
    ? raw.backdrop
    : DEFAULT_CARD_STYLE.backdrop;
  const borderEffect = isOneOf(BORDER_EFFECTS, raw.borderEffect)
    ? raw.borderEffect
    : DEFAULT_CARD_STYLE.borderEffect;
  const cursorEffect = isOneOf(CURSOR_EFFECTS, raw.cursorEffect)
    ? raw.cursorEffect
    : DEFAULT_CARD_STYLE.cursorEffect;
  const radius = isFiniteNumber(raw.radius)
    ? Math.max(0, Math.min(32, raw.radius))
    : DEFAULT_CARD_STYLE.radius;

  return {
    format,
    theme,
    colorScheme,
    accentColor:
      typeof raw.accentColor === "string"
        ? sanitizeColor(raw.accentColor)
        : null,
    radius,
    backdrop,
    borderEffect,
    cursorEffect,
    showCover:
      typeof raw.showCover === "boolean"
        ? raw.showCover
        : DEFAULT_CARD_STYLE.showCover,
    showCountdown:
      typeof raw.showCountdown === "boolean"
        ? raw.showCountdown
        : DEFAULT_CARD_STYLE.showCountdown,
    showNext:
      typeof raw.showNext === "boolean"
        ? raw.showNext
        : DEFAULT_CARD_STYLE.showNext,
  };
}

function parseBrand(raw: unknown): BrandPayload | null {
  if (raw === null || raw === undefined) return null;
  if (!isRecord(raw)) return null;
  const name = boundedString(raw.name, 80);
  if (
    !name ||
    typeof raw.url !== "string" ||
    typeof raw.logoLightUrl !== "string" ||
    typeof raw.logoDarkUrl !== "string"
  ) {
    return null;
  }
  return {
    name,
    url: raw.url,
    logoLightUrl: raw.logoLightUrl,
    logoDarkUrl: raw.logoDarkUrl,
  };
}

function parseCopyEntry(
  raw: unknown,
): { tagline: string; description: string | null } | null {
  if (!isRecord(raw)) return null;
  const tagline = boundedString(raw.tagline, 240);
  if (tagline === null) return null;
  const description = boundedString(raw.description, 500);
  return { tagline, description };
}

function parseLaunch(raw: unknown): LaunchPayload | null {
  if (!isRecord(raw)) return null;
  const id = boundedString(raw.id, 64);
  const slug = boundedString(raw.slug, 80);
  const name = boundedString(raw.name, 120);
  if (
    !id ||
    !slug ||
    !name ||
    typeof raw.href !== "string" ||
    !isFiniteNumber(raw.priority) ||
    !isFiniteNumber(raw.teaserAt) ||
    !isFiniteNumber(raw.launchAt) ||
    !isFiniteNumber(raw.liveUntil) ||
    !isFiniteNumber(raw.recapUntil) ||
    !isRecord(raw.copy)
  ) {
    return null;
  }

  const es = parseCopyEntry(raw.copy.es);
  const en = parseCopyEntry(raw.copy.en);
  if (!es || !en) return null;

  return {
    id,
    slug,
    name,
    logoUrl: typeof raw.logoUrl === "string" ? raw.logoUrl : null,
    coverUrl: typeof raw.coverUrl === "string" ? raw.coverUrl : null,
    accentColor:
      typeof raw.accentColor === "string"
        ? sanitizeColor(raw.accentColor)
        : null,
    priority: raw.priority,
    teaserAt: raw.teaserAt,
    launchAt: raw.launchAt,
    liveUntil: raw.liveUntil,
    recapUntil: raw.recapUntil,
    copy: { es, en },
    href: raw.href,
  };
}

export function validatePayload(raw: unknown): PlacementPayload | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  const key = validatePlacementKey(
    typeof raw.key === "string" ? raw.key : null,
  );
  if (!key) return null;

  const locale: Locale | "auto" =
    raw.locale === "es" || raw.locale === "en" || raw.locale === "auto"
      ? raw.locale
      : "auto";

  const style = parseStyle(raw.style);
  if (!style) return null;

  if (
    !isRecord(raw.rotation) ||
    !isOneOf(ROTATION_MODES, raw.rotation.mode) ||
    !isFiniteNumber(raw.rotation.intervalMs)
  ) {
    return null;
  }

  if (!Array.isArray(raw.launches)) return null;
  const launches: LaunchPayload[] = [];
  const limit = Math.min(raw.launches.length, MAX_LAUNCHES);
  for (let i = 0; i < limit; i += 1) {
    const parsed = parseLaunch(raw.launches[i]);
    if (parsed) launches.push(parsed);
  }

  return {
    version: 1,
    key,
    locale,
    style,
    rotation: {
      mode: raw.rotation.mode,
      intervalMs: Math.max(1000, raw.rotation.intervalMs),
    },
    brand: parseBrand(raw.brand),
    launches,
  };
}
