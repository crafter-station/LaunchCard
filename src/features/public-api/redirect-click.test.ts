import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { eq } from "drizzle-orm";
import {
  launches,
  launchPlacementExclusions,
  metricsDaily,
  placements,
} from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { handleGoRequest, parseGoPath } from "./redirect-click";

const HOUR_MS = 3_600_000;
const KEY_PETDEX = "PetdexGo00000001";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

const { db, close } = await createTestDatabase();

beforeEach(async () => {
  await db.delete(placements);
  await db.delete(launches);
});

afterAll(close);

async function setupDb() {
  return db;
}

describe("GET /go/:key/:launch?", () => {
  test("parses valid paths and rejects malformed keys, slugs, or extra segments", () => {
    expect(parseGoPath(KEY_PETDEX)).toEqual({ key: KEY_PETDEX, slug: null });
    expect(parseGoPath(`${KEY_PETDEX}/distilled`)).toEqual({
      key: KEY_PETDEX,
      slug: "distilled",
    });
    expect(parseGoPath(undefined)).toBeNull();
    expect(parseGoPath("short")).toBeNull();
    expect(parseGoPath(`${KEY_PETDEX}/Bad_Slug`)).toBeNull();
    expect(parseGoPath(`${KEY_PETDEX}/distilled/extra`)).toBeNull();
  });

  test("redirects to teaserUrl before launch, productHuntUrl after, websiteUrl as fallback, and adds UTMs + counts click via waitUntil", async () => {
    const db = await setupDb();
    const launchAt = new Date(Date.UTC(2027, 1, 6, 8, 1));

    const [placement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_PETDEX,
        name: "Petdex",
        kind: "web",
        style: DEFAULT_CARD_STYLE,
      })
      .returning();

    const [distilled] = await db
      .insert(launches)
      .values({
        slug: "distilled",
        name: "Distilled",
        teaserUrl: "https://www.producthunt.com/products/distilled",
        productHuntUrl: "https://www.producthunt.com/posts/distilled",
        websiteUrl: "https://distilled.dev",
        launchAt,
        status: "published",
      })
      .returning();

    const [fallbackOnly] = await db
      .insert(launches)
      .values({
        slug: "fallback-app",
        name: "Fallback",
        websiteUrl: "https://fallback.dev/home",
        launchAt,
        status: "published",
      })
      .returning();

    if (!placement || !distilled || !fallbackOnly) {
      throw new Error("Fixture insertion failed");
    }

    const pending: Promise<unknown>[] = [];
    const beforeNow = new Date(launchAt.getTime() - 2 * HOUR_MS);
    const teaserRes = await handleGoRequest({
      db,
      path: `${KEY_PETDEX}/distilled`,
      headers: new Headers({ "user-agent": BROWSER_UA }),
      now: beforeNow,
      schedule: (p) => pending.push(p),
    });

    expect(teaserRes.status).toBe(302);
    expect(teaserRes.headers.get("Cache-Control")).toBe("no-store");
    expect(teaserRes.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(teaserRes.headers.get("Location")).toBe(
      "https://www.producthunt.com/products/distilled?utm_source=launchcard&utm_medium=web&utm_campaign=distilled",
    );

    const liveNow = new Date(launchAt.getTime() + 2 * HOUR_MS);
    const liveRes = await handleGoRequest({
      db,
      path: `${KEY_PETDEX}/distilled`,
      headers: new Headers({ "user-agent": BROWSER_UA }),
      now: liveNow,
      schedule: (p) => pending.push(p),
    });
    expect(liveRes.status).toBe(302);
    expect(liveRes.headers.get("Location")).toBe(
      "https://www.producthunt.com/posts/distilled?utm_source=launchcard&utm_medium=web&utm_campaign=distilled",
    );

    const fallbackRes = await handleGoRequest({
      db,
      path: `${KEY_PETDEX}/fallback-app`,
      headers: new Headers({ "user-agent": BROWSER_UA }),
      now: liveNow,
      schedule: (p) => pending.push(p),
    });
    expect(fallbackRes.status).toBe(302);
    expect(fallbackRes.headers.get("Location")).toBe(
      "https://fallback.dev/home?utm_source=launchcard&utm_medium=web&utm_campaign=fallback-app",
    );

    await Promise.all(pending);

    const rows = await db
      .select()
      .from(metricsDaily)
      .where(eq(metricsDaily.placementId, placement.id));
    const distilledRow = rows.find((r) => r.launchId === distilled.id);
    const fallbackRow = rows.find((r) => r.launchId === fallbackOnly.id);
    expect(distilledRow?.clicks).toBe(2);
    expect(distilledRow?.impressions).toBe(0);
    expect(fallbackRow?.clicks).toBe(1);
  });

  test("resolves current launch with selectCards when slug is omitted (/go/:key)", async () => {
    const db = await setupDb();
    const feb6 = new Date(Date.UTC(2027, 1, 6, 8, 1));
    const feb7 = new Date(Date.UTC(2027, 1, 7, 8, 1));

    await db.insert(placements).values({
      publicKey: KEY_PETDEX,
      name: "README",
      kind: "readme",
      style: DEFAULT_CARD_STYLE,
    });

    await db.insert(launches).values([
      {
        slug: "distilled",
        name: "Distilled",
        productHuntUrl: "https://www.producthunt.com/posts/distilled",
        launchAt: feb6,
        status: "published",
      },
      {
        slug: "openhero",
        name: "openhero",
        teaserUrl: "https://www.producthunt.com/products/openhero",
        productHuntUrl: "https://www.producthunt.com/posts/openhero",
        launchAt: feb7,
        status: "published",
      },
    ]);

    const res = await handleGoRequest({
      db,
      path: KEY_PETDEX,
      headers: new Headers({ "user-agent": BROWSER_UA }),
      now: new Date(feb6.getTime() + HOUR_MS),
      schedule: () => {},
    });

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe(
      "https://www.producthunt.com/posts/distilled?utm_source=launchcard&utm_medium=readme&utm_campaign=distilled",
    );
  });

  test("opens what the image shows: the next launch, the announced one first, or the brand", async () => {
    await db.insert(placements).values({
      publicKey: KEY_PETDEX,
      name: "Petdex",
      kind: "readme",
      style: DEFAULT_CARD_STYLE,
    });
    const launchAt = new Date(Date.UTC(2027, 1, 6, 8, 1));
    const go = async (now: Date, teaserFirst = false) => {
      const response = await handleGoRequest({
        db,
        path: KEY_PETDEX,
        teaserFirst,
        headers: new Headers({ "user-agent": BROWSER_UA }),
        now,
      });
      return new URL(response.headers.get("Location") ?? "").hostname;
    };
    expect(await go(launchAt)).toBe("crafter.run");

    await db.insert(launches).values([
      {
        slug: "distilled",
        name: "Distilled",
        websiteUrl: "https://distilled.dev",
        launchAt,
        status: "published",
      },
      {
        slug: "openhero",
        name: "openhero",
        websiteUrl: "https://openhero.art",
        launchAt: new Date(launchAt.getTime() + 24 * HOUR_MS),
        status: "published",
      },
    ]);
    const monthBefore = new Date(launchAt.getTime() - 30 * 24 * HOUR_MS);
    expect(await go(monthBefore)).toBe("distilled.dev");
    expect(await go(monthBefore, true)).toBe("crafter.run");

    const live = new Date(launchAt.getTime() + HOUR_MS);
    expect(await go(live)).toBe("distilled.dev");
    expect(await go(live, true)).toBe("openhero.art");

    await db.delete(launches).where(eq(launches.slug, "openhero"));
    expect(await go(live, true)).toBe("distilled.dev");
  });

  test("still redirects bots and prefetch requests but does not count them", async () => {
    const db = await setupDb();
    const launchAt = new Date(Date.UTC(2027, 1, 6, 8, 1));

    const [placement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_PETDEX,
        name: "Petdex",
        style: DEFAULT_CARD_STYLE,
      })
      .returning();

    await db.insert(launches).values({
      slug: "distilled",
      name: "Distilled",
      productHuntUrl: "https://www.producthunt.com/posts/distilled",
      launchAt,
      status: "published",
    });

    const pending: Promise<unknown>[] = [];
    for (const headers of [
      new Headers({
        "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)",
      }),
      new Headers({ "user-agent": "curl/8.4.0" }),
      new Headers({ "user-agent": "" }),
      new Headers({ "user-agent": BROWSER_UA, "sec-purpose": "prefetch" }),
    ]) {
      const res = await handleGoRequest({
        db,
        path: `${KEY_PETDEX}/distilled`,
        headers,
        now: new Date(launchAt.getTime() + HOUR_MS),
        schedule: (p) => pending.push(p),
      });
      expect(res.status).toBe(302);
    }

    expect(pending).toHaveLength(0);
    if (placement) {
      const rows = await db
        .select()
        .from(metricsDaily)
        .where(eq(metricsDaily.placementId, placement.id));
      expect(rows).toHaveLength(0);
    }
  });

  test("returns 404 for unsafe DB URLs, missing URLs, drafts, or excluded launches", async () => {
    const db = await setupDb();
    const launchAt = new Date(Date.UTC(2027, 1, 6, 8, 1));

    const [placement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_PETDEX,
        name: "Petdex",
        style: DEFAULT_CARD_STYLE,
      })
      .returning();

    const rows = await db
      .insert(launches)
      .values([
        {
          slug: "unsafe-js",
          name: "Unsafe",
          productHuntUrl: "javascript:alert(1)",
          launchAt,
          status: "published",
        },
        {
          slug: "unsafe-http",
          name: "Insecure",
          productHuntUrl: "http://example.com/ph",
          launchAt,
          status: "published",
        },
        {
          slug: "unsafe-creds",
          name: "Creds",
          productHuntUrl: "https://user:pass@evil.example/ph",
          launchAt,
          status: "published",
        },
        {
          slug: "no-url",
          name: "No URL",
          launchAt,
          status: "published",
        },
        {
          slug: "draft-launch",
          name: "Draft",
          productHuntUrl: "https://www.producthunt.com/posts/draft",
          launchAt,
          status: "draft",
        },
        {
          slug: "excluded-launch",
          name: "Excluded",
          productHuntUrl: "https://www.producthunt.com/posts/excluded",
          launchAt,
          status: "published",
        },
      ])
      .returning();

    const excluded = rows.find((r) => r.slug === "excluded-launch");
    if (placement && excluded) {
      await db.insert(launchPlacementExclusions).values({
        placementId: placement.id,
        launchId: excluded.id,
      });
    }

    for (const slug of [
      "unsafe-js",
      "unsafe-http",
      "unsafe-creds",
      "no-url",
      "draft-launch",
      "excluded-launch",
    ]) {
      const res = await handleGoRequest({
        db,
        path: `${KEY_PETDEX}/${slug}`,
        headers: new Headers({ "user-agent": BROWSER_UA }),
        now: new Date(launchAt.getTime() + HOUR_MS),
      });
      expect(res.status).toBe(404);
    }
  });
});
