import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_CARD_STYLE,
  type PlacementPayload,
  selectCards,
} from "@launch-card/core";
import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import {
  launches,
  launchPlacementExclusions,
  launchTranslations,
  placementLaunches,
  placements,
  settings,
} from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import {
  type CacheSetterOptions,
  getPlacementPayload,
  handlePlacementRequest,
  smallerCover,
} from "./get-placement-payload";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SITE_ORIGIN = "https://launchcard.crafter.run";
const NOW = new Date(Date.UTC(2027, 1, 5, 12, 0));

const KEY_PETDEX = "Petdex0000000001";
const KEY_MISSING = "Missing000000001";
const KEY_SELECTED = "Selected00000001";
const KEY_ACTIVE = "Active0000000001";
const KEY_INACTIVE = "Inactive00000001";
const KEY_LIMIT = "LimitTest0000001";
const KEY_HOSTILE = "Hostile000000001";

const { db, close } = await createTestDatabase();

beforeEach(async () => {
  await db.delete(placements);
  await db.delete(launches);
  await db
    .update(settings)
    .set({
      isPaused: false,
      teaserDays: 3,
      liveHours: 24,
      recapHours: 24,
      rotationMode: "carousel",
      rotationSeconds: 8,
      brandName: "Crafter Station",
      brandUrl: "https://crafter.run",
      brandLogoLightUrl: null,
      brandLogoDarkUrl: null,
    })
    .where(eq(settings.id, 1));
});

afterAll(close);

async function setupDb() {
  return db;
}

