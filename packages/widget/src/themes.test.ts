import { describe, expect, test } from "bun:test";
import { CARD_THEMES } from "@launch-card/core";
import {
  computePointerVars,
  resolveActiveAnimation,
  THEME_PALETTES,
} from "./themes";

function hexToLinearChannel(hex: string): number {
  const v = Number.parseInt(hex, 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = hexToLinearChannel(clean.slice(0, 2));
  const g = hexToLinearChannel(clean.slice(2, 4));
  const b = hexToLinearChannel(clean.slice(4, 6));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function mixSrgb(fgHex: string, bgHex: string, fgWeight: number): string {
  const [fr, fg, fb] = parseHexRgb(fgHex);
  const [br, bg, bb] = parseHexRgb(bgHex);
  const w = fgWeight;
  return toHex(
    fr * w + br * (1 - w),
    fg * w + bg * (1 - w),
    fb * w + bb * (1 - w),
  );
}

describe("theme contrast AA compliance", () => {
  test("every theme meets >= 4.5:1 contrast in both dark and light schemes", () => {
    for (const theme of CARD_THEMES) {
      for (const scheme of ["dark", "light"] as const) {
        const p = THEME_PALETTES[theme][scheme];
        expect(contrastRatio(p.fg, p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.muted, p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.fg, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.fg, p.badgeBg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.ctaFg, p.ctaBg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("monogram initial (.lc-mono / .lc-ag-mono) meets >= 4.5:1 contrast in all 7 themes (dark & light) with extreme accents", () => {
    const extremeAccents = ["#ffffff", "#000000", "#ffc107", null] as const;
    for (const theme of CARD_THEMES) {
      for (const scheme of ["dark", "light"] as const) {
        const p = THEME_PALETTES[theme][scheme];
        for (const accent of extremeAccents) {
          const mixedBg = mixSrgb(accent ?? p.surface, p.bg, 0.28);
          expect(contrastRatio(p.fg, mixedBg)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe("single-animation guard and pointer math", () => {
  test("enforces at most one animated effect and disables on reduced motion or offscreen", () => {
    expect(
      resolveActiveAnimation({
        theme: "mono",
        borderEffect: "beam",
        cursorEffect: "tilt",
        phase: "live",
        reducedMotion: false,
        visible: true,
      }),
    ).toBe("cursor");

    expect(
      resolveActiveAnimation({
        theme: "holo",
        borderEffect: "beam",
        cursorEffect: "none",
        phase: "live",
        reducedMotion: false,
        visible: true,
      }),
    ).toBe("cursor");

    expect(
      resolveActiveAnimation({
        theme: "mono",
        borderEffect: "beam",
        cursorEffect: "none",
        phase: "live",
        reducedMotion: false,
        visible: true,
      }),
    ).toBe("beam");

    expect(
      resolveActiveAnimation({
        theme: "dither",
        borderEffect: "hairline",
        cursorEffect: "none",
        phase: "teaser",
        reducedMotion: false,
        visible: true,
      }),
    ).toBe("ripple");

    expect(
      resolveActiveAnimation({
        theme: "dither",
        borderEffect: "hairline",
        cursorEffect: "none",
        phase: "live",
        reducedMotion: true,
        visible: true,
      }),
    ).toBe("none");

    expect(
      resolveActiveAnimation({
        theme: "mono",
        borderEffect: "hairline",
        cursorEffect: "none",
        phase: "live",
        reducedMotion: false,
        visible: true,
      }),
    ).toBe("live");

    expect(
      resolveActiveAnimation({
        theme: "holo",
        borderEffect: "beam",
        cursorEffect: "tilt",
        phase: "live",
        reducedMotion: true,
        visible: true,
      }),
    ).toBe("none");

    expect(
      resolveActiveAnimation({
        theme: "holo",
        borderEffect: "beam",
        cursorEffect: "tilt",
        phase: "live",
        reducedMotion: false,
        visible: false,
      }),
    ).toBe("none");
  });

  test("clamps pointer ratios and tilt angles cleanly", () => {
    const center = computePointerVars(150, 100, {
      left: 100,
      top: 50,
      width: 100,
      height: 100,
    });
    expect(center).toEqual({ nx: 0.5, ny: 0.5, rx: 0, ry: 0 });

    const edge = computePointerVars(500, -100, {
      left: 100,
      top: 50,
      width: 100,
      height: 100,
    });
    expect(edge).toEqual({ nx: 1, ny: 0, rx: 3, ry: 3 });
  });
});
