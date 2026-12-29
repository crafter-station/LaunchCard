import type {
  Backdrop,
  BorderEffect,
  CardFormat,
  CardTheme,
  ColorScheme,
  CursorEffect,
} from "@launch-card/core";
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
export const THEMES: Choice<CardTheme>[] = [
  { value: "mono", label: "Mono" },
  { value: "aurora", label: "Aurora" },
  { value: "glass", label: "Glass" },
  { value: "blueprint", label: "Blueprint" },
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
  { value: "noise", label: "Grano" },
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