describe("getPlacementPayload & handlePlacementRequest", () => {
  test("returns 404 with short cache and open CORS for missing or invalid keys", async () => {
    const db = await setupDb();
    const cacheCalls: CacheSetterOptions[] = [];

    const missingRes = await handlePlacementRequest({
      db,
      key: KEY_MISSING,
      siteOrigin: SITE_ORIGIN,
      now: NOW,
      setCache: (opts) => cacheCalls.push(opts),
    });

    expect(missingRes.status).toBe(404);
    expect(missingRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(
      missingRes.headers.get("Access-Control-Allow-Credentials"),
    ).toBeNull();
    expect(cacheCalls).toEqual([
      { maxAge: 15, swr: 30, tags: [`placement:${KEY_MISSING}`] },
    ]);

    for (const badKey of [
      "short",
      "with-dash-123456",
      `${KEY_PETDEX}x`,
      "../bad",
    ]) {
      const invalidRes = await handlePlacementRequest({
        db,
        key: badKey,
        siteOrigin: SITE_ORIGIN,
        now: NOW,
      });
      expect(invalidRes.status).toBe(404);
    }
  });

  test("rejects any query string with 400 without querying the database", async () => {
    let queried = false;
    const fakeDb = {
      select: () => {
        queried = true;
        throw new Error("should not query");
      },
    } as unknown as Database;

    const res = await handlePlacementRequest({
      db: fakeDb,
      key: KEY_PETDEX,
      siteOrigin: SITE_ORIGIN,
      search: "?x=1",
      now: NOW,
    });

    expect(queried).toBe(false);
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  test("uses trusted siteOrigin instead of request Host for generated URLs", async () => {
    const db = await setupDb();
    await db.insert(placements).values({
      publicKey: KEY_PETDEX,
      name: "Petdex",
      style: DEFAULT_CARD_STYLE,
      showBrand: true,
    });
    await db.insert(launches).values({
      slug: "distilled",
      name: "Distilled",
      launchAt: new Date(Date.UTC(2027, 1, 6, 8, 1)),
      status: "published",
    });

    const res = await handlePlacementRequest({
      db,
      key: KEY_PETDEX,
      siteOrigin: SITE_ORIGIN,
      now: NOW,
    });
    const payload = (await res.json()) as PlacementPayload;
    expect(payload.launches[0]?.href).toBe(
      `${SITE_ORIGIN}/go/${KEY_PETDEX}/distilled`,
    );
    expect(payload.brand?.logoLightUrl).toBe(
      `${SITE_ORIGIN}/brand/icon-light.svg`,
    );
  });

  test("returns 503 with CORS, no-store, logs server error, and leaks no internal details on DB failure", async () => {
    const logged: Array<{ message: string; error: unknown }> = [];
    const brokenDb = {
      select: () => {
        throw new Error("secret postgres connection string leaked");
      },
    } as unknown as Database;

    const res = await handlePlacementRequest({
      db: brokenDb,
      key: KEY_PETDEX,
      siteOrigin: SITE_ORIGIN,
      now: NOW,
      logError: (message, error) => logged.push({ message, error }),
    });

    expect(res.status).toBe(503);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.text();
    expect(body).not.toContain("secret postgres");
    expect(logged).toHaveLength(1);
  });

  test("returns only published, non-excluded, non-expired launches in auto mode without leaking internal fields", async () => {
    const db = await setupDb();
    const pastEnded = new Date(Date.UTC(2027, 1, 1, 8, 1));
    const feb6 = new Date(Date.UTC(2027, 1, 6, 8, 1));
    const feb7 = new Date(Date.UTC(2027, 1, 7, 8, 1));
    const feb13 = new Date(Date.UTC(2027, 1, 13, 8, 1));

    const [placement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_PETDEX,
        name: "Petdex Web",
        url: "https://petdex.internal",
        kind: "web",
        mode: "auto",
        locale: null,
        style: DEFAULT_CARD_STYLE,
        showBrand: true,
        isActive: true,
      })
      .returning();

    const insertedLaunches = await db
      .insert(launches)
      .values([
        {
          slug: "already-finished",
          name: "Already Finished",
          launchAt: pastEnded,
          recapHours: 24,
          status: "published",
        },
        {
          slug: "distilled",
          name: "Distilled",
          logoUrl: "https://blob.example/distilled.png",
          coverUrl: "https://blob.example/distilled-cover.png",
          accentColor: "#f59e0b",
          websiteUrl: "https://distilled.dev",
          teaserUrl: "https://ph.com/teaser/distilled",
          productHuntUrl: "https://producthunt.com/posts/distilled",
          launchAt: feb6,
          teaserDays: null,
          recapHours: 0,
          priority: 2,
          status: "published",
          createdBy: "secret@crafter.run",
        },
        {
          slug: "openhero",
          name: "openhero",
          launchAt: feb7,
          teaserDays: 5,
          recapHours: null,
          priority: 1,
          status: "published",
          createdBy: "secret@crafter.run",
        },
        {
          slug: "excluded-app",
          name: "Excluded App",
          launchAt: feb13,
          status: "published",
        },
        {
          slug: "draft-app",
          name: "Draft App",
          launchAt: feb6,
          status: "draft",
        },
        {
          slug: "paused-app",
          name: "Paused App",
          launchAt: feb6,
          status: "paused",
        },
      ])
      .returning();

    const bySlug = new Map(insertedLaunches.map((l) => [l.slug, l]));
    const distilled = bySlug.get("distilled");
    const openhero = bySlug.get("openhero");
    const excluded = bySlug.get("excluded-app");
    if (!placement || !distilled || !openhero || !excluded) {
      throw new Error("Fixture insertion failed");
    }

    await db.insert(launchTranslations).values([
      {
        launchId: distilled.id,
        locale: "es",
        tagline: "Resume tus lecturas",
        description: "Descripcion ES",
      },
      {
        launchId: distilled.id,
        locale: "en",
        tagline: "Summarize your reads",
        description: "Description EN",
      },
      {
        launchId: openhero.id,
        locale: "es",
        tagline: "Heroe open source",
        description: null,
      },
      {
        launchId: openhero.id,
        locale: "en",
        tagline: "Open source hero",
        description: null,
      },
    ]);

    await db.insert(launchPlacementExclusions).values({
      placementId: placement.id,
      launchId: excluded.id,
    });

    const cacheCalls: CacheSetterOptions[] = [];
    const res = await handlePlacementRequest({
      db,
      key: KEY_PETDEX,
      siteOrigin: SITE_ORIGIN,
      now: NOW,
      setCache: (opts) => cacheCalls.push(opts),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(res.headers.get("Access-Control-Allow-Credentials")).toBeNull();
    expect(cacheCalls).toEqual([
      { maxAge: 60, swr: 300, tags: ["launches", `placement:${KEY_PETDEX}`] },
    ]);

    const bodyText = await res.text();
    expect(bodyText).not.toContain("secret@crafter.run");
    expect(bodyText).not.toContain("already-finished");
    expect(bodyText).not.toContain("draft-app");
    expect(bodyText).not.toContain("paused-app");
    expect(bodyText).not.toContain("excluded-app");
    expect(bodyText).not.toContain("productHuntUrl");
    expect(bodyText).not.toContain("petdex.internal");

    const payload = JSON.parse(bodyText) as PlacementPayload;
    expect(payload.version).toBe(1);
    expect(payload.key).toBe(KEY_PETDEX);
    expect(payload.locale).toBe("auto");
    expect(payload.rotation).toEqual({ mode: "carousel", intervalMs: 8000 });
    expect(payload.brand).toEqual({
      name: "Crafter Station",
      url: "https://crafter.run/",
      logoLightUrl: `${SITE_ORIGIN}/brand/icon-light.svg`,
      logoDarkUrl: `${SITE_ORIGIN}/brand/icon-dark.svg`,
    });

    expect(payload.launches).toHaveLength(2);
    const [first, second] = payload.launches;
    expect(first?.slug).toBe("distilled");
    expect(first?.teaserAt).toBe(feb6.getTime() - 3 * DAY_MS);
    expect(first?.launchAt).toBe(feb6.getTime());
    expect(first?.liveUntil).toBe(feb6.getTime() + 24 * HOUR_MS);
    expect(first?.recapUntil).toBe(feb6.getTime() + 24 * HOUR_MS);
    expect(first?.href).toBe(`${SITE_ORIGIN}/go/${KEY_PETDEX}/distilled`);
    expect(first?.copy).toEqual({
      es: { tagline: "Resume tus lecturas", description: "Descripcion ES" },
      en: { tagline: "Summarize your reads", description: "Description EN" },
    });

    expect(second?.slug).toBe("openhero");
    expect(second?.teaserAt).toBe(feb7.getTime() - 5 * DAY_MS);
    expect(second?.liveUntil).toBe(feb7.getTime() + 24 * HOUR_MS);
    expect(second?.recapUntil).toBe(feb7.getTime() + 48 * HOUR_MS);
  });

  test("caps returned launches at 20 and fits 10 realistic launches well within 4 KB gzip", async () => {
    const db = await setupDb();
    await db.insert(placements).values({
      publicKey: KEY_LIMIT,
      name: "Limit",
      style: DEFAULT_CARD_STYLE,
    });

    const base = Date.UTC(2027, 1, 6, 8, 1);
    for (let i = 0; i < 25; i++) {
      const [inserted] = await db
        .insert(launches)
        .values({
          slug: `crafter-product-${String(i + 1).padStart(2, "0")}`,
          name: `Crafter Product ${i + 1}`,
          logoUrl: `https://blob.vercel-storage.com/launches/logo-${i + 1}.webp`,
          coverUrl: `https://blob.vercel-storage.com/launches/cover-${i + 1}.webp`,
          accentColor: "#f59e0b",
          launchAt: new Date(base + i * 2 * DAY_MS),
          priority: i % 3,
          status: "published",
        })
        .returning();
      if (inserted) {
        await db.insert(launchTranslations).values([
          {
            launchId: inserted.id,
            locale: "es",
            tagline: `Herramienta numero ${i + 1} para equipos`,
            description: null,
          },
          {
            launchId: inserted.id,
            locale: "en",
            tagline: `Productivity tool number ${i + 1} for teams`,
            description: null,
          },
        ]);
      }
    }

    const payload = await getPlacementPayload(db, KEY_LIMIT, SITE_ORIGIN, NOW);
    expect(payload?.launches).toHaveLength(20);
    expect(payload?.launches[0]?.slug).toBe("crafter-product-01");
    expect(payload?.launches[19]?.slug).toBe("crafter-product-20");

    if (payload !== null) {
      const tenPayload: PlacementPayload = {
        ...payload,
        launches: payload.launches.slice(0, 10),
      };
      const gzipBytes = Bun.gzipSync(
        new TextEncoder().encode(JSON.stringify(tenPayload)),
      );
      expect(gzipBytes.byteLength).toBeLessThanOrEqual(4 * 1024);

      const selection = selectCards(payload, base + 2 * HOUR_MS);
      expect(selection.current).toHaveLength(1);
      expect(selection.current[0]?.phase).toBe("live");
      expect(selection.current[0]?.launch.slug).toBe("crafter-product-01");
      expect(selection.next?.slug).toBe("crafter-product-02");
    }
  });

  test("respects selected mode and exclusions together", async () => {
    const db = await setupDb();
    const t = new Date(Date.UTC(2027, 1, 13, 8, 1));

    const [placement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_SELECTED,
        name: "Selected Site",
        mode: "selected",
        locale: "es",
        style: DEFAULT_CARD_STYLE,
        showBrand: false,
      })
      .returning();

    const rows = await db
      .insert(launches)
      .values([
        { slug: "chosen", name: "Chosen", launchAt: t, status: "published" },
        {
          slug: "chosen-but-excluded",
          name: "Chosen Excluded",
          launchAt: t,
          status: "published",
        },
        {
          slug: "not-chosen",
          name: "Not Chosen",
          launchAt: t,
          status: "published",
        },
        {
          slug: "chosen-draft",
          name: "Chosen Draft",
          launchAt: t,
          status: "draft",
        },
      ])
      .returning();

    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    const chosen = bySlug.get("chosen");
    const chosenExcluded = bySlug.get("chosen-but-excluded");
    const chosenDraft = bySlug.get("chosen-draft");
    if (!placement || !chosen || !chosenExcluded || !chosenDraft) {
      throw new Error("Fixture insertion failed");
    }

    await db.insert(placementLaunches).values([
      { placementId: placement.id, launchId: chosen.id },
      { placementId: placement.id, launchId: chosenExcluded.id },
      { placementId: placement.id, launchId: chosenDraft.id },
    ]);

    await db.insert(launchPlacementExclusions).values({
      placementId: placement.id,
      launchId: chosenExcluded.id,
    });

    const payload = await getPlacementPayload(
      db,
      KEY_SELECTED,
      SITE_ORIGIN,
      NOW,
    );
    expect(payload?.locale).toBe("es");
    expect(payload?.brand).toBeNull();
    expect(payload?.launches.map((l) => l.slug)).toEqual(["chosen"]);
  });

  test("returns empty launch list when global settings.isPaused or placement.isActive is false", async () => {
    const db = await setupDb();
    const t = new Date(Date.UTC(2027, 1, 6, 8, 1));

    await db.insert(placements).values([
      {
        publicKey: KEY_ACTIVE,
        name: "Active",
        style: DEFAULT_CARD_STYLE,
        isActive: true,
      },
      {
        publicKey: KEY_INACTIVE,
        name: "Inactive",
        style: DEFAULT_CARD_STYLE,
        isActive: false,
      },
    ]);
    await db.insert(launches).values({
      slug: "distilled",
      name: "Distilled",
      launchAt: t,
      status: "published",
    });

    const inactive = await getPlacementPayload(
      db,
      KEY_INACTIVE,
      SITE_ORIGIN,
      NOW,
    );
    expect(inactive?.launches).toEqual([]);

    await db.update(settings).set({ isPaused: true }).where(eq(settings.id, 1));

    const paused = await getPlacementPayload(db, KEY_ACTIVE, SITE_ORIGIN, NOW);
    expect(paused?.launches).toEqual([]);
  });

  test("sanitizes hostile URLs, invalid colors, invalid style enums, and rejects SQL-like keys before querying", async () => {
    const db = await setupDb();
    const t = new Date(Date.UTC(2027, 1, 6, 8, 1));

    await db.insert(placements).values({
      publicKey: KEY_HOSTILE,
      name: "Hostile",
      style: {
        ...DEFAULT_CARD_STYLE,
        format: "<script>" as never,
        accentColor: "red; background:url(javascript:alert(1))",
        radius: 9999,
      },
      showBrand: true,
    });

    await db
      .update(settings)
      .set({
        brandUrl: "javascript:alert(1)",
        brandLogoLightUrl: "https://user:pass@evil.example/logo.png",
        brandLogoDarkUrl: "data:image/svg+xml,<svg onload=alert(1)>",
      })
      .where(eq(settings.id, 1));

    await db.insert(launches).values({
      slug: "xss-check",
      name: "<img src=x onerror=alert(1)>",
      logoUrl: "javascript:alert(1)",
      coverUrl: "http://insecure.example/cover.png",
      accentColor: "#FFF",
      launchAt: t,
      status: "published",
    });

    const payload = await getPlacementPayload(
      db,
      KEY_HOSTILE,
      SITE_ORIGIN,
      NOW,
    );
    expect(payload).not.toBeNull();
    expect(payload?.style.format).toBe(DEFAULT_CARD_STYLE.format);
    expect(payload?.style.accentColor).toBeNull();
    expect(payload?.style.radius).toBe(32);
    expect(payload?.brand?.url).toBe("https://crafter.run/");
    expect(payload?.brand?.logoLightUrl).toBe(
      `${SITE_ORIGIN}/brand/icon-light.svg`,
    );
    expect(payload?.brand?.logoDarkUrl).toBe(
      `${SITE_ORIGIN}/brand/icon-dark.svg`,
    );

    const launch = payload?.launches[0];
    expect(launch?.logoUrl).toBeNull();
    expect(launch?.coverUrl).toBeNull();
    expect(launch?.accentColor).toBeNull();

    const sqliRes = await handlePlacementRequest({
      db,
      key: "petdex' OR 1=1--",
      siteOrigin: SITE_ORIGIN,
      now: NOW,
    });
    expect(sqliRes.status).toBe(404);
  });
});

test("only Luma originals go through the Luma resizer", () => {
  const resized = smallerCover("https://images.lumacdn.com/uploads/a.png");
  expect(resized).toBe(
    "https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=scale-down,quality=80,width=1080/uploads/a.png",
  );
  expect(smallerCover(resized)).toBe(resized);
  expect(smallerCover("https://example.com/a.png")).toBe(
    "https://example.com/a.png",
  );
  expect(smallerCover(null)).toBeNull();
});
