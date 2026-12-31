import { describe, expect, test } from "bun:test";
import {
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
  type RotationMode,
} from "./contract";
import { announcedFirst, selectCards } from "./select-cards";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function makeLaunch(
  overrides: Partial<LaunchPayload> & { slug: string; launchAt: number },
): LaunchPayload {
  const { slug, launchAt, ...rest } = overrides;
  return {
    id: rest.id ?? `id-${slug}`,
    slug,
    name: rest.name ?? slug,
    logoUrl: null,
    coverUrl: null,
    accentColor: null,
    priority: rest.priority ?? 0,
    teaserAt: rest.teaserAt ?? launchAt - 3 * DAY_MS,
    launchAt,
    liveUntil: rest.liveUntil ?? launchAt + DAY_MS,
    recapUntil: rest.recapUntil ?? launchAt + 2 * DAY_MS,
    copy: {
      es: { tagline: `Tagline ${slug}`, description: null },
      en: { tagline: `Tagline ${slug}`, description: null },
    },
    href: `https://launchcard.crafter.run/go/test/${slug}`,
    ...rest,
  };
}

function makePayload(
  launches: LaunchPayload[],
  mode: RotationMode = "carousel",
): PlacementPayload {
  return {
    version: 1,
    key: "petdex",
    locale: "auto",
    style: DEFAULT_CARD_STYLE,
    rotation: { mode, intervalMs: 8000 },
    brand: null,
    launches,
  };
}

