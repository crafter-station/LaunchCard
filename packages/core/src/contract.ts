export const LOCALES = ["es", "en"] as const;
export const LAUNCH_PHASES = ["teaser", "live", "recap"] as const;
export const ROTATION_MODES = ["carousel", "time_slots", "priority"] as const;
export const CARD_FORMATS = [
  "vertical",
  "horizontal",
  "bar",
  "floating",
  "agenda",
] as const;
export const CARD_THEMES = [
  "crafter",
  "grain",
  "halftone",
  "mono",
  "bitmap",
  "aurora",
  "glass",
  "blueprint",
  "holo",
  "pixel",
  "andes",
] as const;
export const COLOR_SCHEMES = ["dark", "light", "auto"] as const;
export const BACKDROPS = ["none", "grid", "dots", "noise"] as const;
export const BORDER_EFFECTS = ["hairline", "beam", "gradient"] as const;
export const CURSOR_EFFECTS = ["none", "spotlight", "tilt"] as const;

export const PLACEMENT_KEY_PATTERN = /^[A-Za-z0-9]{16}$/;

export type Locale = (typeof LOCALES)[number];
export type LaunchPhase = (typeof LAUNCH_PHASES)[number];
export type RotationMode = (typeof ROTATION_MODES)[number];
export type CardFormat = (typeof CARD_FORMATS)[number];
export type CardTheme = (typeof CARD_THEMES)[number];
export type ColorScheme = (typeof COLOR_SCHEMES)[number];
export type Backdrop = (typeof BACKDROPS)[number];
export type BorderEffect = (typeof BORDER_EFFECTS)[number];
export type CursorEffect = (typeof CURSOR_EFFECTS)[number];

export interface CardStyle {
  format: CardFormat;
  theme: CardTheme;
  colorScheme: ColorScheme;
  accentColor: string | null;
  radius: number;
  backdrop: Backdrop;
  borderEffect: BorderEffect;
  cursorEffect: CursorEffect;
  showCover: boolean;
  showCountdown: boolean;
  showNext: boolean;
}

export const DEFAULT_CARD_STYLE: CardStyle = {
  format: "vertical",
  theme: "grain",
  colorScheme: "dark",
  accentColor: null,
  radius: 18,
  backdrop: "none",
  borderEffect: "hairline",
  cursorEffect: "tilt",
  showCover: true,
  showCountdown: true,
  showNext: true,
};

/** Every timestamp is epoch milliseconds in UTC. */
export interface LaunchPayload {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  coverUrl: string | null;
  accentColor: string | null;
  priority: number;
  teaserAt: number;
  launchAt: number;
  liveUntil: number;
  recapUntil: number;
  copy: Record<Locale, { tagline: string; description: string | null }>;
  href: string;
}

export interface BrandPayload {
  name: string;
  url: string;
  logoLightUrl: string;
  logoDarkUrl: string;
}

export interface PlacementPayload {
  version: 1;
  key: string;
  locale: Locale | "auto";
  style: CardStyle;
  rotation: { mode: RotationMode; intervalMs: number };
  brand: BrandPayload | null;
  launches: LaunchPayload[];
}

export interface ResolvedLaunch {
  launch: LaunchPayload;
  phase: LaunchPhase;
}

/** `changesAt` is the earliest instant when the selection may change. */
export interface CardSelection {
  current: ResolvedLaunch[];
  next: LaunchPayload | null;
  changesAt: number | null;
}

export interface ImpressionEvent {
  key: string;
  launchId: string;
}
