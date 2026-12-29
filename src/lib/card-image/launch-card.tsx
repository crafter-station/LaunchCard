import type {
  BrandPayload,
  CardStyle,
  CardTheme,
  LaunchPayload,
  LaunchPhase,
  Locale,
} from "@launch-card/core";
import {
  POSTER_THEMES,
  readableOn,
  resolveAccent,
} from "@launch-card/widget/art";
import { THEME_PALETTES } from "@launch-card/widget/themes";

export interface LaunchCardImageProps {
  launch: LaunchPayload | null;
  phase: LaunchPhase | null;
  style: CardStyle;
  brand: BrandPayload | null;
  locale: Locale;
  nowMs: number;
  logoSrc: string | null;
  coverSrc: string | null;
  artSrc: string | null;
  sealSrc: string | null;
}

interface Palette {
  bg: string;
  bgImage?: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  pillBg: string;
  pillText: string;
}

const DAY_MS = 86_400_000;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.slice(1);
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolvePalette(
  theme: CardTheme,
  isLight: boolean,
  accent: string,
): Palette {
  const base: Palette = isLight
    ? {
        bg: "#fafafa",
        surface: "#ffffff",
        border: "#e5e5e5",
        text: "#0a0a0a",
        muted: "#525252",
        pillBg: "#0a0a0a",
        pillText: "#fafafa",
      }
    : {
        bg: "#09090b",
        surface: "#141417",
        border: "#27272a",
        text: "#fafafa",
        muted: "#a1a1aa",
        pillBg: "#fafafa",
        pillText: "#09090b",
      };

  switch (theme) {
    case "crafter": {
      const { bg, surface, border, fg, muted } =
        THEME_PALETTES.crafter[isLight ? "light" : "dark"];
      return {
        bg,
        surface,
        border,
        text: fg,
        muted,
        pillBg: bg,
        pillText: fg,
      };
    }
    case "aurora":
      return {
        ...base,
        bgImage: `radial-gradient(circle at 88% 12%, ${hexToRgba(accent, isLight ? 0.24 : 0.34)}, transparent 58%)`,
      };
    case "glass":
      return {
        ...base,
        surface: isLight ? "rgba(255,255,255,0.8)" : "rgba(24,24,27,0.82)",
        bgImage: `linear-gradient(135deg, ${hexToRgba(accent, isLight ? 0.14 : 0.2)}, transparent 65%)`,
      };
    case "blueprint":
      return {
        ...base,
        bg: isLight ? "#f0f6ff" : "#071426",
        surface: isLight ? "#ffffff" : "#0b1e38",
        border: isLight ? "#bfdbfe" : "#1d4ed8",
        muted: isLight ? "#1e40af" : "#93c5fd",
      };
    case "holo":
      return {
        ...base,
        bgImage:
          "linear-gradient(125deg, rgba(236,72,153,0.18), rgba(59,130,246,0.16) 50%, rgba(16,185,129,0.16))",
      };
    case "pixel":
      return {
        ...base,
        border: isLight ? "#18181b" : "#e4e4e7",
      };
    case "andes":
      return {
        ...base,
        bgImage: `linear-gradient(180deg, ${hexToRgba(accent, isLight ? 0.16 : 0.22)} 0%, transparent 45%)`,
        border: hexToRgba(accent, 0.55),
      };
    default:
      return base;
  }
}

function utcDayDiff(targetMs: number, nowMs: number): number {
  const targetDay = Math.floor(targetMs / DAY_MS);
  const nowDay = Math.floor(nowMs / DAY_MS);
  return targetDay - nowDay;
}

function formatShortDate(ms: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-PE" : "en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(ms));
}

