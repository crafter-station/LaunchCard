import type {
  BrandPayload,
  CardStyle,
  CardTheme,
  LaunchPayload,
  LaunchPhase,
  Locale,
} from "@launch-card/core";

export interface LaunchCardImageProps {
  launch: LaunchPayload | null;
  phase: LaunchPhase | null;
  next: LaunchPayload | null;
  style: CardStyle;
  brand: BrandPayload | null;
  locale: Locale;
  nowMs: number;
  logoSrc: string | null;
  coverSrc: string | null;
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

function getNextLine(
  next: LaunchPayload,
  nowMs: number,
  locale: Locale,
): string {
  const diff = utcDayDiff(next.launchAt, nowMs);
  if (diff === 1) {
    return locale === "es" ? `Mañana: ${next.name}` : `Tomorrow: ${next.name}`;
  }
  return `${formatShortDate(next.launchAt, locale)}: ${next.name}`;
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export function LaunchCardImage({
  launch,
  phase,
  next,
  style,
  brand,
  locale,
  nowMs,
  logoSrc,
  coverSrc,
}: LaunchCardImageProps) {
  const isLight = style.colorScheme === "light";
  const accent = launch?.accentColor ?? style.accentColor ?? "#f59e0b";
  const palette = resolvePalette(style.theme, isLight, accent);
  const borderRadius = style.theme === "pixel" ? 0 : Math.min(24, style.radius);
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
        <span style={{ fontSize: 18, color: palette.muted }}>
          launchcard.muelle.run
        </span>
      </div>
    );
  }

  const statusText = getStatusLabel(phase, launch.launchAt, nowMs, locale);
  const tagline = truncate(launch.copy[locale].tagline, 110);
  const initial = launch.name.trim().charAt(0).toUpperCase() || "C";
  const hasCover = style.showCover && coverSrc !== null;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 40,
        backgroundColor: palette.bg,
        backgroundImage: palette.bgImage,
        border: `2px solid ${palette.border}`,
        borderRadius,
        color: palette.text,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 16px",
            backgroundColor: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: style.theme === "pixel" ? 0 : 999,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: style.theme === "pixel" ? 0 : 999,
              backgroundColor: phase === "live" ? "#22c55e" : accent,
            }}
          />
          <span style={{ fontSize: 19, fontWeight: 500, color: palette.text }}>
            {statusText}
          </span>
        </div>

        {brand !== null && (
          <span style={{ fontSize: 18, fontWeight: 500, color: palette.muted }}>
            {truncate(brand.name, 28)}
          </span>
        )}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            flex: 1,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {logoSrc !== null ? (
              <img
                src={logoSrc}
                width={64}
                height={64}
                alt=""
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: style.theme === "pixel" ? 0 : 14,
                  objectFit: "cover",
                  border: `1px solid ${palette.border}`,
                }}
              />
            ) : (
              <div
                style={{
                  width: 64,
                  height: 64,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: style.theme === "pixel" ? 0 : 14,
                  backgroundColor: hexToRgba(accent, isLight ? 0.16 : 0.24),
                  border: `1px solid ${hexToRgba(accent, 0.55)}`,
                  color: palette.text,
                  fontSize: 30,
                  fontWeight: 700,
                }}
              >
                {initial}
              </div>
            )}

            <span style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.08 }}>
              {truncate(launch.name, 24)}
            </span>
          </div>

          {tagline.length > 0 && (
            <span
              style={{
                fontSize: 22,
                lineHeight: 1.35,
                color: palette.muted,
              }}
            >
              {tagline}
            </span>
          )}
        </div>

        {hasCover && (
          <img
            src={coverSrc}
            width={230}
            height={160}
            alt=""
            style={{
              width: 230,
              height: 160,
              borderRadius: style.theme === "pixel" ? 0 : 14,
              objectFit: "cover",
              border: `1px solid ${palette.border}`,
            }}
          />
        )}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            padding: "11px 22px",
            backgroundColor: palette.pillBg,
            color: palette.pillText,
            borderRadius: style.theme === "pixel" ? 0 : 10,
            fontSize: 19,
            fontWeight: 600,
          }}
        >
          {ctaText}
        </div>

        {style.showNext && next !== null && (
          <span style={{ fontSize: 18, fontWeight: 500, color: palette.muted }}>
            {truncate(getNextLine(next, nowMs, locale), 34)}
          </span>
        )}
      </div>
    </div>
  );
}
