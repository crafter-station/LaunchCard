import type { CardTheme } from "@launch-card/core";
import { THEME_PALETTES } from "@launch-card/widget/themes";
import { THEMES } from "./style-options";

export function ThemePicker({
  value,
  scheme,
  onChange,
}: {
  value: CardTheme;
  scheme: "dark" | "light";
  onChange: (theme: CardTheme) => void;
}) {
  return (
    <fieldset className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
      <legend className="sr-only">Tema</legend>
      {THEMES.map((theme) => {
        const palette = THEME_PALETTES[theme.value][scheme];
        return (
          <button
            key={theme.value}
            type="button"
            aria-pressed={theme.value === value}
            onClick={() => onChange(theme.value)}
            className="cursor-pointer rounded-lg border p-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:text-foreground"
          >
            <span
              aria-hidden="true"
              className="mb-1.5 grid h-14 content-center gap-1.5 rounded-md border px-2.5"
              style={{ background: palette.bg }}
            >
              <span
                className="h-1.5 w-3/5 rounded-full"
                style={{ background: palette.fg }}
              />
              <span
                className="h-1 w-4/5 rounded-full opacity-70"
                style={{ background: palette.muted }}
              />
              <span
                className="mt-0.5 h-2.5 rounded-sm"
                style={{ background: palette.ctaBg }}
              />
            </span>
            {theme.label}
          </button>
        );
      })}
    </fieldset>
  );
}
