import type {
  BorderEffect,
  CardTheme,
  CursorEffect,
  LaunchPhase,
} from "@launch-card/core";

export type ActiveAnimation = "none" | "cursor" | "beam" | "ripple" | "live";

export interface ThemePalette {
  bg: string;
  surface: string;
  fg: string;
  muted: string;
  border: string;
  ctaBg: string;
  ctaFg: string;
  badgeBg: string;
}

export const THEME_PALETTES: Record<
  CardTheme,
  Record<"dark" | "light", ThemePalette>
> = {
  crafter: {
    dark: {
      bg: "#191b17",
      surface: "#22251f",
      fg: "#f3f3e9",
      muted: "#b3b7a8",
      border: "#41443a",
      ctaBg: "#f4d56d",
      ctaFg: "#20221d",
      badgeBg: "#22251f",
    },
    light: {
      bg: "#f7f7f2",
      surface: "#efefe8",
      fg: "#20221d",
      muted: "#60635a",
      border: "#cfd1c8",
      ctaBg: "#f4d56d",
      ctaFg: "#20221d",
      badgeBg: "#efefe8",
    },
  },
  grain: {
    dark: {
      bg: "#050505",
      surface: "#121212",
      fg: "#fafafa",
      muted: "#b4b4b4",
      border: "#2b2b2b",
      ctaBg: "#fafafa",
      ctaFg: "#050505",
      badgeBg: "#121212",
    },
    light: {
      bg: "#fbfbfa",
      surface: "#f0f0ee",
      fg: "#0a0a0a",
      muted: "#4d4d4d",
      border: "#d6d6d3",
      ctaBg: "#0a0a0a",
      ctaFg: "#fbfbfa",
      badgeBg: "#f0f0ee",
    },
  },
  halftone: {
    dark: {
      bg: "#050505",
      surface: "#121212",
      fg: "#fafafa",
      muted: "#b4b4b4",
      border: "#2b2b2b",
      ctaBg: "#fafafa",
      ctaFg: "#050505",
      badgeBg: "#121212",
    },
    light: {
      bg: "#fbfbfa",
      surface: "#f0f0ee",
      fg: "#0a0a0a",
      muted: "#4d4d4d",
      border: "#d6d6d3",
      ctaBg: "#0a0a0a",
      ctaFg: "#fbfbfa",
      badgeBg: "#f0f0ee",
    },
  },
  bitmap: {
    dark: {
      bg: "#050505",
      surface: "#121212",
      fg: "#fafafa",
      muted: "#b4b4b4",
      border: "#2b2b2b",
      ctaBg: "#fafafa",
      ctaFg: "#050505",
      badgeBg: "#121212",
    },
    light: {
      bg: "#fbfbfa",
      surface: "#f0f0ee",
      fg: "#0a0a0a",
      muted: "#4d4d4d",
      border: "#d6d6d3",
      ctaBg: "#0a0a0a",
      ctaFg: "#fbfbfa",
      badgeBg: "#f0f0ee",
    },
  },
  dither: {
    dark: {
      bg: "#09090b",
      surface: "#161619",
      fg: "#fafafa",
      muted: "#b4b4bc",
      border: "#34343a",
      ctaBg: "#fafafa",
      ctaFg: "#09090b",
      badgeBg: "#18181c",
    },
    light: {
      bg: "#f5f5f4",
      surface: "#e7e7e5",
      fg: "#0a0a0c",
      muted: "#4b4b50",
      border: "#c8c8cc",
      ctaBg: "#0a0a0c",
      ctaFg: "#f5f5f4",
      badgeBg: "#e7e7e5",
    },
  },
  mono: {
    dark: {
      bg: "#0a0a0a",
      surface: "#141414",
      fg: "#fafafa",
      muted: "#a1a1aa",
      border: "#262626",
      ctaBg: "#fafafa",
      ctaFg: "#09090b",
      badgeBg: "#171717",
    },
    light: {
      bg: "#ffffff",
      surface: "#f4f4f5",
      fg: "#09090b",
      muted: "#52525b",
      border: "#e4e4e7",
      ctaBg: "#09090b",
      ctaFg: "#ffffff",
      badgeBg: "#f4f4f5",
    },
  },
  marble: {
    dark: {
      bg: "#070707",
      surface: "#141414",
      fg: "#fafafa",
      muted: "#b4b4b4",
      border: "#2b2b2b",
      ctaBg: "#ffd60a",
      ctaFg: "#070707",
      badgeBg: "#141414",
    },
    light: {
      bg: "#f6f5f1",
      surface: "#ebeae4",
      fg: "#0a0a0a",
      muted: "#4d4d4a",
      border: "#d3d1c8",
      ctaBg: "#0a0a0a",
      ctaFg: "#f6f5f1",
      badgeBg: "#ebeae4",
    },
  },
  liftoff: {
    dark: {
      bg: "#0b0b10",
      surface: "#15151d",
      fg: "#f7f6f3",
      muted: "#b4b4c1",
      border: "#2a2a36",
      ctaBg: "#f7f6f3",
      ctaFg: "#0b0b10",
      badgeBg: "#15151d",
    },
    light: {
      bg: "#f8f7f4",
      surface: "#edecea",
      fg: "#12121a",
      muted: "#51515e",
      border: "#d6d5d2",
      ctaBg: "#12121a",
      ctaFg: "#f8f7f4",
      badgeBg: "#edecea",
    },
  },
  pixel: {
    dark: {
      bg: "#111116",
      surface: "#1c1c24",
      fg: "#f4f4f0",
      muted: "#b2b2be",
      border: "#e4e4e7",
      ctaBg: "#facc15",
      ctaFg: "#111116",
      badgeBg: "#1f1f29",
    },
    light: {
      bg: "#fdfcf7",
      surface: "#f1efe4",
      fg: "#141413",
      muted: "#4b4b44",
      border: "#141413",
      ctaBg: "#141413",
      ctaFg: "#fdfcf7",
      badgeBg: "#efece0",
    },
  },
  andes: {
    dark: {
      bg: "#120f0d",
      surface: "#1d1714",
      fg: "#faf5ee",
      muted: "#c7b8a8",
      border: "#3d2e24",
      ctaBg: "#e8a855",
      ctaFg: "#120f0d",
      badgeBg: "#221a15",
    },
    light: {
      bg: "#fbf7f0",
      surface: "#f2e8da",
      fg: "#1c1410",
      muted: "#5c4637",
      border: "#c8ae92",
      ctaBg: "#7c2d12",
      ctaFg: "#fbf7f0",
      badgeBg: "#f2e8da",
    },
  },
  holo: {
    dark: {
      bg: "#0b0b10",
      surface: "#151520",
      fg: "#fafafa",
      muted: "#b0b3c6",
      border: "#2c2d42",
      ctaBg: "#fafafa",
      ctaFg: "#0b0b10",
      badgeBg: "#181826",
    },
    light: {
      bg: "#fafafa",
      surface: "#f1f2f7",
      fg: "#0f101a",
      muted: "#4b4d63",
      border: "#cfd2e2",
      ctaBg: "#0f101a",
      ctaFg: "#fafafa",
      badgeBg: "#f1f2f7",
    },
  },
};

export function resolveActiveAnimation(params: {
  theme: CardTheme;
  borderEffect: BorderEffect;
  cursorEffect: CursorEffect;
  phase: LaunchPhase | null;
  reducedMotion: boolean;
  visible: boolean;
}): ActiveAnimation {
  if (params.reducedMotion || !params.visible) return "none";
  if (params.cursorEffect !== "none" || params.theme === "holo") {
    return "cursor";
  }
  if (params.borderEffect === "beam") return "beam";
  if (params.theme === "dither") return "ripple";
  if (params.phase === "live") return "live";
  return "none";
}

export function computePointerVars(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
): { nx: number; ny: number; rx: number; ry: number } {
  const w = rect.width || 1;
  const h = rect.height || 1;
  const nx = Math.max(0, Math.min(1, (clientX - rect.left) / w));
  const ny = Math.max(0, Math.min(1, (clientY - rect.top) / h));
  const rx = Number(((0.5 - ny) * 6).toFixed(2));
  const ry = Number(((nx - 0.5) * 6).toFixed(2));
  return { nx, ny, rx, ry };
}
