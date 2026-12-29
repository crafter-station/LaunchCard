const PACIFIC = "America/Los_Angeles";
const LIMA = "America/Lima";
const MINUTE_MS = 60_000;

const pacificParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: PACIFIC,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function pacificWallClock(instant: Date) {
  const parts = Object.fromEntries(
    pacificParts.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function productHuntDay(instant: Date) {
  return pacificWallClock(instant).slice(0, 10);
}

/** Product Hunt publishes at 12:01 a.m. Pacific, which shifts with daylight saving. */
export function productHuntLaunchAt(day: string) {
  const wallClock = `${day}T00:01`;
  for (const offsetHours of [7, 8]) {
    const instant = new Date(
      Date.parse(`${wallClock}Z`) + offsetHours * 60 * MINUTE_MS,
    );
    if (pacificWallClock(instant) === wallClock) return instant;
  }
  throw new Error(`Invalid Product Hunt day: ${day}`);
}

const limaFormat = new Intl.DateTimeFormat("es-PE", {
  timeZone: LIMA,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function formatLima(instant: Date) {
  return limaFormat.format(instant);
}

export function toLimaInput(instant: Date | null) {
  return instant
    ? new Date(instant.getTime() - 300 * MINUTE_MS).toISOString().slice(0, 16)
    : "";
}

export function fromLimaInput(value: string) {
  return new Date(`${value}:00-05:00`);
}
