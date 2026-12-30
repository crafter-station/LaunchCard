import type { BrandPayload, CardStyle, Locale } from "@launch-card/core";
import { THEME_PALETTES } from "@launch-card/widget/themes";

export function EmptyCard({
  style,
  brand,
  locale,
}: {
  style: CardStyle;
  brand: BrandPayload | null;
  locale: Locale;
}) {
  const palette =
    THEME_PALETTES[style.theme][
      style.colorScheme === "light" ? "light" : "dark"
    ];
  return (
    <div
      style={{
        fontFamily: style.theme === "crafter" ? "Crafter Sans Text" : undefined,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: 24,
        backgroundColor: palette.bg,
        border: `1px solid ${palette.border}`,
        borderRadius: style.radius,
        color: palette.fg,
      }}
    >
      <span style={{ fontSize: 24, fontWeight: 600 }}>
        {brand?.name ?? "Crafter Station"}
      </span>
      <span style={{ fontSize: 14, color: palette.muted }}>
        {locale === "es"
          ? "Próximos lanzamientos en Product Hunt"
          : "Upcoming launches on Product Hunt"}
      </span>
    </div>
  );
}
