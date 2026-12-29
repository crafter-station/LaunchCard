import { describe, expect, test } from "bun:test";
import { calendarDayDiff, getMessages, resolveLocale } from "./messages";

describe("resolveLocale", () => {
  test("follows priority: lang attr -> payload locale -> doc lang -> navigator -> en", () => {
    expect(resolveLocale("es", "en", "en-US", "en-GB")).toBe("es");
    expect(resolveLocale("en-US", "es", "es-PE", "es-ES")).toBe("en");
    expect(resolveLocale(null, "es", "en-US", "en-GB")).toBe("es");
    expect(resolveLocale(null, "auto", "es-PE", "en-US")).toBe("es");
    expect(resolveLocale(null, "auto", "fr-FR", "es-MX")).toBe("es");
    expect(resolveLocale(null, "auto", "fr-FR", "de-DE")).toBe("en");
    expect(resolveLocale("fr", "auto", null, null)).toBe("en");
  });
});

describe("calendarDayDiff and date-aware messages", () => {
  test("compares local calendar days instead of raw 24h windows", () => {
    const lateEvening = new Date(2027, 1, 5, 23, 30, 0).getTime();
    const earlyNextMorning = new Date(2027, 1, 6, 3, 1, 0).getTime();
    expect(calendarDayDiff(lateEvening, earlyNextMorning)).toBe(1);

    const sameMorning = new Date(2027, 1, 6, 1, 0, 0).getTime();
    expect(calendarDayDiff(sameMorning, earlyNextMorning)).toBe(0);

    const threeDaysBefore = new Date(2027, 1, 3, 10, 0, 0).getTime();
    expect(calendarDayDiff(threeDaysBefore, earlyNextMorning)).toBe(3);
  });

  test("renders accurate Spanish and English teaser and next strings", () => {
    const launchAt = new Date(2027, 1, 6, 3, 1, 0).getTime();
    const sameDay = new Date(2027, 1, 6, 1, 0, 0).getTime();
    const dayBefore = new Date(2027, 1, 5, 18, 0, 0).getTime();
    const threeDaysBefore = new Date(2027, 1, 3, 12, 0, 0).getTime();

    const es = getMessages("es");
    expect(es.phaseText("teaser", launchAt, sameDay)).toBe(
      "Hoy en Product Hunt",
    );
    expect(es.phaseText("teaser", launchAt, dayBefore)).toBe(
      "Mañana en Product Hunt",
    );
    expect(es.phaseText("teaser", launchAt, threeDaysBefore)).toContain("6");
    expect(es.phaseText("teaser", launchAt, threeDaysBefore)).toContain(
      "en Product Hunt",
    );
    expect(es.phaseText("live", launchAt, launchAt)).toBe(
      "En vivo en Product Hunt",
    );
    expect(es.phaseText("recap", launchAt, launchAt)).toBe(
      "Ya lanzado en Product Hunt",
    );
    expect(es.nextText("openhero", launchAt, dayBefore)).toBe(
      "Mañana: openhero",
    );
    expect(es.nextText("openhero", launchAt, threeDaysBefore)).toContain(
      ": openhero",
    );

    const en = getMessages("en");
    expect(en.phaseText("teaser", launchAt, sameDay)).toBe(
      "Today on Product Hunt",
    );
    expect(en.phaseText("teaser", launchAt, dayBefore)).toBe(
      "Tomorrow on Product Hunt",
    );
    expect(en.phaseText("teaser", launchAt, threeDaysBefore)).toContain(
      "on Product Hunt",
    );
    expect(en.phaseText("live", launchAt, launchAt)).toBe(
      "Live on Product Hunt",
    );
    expect(en.phaseText("recap", launchAt, launchAt)).toBe(
      "Launched on Product Hunt",
    );
    expect(en.nextText("openhero", launchAt, dayBefore)).toBe(
      "Tomorrow: openhero",
    );
  });
});

