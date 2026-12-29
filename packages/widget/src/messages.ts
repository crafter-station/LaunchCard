import type { LaunchPhase, Locale } from "@launch-card/core";

const MS_PER_DAY = 86_400_000;

const WEEKDAYS: Record<Locale, readonly string[]> = {
  es: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

const MONTHS: Record<Locale, readonly string[]> = {
  es: [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ],
  en: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
};

export interface WidgetMessages {
  cta: string;
  closeLabel: string;
  regionLabel: string;
  countdownLabel: string;
  carouselLabel: string;
  agendaTitle: string;
  slideLabel: (name: string, index: number, total: number) => string;
  byBrand: (brandName: string) => string;
  phaseText: (phase: LaunchPhase, launchAt: number, now: number) => string;
  agendaStatus: (
    phase: LaunchPhase | null,
    launchAt: number,
    now: number,
  ) => string;
  nextText: (name: string, launchAt: number, now: number) => string;
}

export function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  if (base === "es" || base === "en") return base;
  return null;
}

export function resolveLocale(
  attrLang: string | null | undefined,
  payloadLocale: Locale | "auto" | null | undefined,
  documentLang?: string | null,
  navigatorLang?: string | null,
): Locale {
  const fromAttr = normalizeLocale(attrLang);
  if (fromAttr) return fromAttr;

  if (payloadLocale && payloadLocale !== "auto") {
    return payloadLocale;
  }

  const fromDoc = normalizeLocale(documentLang);
  if (fromDoc) return fromDoc;

  const fromNav = normalizeLocale(navigatorLang);
  if (fromNav) return fromNav;

  return "en";
}

export function calendarDayDiff(nowMs: number, targetMs: number): number {
  const nowDate = new Date(nowMs);
  const targetDate = new Date(targetMs);
  const nowMidnight = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();
  const targetMidnight = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
  ).getTime();
  return Math.round((targetMidnight - nowMidnight) / MS_PER_DAY);
}

function formatShortDate(locale: Locale, timestampMs: number): string {
  const date = new Date(timestampMs);
  const weekday = WEEKDAYS[locale][date.getDay()] ?? "";
  const month = MONTHS[locale][date.getMonth()] ?? "";
  const day = date.getDate();
  return locale === "es"
    ? `${weekday} ${day} ${month}`
    : `${weekday}, ${month} ${day}`;
}

export function formatDayMonth(
  locale: Locale,
  timestampMs: number,
): { day: string; month: string } {
  const date = new Date(timestampMs);
  return {
    day: String(date.getDate()),
    month: (MONTHS[locale][date.getMonth()] ?? "").toUpperCase(),
  };
}

function capitalize(value: string): string {
  const first = value.charAt(0);
  return first ? first.toUpperCase() + value.slice(1) : value;
}

const MESSAGES: Record<Locale, WidgetMessages> = {
  es: {
    cta: "Ver en Product Hunt",
    closeLabel: "Cerrar anuncio de lanzamiento",
    regionLabel: "Anuncio de lanzamiento en Product Hunt",
    countdownLabel: "Tiempo restante para el lanzamiento",
    carouselLabel: "Lanzamientos destacados",
    agendaTitle: "Próximos lanzamientos",
    slideLabel: (name, index, total) =>
      `Ver ${name} (${index + 1} de ${total})`,
    byBrand: (brandName) => `Por ${brandName}`,
    phaseText: (phase, launchAt, now) => {
      if (phase === "live") return "En vivo en Product Hunt";
      if (phase === "recap") return "Ya lanzado en Product Hunt";
      const diff = calendarDayDiff(now, launchAt);
      if (diff <= 0) return "Hoy en Product Hunt";
      if (diff === 1) return "Mañana en Product Hunt";
      return `El ${formatShortDate("es", launchAt)} en Product Hunt`;
    },
    agendaStatus: (phase, launchAt, now) => {
      if (phase === "live") return "En vivo";
      if (phase === "recap") return "Lanzado";
      const diff = calendarDayDiff(now, launchAt);
      if (diff <= 0) return "Hoy";
      if (diff === 1) return "Mañana";
      return "Pronto";
    },
    nextText: (name, launchAt, now) => {
      const diff = calendarDayDiff(now, launchAt);
      if (diff <= 0) return `Hoy: ${name}`;
      if (diff === 1) return `Mañana: ${name}`;
      return `${capitalize(formatShortDate("es", launchAt))}: ${name}`;
    },
  },
  en: {
    cta: "View on Product Hunt",
    closeLabel: "Dismiss launch announcement",
    regionLabel: "Product Hunt launch announcement",
    countdownLabel: "Time remaining until launch",
    carouselLabel: "Featured launches",
    agendaTitle: "Upcoming launches",
    slideLabel: (name, index, total) =>
      `View ${name} (${index + 1} of ${total})`,
    byBrand: (brandName) => `By ${brandName}`,
    phaseText: (phase, launchAt, now) => {
      if (phase === "live") return "Live on Product Hunt";
      if (phase === "recap") return "Launched on Product Hunt";
      const diff = calendarDayDiff(now, launchAt);
      if (diff <= 0) return "Today on Product Hunt";
      if (diff === 1) return "Tomorrow on Product Hunt";
      return `${formatShortDate("en", launchAt)} on Product Hunt`;
    },
    agendaStatus: (phase, launchAt, now) => {
      if (phase === "live") return "Live";
      if (phase === "recap") return "Launched";
      const diff = calendarDayDiff(now, launchAt);
      if (diff <= 0) return "Today";
      if (diff === 1) return "Tomorrow";
      return "Soon";
    },
    nextText: (name, launchAt, now) => {
      const diff = calendarDayDiff(now, launchAt);
      if (diff <= 0) return `Today: ${name}`;
      if (diff === 1) return `Tomorrow: ${name}`;
      return `${formatShortDate("en", launchAt)}: ${name}`;
    },
  },
};

export function getMessages(locale: Locale): WidgetMessages {
  return MESSAGES[locale];
}