function getStatusLabel(
  phase: LaunchPhase,
  launchAt: number,
  nowMs: number,
  locale: Locale,
): string {
  if (phase === "live") {
    return locale === "es" ? "En vivo en Product Hunt" : "Live on Product Hunt";
  }
  if (phase === "recap") {
    return locale === "es"
      ? "Ya lanzado en Product Hunt"
      : "Launched on Product Hunt";
  }
  const diff = utcDayDiff(launchAt, nowMs);
  if (diff <= 0) {
    return locale === "es" ? "Hoy en Product Hunt" : "Today on Product Hunt";
  }
  if (diff === 1) {
    return locale === "es"
      ? "Mañana en Product Hunt"
      : "Tomorrow on Product Hunt";
  }
  const short = formatShortDate(launchAt, locale);
  return locale === "es"
    ? `El ${short} en Product Hunt`
    : `${short} on Product Hunt`;
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export function LaunchCardImage({
  launch,
  phase,
  style,
  brand,
  locale,
  nowMs,
  logoSrc,
  coverSrc,
  artSrc,
  sealSrc,
}: LaunchCardImageProps) {
  const isLight = style.colorScheme === "light";
  const accent = resolveAccent(
    style.theme,
    launch?.accentColor ?? style.accentColor,
    isLight,
  );
  const poster = POSTER_THEMES.includes(style.theme);
  const palette = resolvePalette(style.theme, isLight, accent);
  const square = style.theme === "pixel" || style.theme === "crafter";
  const borderRadius = square ? 0 : Math.min(24, style.radius);
  const ctaText =
    locale === "es" ? "Ver en Product Hunt" : "View on Product Hunt";

  if (launch === null || phase === null) {
    const emptyTitle = brand?.name ?? "Crafter Station";
    const emptySubtitle =
      locale === "es"
        ? "Próximos lanzamientos en Product Hunt"
        : "Upcoming launches on Product Hunt";

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 44,
          backgroundColor: palette.bg,
          backgroundImage: palette.bgImage,
          border: `2px solid ${palette.border}`,
          borderRadius,
          color: palette.text,
        }}
      >
        <span style={{ fontSize: 20, fontWeight: 500, color: palette.muted }}>
          Product Hunt
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ fontSize: 54, fontWeight: 700, lineHeight: 1.1 }}>
            {truncate(emptyTitle, 32)}
          </span>
          <span style={{ fontSize: 24, color: palette.muted }}>
            {emptySubtitle}
          </span>
        </div>
        <span style={{ fontSize: 18, color: palette.muted }}>Launch Card</span>
      </div>
    );
  }

  const tagline = truncate(launch.copy[locale].tagline, 90);
  const initial = launch.name.trim().charAt(0).toUpperCase() || "C";
  const cardColor = palette.bg;

  return (
    <div
      style={{
        fontFamily: style.theme === "crafter" ? "Crafter Sans Text" : undefined,
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: cardColor,
        border: poster ? `2px solid ${palette.border}` : `5px solid ${accent}`,
        borderRadius: square ? 0 : style.radius * 2,
        overflow: "hidden",
        color: palette.text,
      }}
    >
      <img
        src={coverSrc ?? artSrc ?? ""}
        alt=""
        style={{
          width: "100%",
          height: poster ? 480 : 340,
          objectFit: "cover",
          objectPosition: poster && coverSrc === null ? "top" : "center",
        }}
      />
      {poster && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: 484,
            backgroundImage: `linear-gradient(${hexToRgba(cardColor, 0)} 22%, ${cardColor} 88%)`,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          top: 26,
          left: 26,
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "12px 24px",
          backgroundColor: "rgba(8,8,12,0.8)",
          borderRadius: square ? 0 : 999,
          color: "#ffffff",
          fontSize: 25,
          fontWeight: 600,
        }}
      >
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: 999,
            backgroundColor: accent,
          }}
        />
        {getStatusLabel(phase, launch.launchAt, nowMs, locale)}
      </div>
      {sealSrc !== null && !poster && (
        <img
          src={sealSrc}
          alt=""
          style={{
            position: "absolute",
            top: 232,
            right: 34,
            width: 212,
            height: 212,
            transform: "rotate(9deg)",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          top: 262,
          left: 40,
          display: "flex",
          width: 160,
          height: 160,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          border: poster ? "none" : `9px solid ${cardColor}`,
          borderRadius: square ? 0 : 42,
          backgroundColor: accent,
          color: readableOn(accent),
          fontSize: 86,
          fontWeight: 800,
        }}
      >
        {logoSrc !== null ? (
          <img
            src={logoSrc}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          initial
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          position: "absolute",
          top: 440,
          left: 0,
          right: 0,
          padding: "0 44px",
        }}
      >
        <span
          style={{
            fontFamily: style.theme === "crafter" ? "Crafter Sans" : undefined,
            fontSize: 64,
            fontWeight: style.theme === "crafter" ? 500 : 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.05,
          }}
        >
          {poster && style.theme !== "mono" && style.theme !== "crafter"
            ? truncate(launch.name, 20).toUpperCase()
            : truncate(launch.name, 22)}
        </span>
        <span style={{ fontSize: 30, lineHeight: 1.35, color: palette.muted }}>
          {tagline}
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 84,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: 44,
          borderTop: `2px solid ${palette.border}`,
          fontSize: 25,
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            fontWeight: 700,
          }}
        >
          <div
            style={{
              width: 20,
              height: 17,
              backgroundColor: accent,
              clipPath: "polygon(50% 0, 100% 100%, 0 100%)",
            }}
          />
          {ctaText}
        </span>
        {brand !== null && (
          <span
            style={{
              height: "100%",
              display: "flex",
              alignItems: "center",
              padding: "0 40px",
              borderTopLeftRadius: square ? 0 : 36,
              backgroundColor: palette.pillBg,
              color: palette.pillText,
              fontWeight: 600,
            }}
          >
            {`${locale === "es" ? "Por" : "By"} ${truncate(brand.name, 24)}`}
          </span>
        )}
      </div>
    </div>
  );
}