describe("selectCards", () => {
  test("returns empty selection for an empty launch list", () => {
    const result = selectCards(makePayload([]), Date.UTC(2027, 1, 6, 12, 0));
    expect(result).toEqual({ current: [], next: null, changesAt: null });
  });

  test("handles exact half-open [start, end) boundaries across all phases", () => {
    const launchAt = Date.UTC(2027, 1, 6, 8, 1);
    const launch = makeLaunch({
      slug: "distilled",
      launchAt,
      teaserAt: launchAt - 3 * DAY_MS,
      liveUntil: launchAt + DAY_MS,
      recapUntil: launchAt + 2 * DAY_MS,
    });
    const payload = makePayload([launch]);

    const beforeTeaser = selectCards(payload, launch.teaserAt - 1);
    expect(beforeTeaser.current).toEqual([]);
    expect(beforeTeaser.next?.slug).toBe("distilled");
    expect(beforeTeaser.changesAt).toBe(launch.teaserAt);

    const atTeaserStart = selectCards(payload, launch.teaserAt);
    expect(atTeaserStart.current).toEqual([{ launch, phase: "teaser" }]);
    expect(atTeaserStart.next).toBeNull();
    expect(atTeaserStart.changesAt).toBe(launch.launchAt);

    const beforeLive = selectCards(payload, launch.launchAt - 1);
    expect(beforeLive.current).toEqual([{ launch, phase: "teaser" }]);
    expect(beforeLive.changesAt).toBe(launch.launchAt);

    const atLiveStart = selectCards(payload, launch.launchAt);
    expect(atLiveStart.current).toEqual([{ launch, phase: "live" }]);
    expect(atLiveStart.next).toBeNull();
    expect(atLiveStart.changesAt).toBe(launch.liveUntil);

    const beforeRecap = selectCards(payload, launch.liveUntil - 1);
    expect(beforeRecap.current).toEqual([{ launch, phase: "live" }]);
    expect(beforeRecap.changesAt).toBe(launch.liveUntil);

    const atRecapStart = selectCards(payload, launch.liveUntil);
    expect(atRecapStart.current).toEqual([{ launch, phase: "recap" }]);
    expect(atRecapStart.next).toBeNull();
    expect(atRecapStart.changesAt).toBe(launch.recapUntil);

    const beforeEnd = selectCards(payload, launch.recapUntil - 1);
    expect(beforeEnd.current).toEqual([{ launch, phase: "recap" }]);
    expect(beforeEnd.changesAt).toBe(launch.recapUntil);

    const atRecapEnd = selectCards(payload, launch.recapUntil);
    expect(atRecapEnd).toEqual({ current: [], next: null, changesAt: null });
  });

  test("skips recap completely when recap is 0 hours (recapUntil === liveUntil)", () => {
    const launchAt = Date.UTC(2027, 1, 6, 8, 1);
    const liveUntil = launchAt + DAY_MS;
    const launch = makeLaunch({
      slug: "distilled",
      launchAt,
      liveUntil,
      recapUntil: liveUntil,
    });
    const payload = makePayload([launch]);

    const duringLive = selectCards(payload, liveUntil - 1);
    expect(duringLive.current).toEqual([{ launch, phase: "live" }]);
    expect(duringLive.changesAt).toBe(liveUntil);

    const afterLive = selectCards(payload, liveUntil);
    expect(afterLive).toEqual({ current: [], next: null, changesAt: null });
  });

  test("handles consecutive launch days (Feb 6 Distilled and Feb 7 openhero)", () => {
    const feb6 = Date.UTC(2027, 1, 6, 8, 1);
    const feb7 = Date.UTC(2027, 1, 7, 8, 1);
    const distilled = makeLaunch({ slug: "distilled", launchAt: feb6 });
    const openhero = makeLaunch({ slug: "openhero", launchAt: feb7 });
    const payload = makePayload([openhero, distilled]);

    const sat = selectCards(payload, feb6 + 2 * HOUR_MS);
    expect(sat.current).toEqual([{ launch: distilled, phase: "live" }]);
    expect(sat.next?.slug).toBe("openhero");
    expect(sat.changesAt).toBe(feb7);

    const sun = selectCards(payload, feb7);
    expect(sun.current).toEqual([{ launch: openhero, phase: "live" }]);
    expect(sun.next).toBeNull();
    expect(sun.changesAt).toBe(feb7 + DAY_MS);

    const mon = selectCards(payload, feb7 + DAY_MS);
    expect(mon.current).toEqual([{ launch: openhero, phase: "recap" }]);
    expect(mon.next).toBeNull();
    expect(mon.changesAt).toBe(feb7 + 2 * DAY_MS);
  });

  test("enforces phase precedence: live > teaser > recap", () => {
    const now = Date.UTC(2027, 1, 10, 12, 0);
    const recapLaunch = makeLaunch({
      slug: "past",
      launchAt: now - 30 * HOUR_MS,
      liveUntil: now - 6 * HOUR_MS,
      recapUntil: now + 18 * HOUR_MS,
    });
    const teaserLaunch = makeLaunch({
      slug: "upcoming",
      teaserAt: now - HOUR_MS,
      launchAt: now + 10 * HOUR_MS,
    });
    const liveLaunch = makeLaunch({
      slug: "active",
      launchAt: now - 2 * HOUR_MS,
      liveUntil: now + 22 * HOUR_MS,
    });

    const withAll = selectCards(
      makePayload([recapLaunch, teaserLaunch, liveLaunch]),
      now,
    );
    expect(withAll.current).toEqual([{ launch: liveLaunch, phase: "live" }]);
    expect(withAll.next?.slug).toBe("upcoming");

    const teaserAndRecap = selectCards(
      makePayload([recapLaunch, teaserLaunch]),
      now,
    );
    expect(teaserAndRecap.current).toEqual([
      { launch: teaserLaunch, phase: "teaser" },
    ]);
    expect(teaserAndRecap.next).toBeNull();
  });

  test("handles same-day launches across carousel, priority, and time_slots modes", () => {
    const launchAt = Date.UTC(2027, 1, 13, 8, 0);
    const alpha = makeLaunch({ slug: "alpha", launchAt, priority: 5 });
    const beta = makeLaunch({ slug: "beta", launchAt, priority: 10 });
    const gamma = makeLaunch({ slug: "gamma", launchAt, priority: 5 });

    const carousel = selectCards(
      makePayload([gamma, alpha, beta], "carousel"),
      launchAt + 10 * 60_000,
    );
    expect(carousel.current.map((item) => item.launch.slug)).toEqual([
      "beta",
      "alpha",
      "gamma",
    ]);
    expect(carousel.changesAt).toBe(launchAt + DAY_MS);

    const priority = selectCards(
      makePayload([gamma, alpha, beta], "priority"),
      launchAt + 10 * 60_000,
    );
    expect(priority.current.map((item) => item.launch.slug)).toEqual(["beta"]);
    expect(priority.changesAt).toBe(launchAt + DAY_MS);

    const h0 = selectCards(
      makePayload([gamma, alpha, beta], "time_slots"),
      launchAt,
    );
    const h1 = selectCards(
      makePayload([gamma, alpha, beta], "time_slots"),
      launchAt + HOUR_MS,
    );
    const h2 = selectCards(
      makePayload([gamma, alpha, beta], "time_slots"),
      launchAt + 2 * HOUR_MS,
    );
    const h3 = selectCards(
      makePayload([gamma, alpha, beta], "time_slots"),
      launchAt + 3 * HOUR_MS,
    );

    const ordered = ["beta", "alpha", "gamma"];
    const baseSlot = Math.floor(launchAt / HOUR_MS) % 3;
    expect(h0.current[0]?.launch.slug).toBe(ordered[baseSlot]);
    expect(h1.current[0]?.launch.slug).toBe(ordered[(baseSlot + 1) % 3]);
    expect(h2.current[0]?.launch.slug).toBe(ordered[(baseSlot + 2) % 3]);
    expect(h3.current[0]?.launch.slug).toBe(ordered[baseSlot]);

    expect(h0.changesAt).toBe(launchAt + HOUR_MS);
    const midHour = selectCards(
      makePayload([gamma, alpha, beta], "time_slots"),
      launchAt + 25 * 60_000,
    );
    expect(midHour.current[0]?.launch.slug).toBe(h0.current[0]?.launch.slug);
    expect(midHour.changesAt).toBe(launchAt + HOUR_MS);
  });

  test("breaks ties deterministically by priority desc, launchAt asc, slug asc", () => {
    const t1 = Date.UTC(2027, 1, 13, 8, 0);
    const t2 = Date.UTC(2027, 1, 13, 9, 0);

    const laterSlugA = makeLaunch({
      slug: "a-later",
      launchAt: t2,
      priority: 1,
    });
    const earlierSlugB = makeLaunch({
      slug: "b-earlier",
      launchAt: t1,
      priority: 1,
    });
    const earlierSlugA = makeLaunch({
      slug: "a-earlier",
      launchAt: t1,
      priority: 1,
    });

    const result = selectCards(
      makePayload([laterSlugA, earlierSlugB, earlierSlugA], "carousel"),
      t2 + HOUR_MS,
    );
    expect(result.current.map((item) => item.launch.slug)).toEqual([
      "a-earlier",
      "b-earlier",
      "a-later",
    ]);

    const prio = selectCards(
      makePayload([laterSlugA, earlierSlugB, earlierSlugA], "priority"),
      t2 + HOUR_MS,
    );
    expect(prio.current[0]?.launch.slug).toBe("a-earlier");
  });

  test("never changes selection between now and changesAt across a multi-launch schedule", () => {
    const feb6 = Date.UTC(2027, 1, 6, 8, 1);
    const feb7 = Date.UTC(2027, 1, 7, 8, 1);
    const feb13 = Date.UTC(2027, 1, 13, 8, 1);
    const launches = [
      makeLaunch({ slug: "distilled", launchAt: feb6, priority: 2 }),
      makeLaunch({ slug: "openhero", launchAt: feb7, priority: 1 }),
      makeLaunch({
        slug: "maca",
        launchAt: feb13,
        recapUntil: feb13 + DAY_MS,
      }),
      makeLaunch({
        slug: "maca-twin",
        launchAt: feb13,
        priority: 3,
      }),
    ];

    for (const mode of ["carousel", "time_slots", "priority"] as const) {
      const payload = makePayload(launches, mode);
      let cursor = feb6 - 5 * DAY_MS;
      let steps = 0;

      while (steps < 250) {
        const res = selectCards(payload, cursor);
        if (res.changesAt === null) {
          break;
        }
        expect(res.changesAt).toBeGreaterThan(cursor);

        const mid = Math.floor((cursor + res.changesAt) / 2);
        for (const probe of [mid, res.changesAt - 1]) {
          const check = selectCards(payload, probe);
          expect(check.current.map((c) => `${c.launch.id}:${c.phase}`)).toEqual(
            res.current.map((c) => `${c.launch.id}:${c.phase}`),
          );
          expect(check.next?.id ?? null).toBe(res.next?.id ?? null);
        }

        cursor = res.changesAt;
        steps += 1;
      }

      expect(steps).toBeLessThan(250);
    }
  });
});

test("announcedFirst covers the days between a launch and the next teaser", () => {
  const start = Date.UTC(2027, 0, 3, 8, 1);
  const payload = makePayload([
    makeLaunch({ slug: "petdex", launchAt: start }),
    makeLaunch({
      slug: "muelle",
      launchAt: start + 7 * DAY_MS,
      teaserAt: start + 2 * DAY_MS,
    }),
  ]);
  const at = (now: number) => {
    const { current, next } = selectCards(announcedFirst(payload, now), now);
    return [current[0]?.launch.slug, current[0]?.phase, next?.slug];
  };
  expect(at(start - DAY_MS)).toEqual(["petdex", "teaser", "muelle"]);
  expect(at(start + HOUR_MS)).toEqual(["petdex", "live", "muelle"]);
  expect(at(start + 2 * DAY_MS - 1)).toEqual(["petdex", "recap", "muelle"]);
  expect(at(start + 2 * DAY_MS)).toEqual(["muelle", "teaser", undefined]);
  expect(at(start - 9 * DAY_MS)).toEqual([undefined, undefined, undefined]);
});
