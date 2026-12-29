import type { CardTheme } from "@launch-card/core";
import { createArt, toSvgText } from "@launch-card/widget/art";
import { THEMES } from "./style-options";

const THUMBNAILS = Object.fromEntries(
  THEMES.map(({ value }) => [
    value,
    value === "marble"
      ? "/art/marble-thumb.webp"
      : `data:image/svg+xml,${encodeURIComponent(
          toSvgText(
            createArt({
              theme: value,
              accent: null,
              seed: value,
              phase: "teaser",
            }),
          ),
        )}`,
  ]),
) as Record<CardTheme, string>;

export function ThemePicker({
  value,
  onChange,
}: {
  value: CardTheme;
  onChange: (theme: CardTheme) => void;
}) {
  return (
    <fieldset className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
      <legend className="sr-only">Tema</legend>
      {THEMES.map((theme) => {
        return (
          <button
            key={theme.value}
            type="button"
            aria-pressed={theme.value === value}
            onClick={() => onChange(theme.value)}
            className="cursor-pointer rounded-lg border p-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:text-foreground"
          >
            <img
              src={THUMBNAILS[theme.value]}
              alt=""
              className="mb-1.5 aspect-video w-full rounded-md bg-[#050505] object-cover object-top"
            />
            {theme.label}
          </button>
        );
      })}
    </fieldset>
  );
}
