import {
  type Backdrop,
  type BorderEffect,
  type CardFormat,
  type CardTheme,
  type ColorScheme,
  type CursorEffect,
  DEFAULT_CARD_STYLE,
} from "@launch-card/core";
import { SQUARE_THEMES } from "@launch-card/widget/art";
import type { Choice } from "./controls";

export const FORMATS: Choice<CardFormat>[] = [
  {
    value: "vertical",
    label: "Vertical",
    icon: "icon-[lucide--rectangle-vertical]",
  },
  {
    value: "horizontal",
    label: "Horizontal",
    icon: "icon-[lucide--rectangle-horizontal]",
  },
  { value: "bar", label: "Barra", icon: "icon-[lucide--panel-top]" },
  {
    value: "floating",
    label: "Flotante",
    icon: "icon-[lucide--picture-in-picture-2]",
  },
  { value: "agenda", label: "Agenda", icon: "icon-[lucide--calendar-days]" },
];
export const FORMAT_HINTS: Record<CardFormat, string> = {
  vertical: "Para una columna o barra lateral.",
  horizontal: "Para una sección ancha de la página.",
  bar: "Una franja delgada, ideal arriba de la página.",
  floating: "Queda fija en la esquina inferior derecha y se puede cerrar.",
  agenda: "Una lista con los próximos productos.",
};

export const THEMES: Choice<CardTheme>[] = [
  { value: "crafter", label: "Crafter" },
  { value: "grain", label: "Grano" },
  { value: "halftone", label: "Trama" },
  { value: "mono", label: "Mono" },
  { value: "bitmap", label: "Bitmap" },
  { value: "dither", label: "Dither" },
  { value: "marble", label: "Mármol" },
  { value: "liftoff", label: "Despegue" },
  { value: "holo", label: "Holo" },
  { value: "pixel", label: "Pixel" },
  { value: "andes", label: "Andes" },
];
export const SCHEMES: Choice<ColorScheme>[] = [
  { value: "dark", label: "Oscuro", icon: "icon-[lucide--moon]" },
  { value: "light", label: "Claro", icon: "icon-[lucide--sun]" },
  { value: "auto", label: "Automático", icon: "icon-[lucide--sun-moon]" },
];
export const BACKDROP_CHOICES: Choice<Backdrop>[] = [
  { value: "none", label: "Liso" },
  { value: "grid", label: "Cuadrícula" },
  { value: "dots", label: "Puntos" },
  { value: "noise", label: "Diagonales" },
];
export const BORDERS: Choice<BorderEffect>[] = [
  { value: "hairline", label: "Línea fina" },
  { value: "beam", label: "Haz de luz" },
  { value: "gradient", label: "Degradado" },
];
export const CURSORS: Choice<CursorEffect>[] = [
  { value: "none", label: "Ninguno" },
  { value: "spotlight", label: "Foco" },
  { value: "tilt", label: "Inclinación" },
];

export const radiusFor = (theme: CardTheme, current: number) =>
  SQUARE_THEMES.includes(theme) ? 0 : current || DEFAULT_CARD_STYLE.radius;
