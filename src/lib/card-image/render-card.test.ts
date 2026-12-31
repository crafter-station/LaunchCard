import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { eq } from "drizzle-orm";
import type { CacheSetterOptions } from "@/features/public-api/get-placement-payload";
import type { Database } from "@/lib/db/client";
import {
  launches,
  launchTranslations,
  placements,
  settings,
} from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { handleCardImageRequest, parseCardQuery } from "./render-card";
import {
  type FetchLike,
  fetchSafeImage,
  hasAllowedImageMagicBytes,
  isAllowedCardImageUrl,
} from "./safe-image";

const SITE_ORIGIN = "https://launchcard.crafter.run";
const KEY_CARD = "CardPng000000001";
const KEY_MISSING = "CardMissing00001";
const NOW = new Date(Date.UTC(2027, 1, 6, 12, 0));

// Minimal valid 1x1 PNG (67 bytes)
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44,
  0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d,
  0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

const { db, close } = await createTestDatabase();

beforeEach(async () => {
  await db.delete(placements);
  await db.delete(launches);
  await db
    .update(settings)
    .set({ isPaused: false, rotationMode: "carousel" })
    .where(eq(settings.id, 1));
});

afterAll(close);

describe("SSRF-safe image fetcher", () => {
  test("allows only the site, Vercel Blob and Luma images", () => {
    expect(
      isAllowedCardImageUrl(
        "https://abc123.public.blob.vercel-storage.com/logo.png",
        SITE_ORIGIN,
      ),
    ).toBe(true);
    expect(
      isAllowedCardImageUrl(`${SITE_ORIGIN}/brand/logo.png`, SITE_ORIGIN),
    ).toBe(true);

    expect(
      isAllowedCardImageUrl("https://images.lumacdn.com/a.png", SITE_ORIGIN),
    ).toBe(true);

    const blocked = [
      "http://images.lumacdn.com/a.png",
      "https://evil.images.lumacdn.com/a.png",
      "https://images.lumacdn.com.evil.test/a.png",
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:4330/secret",
      "http://localhost:4330/secret",
      "https://evil.example/logo.png",
      "https://public.blob.vercel-storage.com/logo.png",
      "https://abc.public.blob.vercel-storage.com.evil.test/logo.png",
      "https://user:pass@abc.public.blob.vercel-storage.com/logo.png",
      "http://abc.public.blob.vercel-storage.com/logo.png",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
    ];
    for (const url of blocked) {
      expect(isAllowedCardImageUrl(url, SITE_ORIGIN)).toBe(false);
    }
  });

  test("enforces redirect:error, MIME allowlist, size limit, and magic bytes", async () => {
    const validUrl = "https://abc123.public.blob.vercel-storage.com/logo.png";
    let capturedRedirect: RequestRedirect | undefined;

    const okFetch: FetchLike = async (_input, init) => {
      capturedRedirect = init?.redirect;
      return new Response(TINY_PNG, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    };
    const loaded = await fetchSafeImage(validUrl, SITE_ORIGIN, {
      fetchImpl: okFetch,
    });
    expect(capturedRedirect).toBe("error");
    expect(loaded).not.toBeNull();
    expect(loaded?.byteLength).toBe(TINY_PNG.byteLength);

    const svgFetch: FetchLike = async () =>
      new Response("<svg onload=alert(1)></svg>", {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
      });
    expect(
      await fetchSafeImage(validUrl, SITE_ORIGIN, { fetchImpl: svgFetch }),
    ).toBeNull();

    const spoofedFetch: FetchLike = async () =>
      new Response("<html>not a png</html>", {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    expect(
      await fetchSafeImage(validUrl, SITE_ORIGIN, { fetchImpl: spoofedFetch }),
    ).toBeNull();

    const hugeFetch: FetchLike = async () =>
      new Response(new Uint8Array(128), {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    expect(
      await fetchSafeImage(validUrl, SITE_ORIGIN, {
        fetchImpl: hugeFetch,
        maxBytes: 64,
      }),
    ).toBeNull();

    const redirectFailFetch: FetchLike = async () => {
      throw new TypeError("redirect error");
    };
    expect(
      await fetchSafeImage(validUrl, SITE_ORIGIN, {
        fetchImpl: redirectFailFetch,
      }),
    ).toBeNull();
  });
});

describe("GET /card/:key.png", () => {
  test("rejects unknown or invalid query parameters with 400 before touching DB", async () => {
    expect(parseCardQuery(new URLSearchParams())).toEqual({
      lang: null,
      onlyTeaser: false,
    });
    expect(parseCardQuery(new URLSearchParams("lang=es"))).toEqual({
      lang: "es",
      onlyTeaser: false,
    });
    expect(parseCardQuery(new URLSearchParams("lang=en"))).toEqual({
      lang: "en",
      onlyTeaser: false,
    });
    expect(parseCardQuery(new URLSearchParams("phase=teaser&lang=en"))).toEqual(
      { lang: "en", onlyTeaser: true },
    );

    let queried = false;
    const fakeDb = {
      select: () => {
        queried = true;
        throw new Error("should not query");
      },
    } as unknown as Database;

    for (const qs of [
      "foo=1",
      "lang=fr",
      "lang=es&lang=en",
      "phase=live",
      "phase=teaser&phase=teaser",
      "lang=es&cachebust=1",
    ]) {
      const res = await handleCardImageRequest({
        db: fakeDb,
        key: KEY_CARD,
        searchParams: new URLSearchParams(qs),
        siteOrigin: SITE_ORIGIN,
        now: NOW,
      });
      expect(res.status).toBe(400);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(queried).toBe(false);
  });

  test("returns 404 with short cache for missing or malformed keys", async () => {
    const cacheCalls: CacheSetterOptions[] = [];
    const res = await handleCardImageRequest({
      db,
      key: KEY_MISSING,
      searchParams: new URLSearchParams(),
      siteOrigin: SITE_ORIGIN,
      now: NOW,
      setCache: (opts) => cacheCalls.push(opts),
    });

    expect(res.status).toBe(404);
    expect(cacheCalls).toEqual([
      { maxAge: 15, swr: 30, tags: [`placement:${KEY_MISSING}`] },
    ]);

    const badKeyRes = await handleCardImageRequest({
      db,
      key: "../etc/passwd",
      searchParams: new URLSearchParams(),
      siteOrigin: SITE_ORIGIN,
      now: NOW,
    });
    expect(badKeyRes.status).toBe(404);
  });

  test("renders PNG with 1 min cache, skips disallowed image hosts, and supports allowed Blob images", async () => {
    await db.insert(placements).values({
      publicKey: KEY_CARD,
      name: "README",
      kind: "readme",
      style: { ...DEFAULT_CARD_STYLE, theme: "marble" },
      showBrand: true,
    });

    const [distilled, openhero] = await db
      .insert(launches)
      .values([
        {
          slug: "distilled",
          name: "Distilled",
          logoUrl: "https://evil.example/ssrf.png",
          coverUrl: "https://abc123.public.blob.vercel-storage.com/cover.png",
          accentColor: "#f59e0b",
          launchAt: new Date(Date.UTC(2027, 1, 6, 8, 1)),
          status: "published",
        },
        {
          slug: "openhero",
          name: "openhero",
          launchAt: new Date(Date.UTC(2027, 1, 7, 8, 1)),
          status: "published",
        },
      ])
      .returning();

    if (!distilled || !openhero) {
      throw new Error("Fixture insertion failed");
    }

    await db.insert(launchTranslations).values([
      {
        launchId: distilled.id,
        locale: "es",
        tagline: "Resume artículos largos en notas claras",
        description: null,
      },
      {
        launchId: distilled.id,
        locale: "en",
        tagline: "Turn long reads into clear notes",
        description: null,
      },
    ]);

    const fetchedUrls: string[] = [];
    const mockFetch: FetchLike = async (input) => {
      fetchedUrls.push(String(input));
      return new Response(TINY_PNG, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    };

    const cacheCalls: CacheSetterOptions[] = [];
    const res = await handleCardImageRequest({
      db,
      key: KEY_CARD,
      searchParams: new URLSearchParams("lang=es"),
      siteOrigin: SITE_ORIGIN,
      now: NOW,
      fetchImpl: mockFetch,
      setCache: (opts) => cacheCalls.push(opts),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(cacheCalls).toEqual([
      { maxAge: 60, swr: 60, tags: ["launches", `placement:${KEY_CARD}`] },
    ]);
    // Disallowed evil.example logo must NEVER be fetched; only allowed Blob cover is fetched.
    expect(fetchedUrls).toEqual([
      "https://abc123.public.blob.vercel-storage.com/cover.png",
    ]);

    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes.byteLength).toBeGreaterThan(2_000);
    expect(hasAllowedImageMagicBytes(bytes)).toBe(true);
  });

  test("renders clean fallback PNG when no launches are active (paused)", async () => {
    await db.insert(placements).values({
      publicKey: KEY_CARD,
      name: "README",
      style: DEFAULT_CARD_STYLE,
    });
    await db.update(settings).set({ isPaused: true }).where(eq(settings.id, 1));

    const res = await handleCardImageRequest({
      db,
      key: KEY_CARD,
      searchParams: new URLSearchParams("lang=en"),
      siteOrigin: SITE_ORIGIN,
      now: NOW,
    });

    expect(res.status).toBe(200);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes.byteLength).toBeGreaterThan(1_000);
    expect(hasAllowedImageMagicBytes(bytes)).toBe(true);
  });
});
