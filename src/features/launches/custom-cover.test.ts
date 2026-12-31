import { afterAll, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { eq } from "drizzle-orm";
import { render } from "takumi-js";
import { planSync } from "@/features/launch-sync/plan-sync";
import { MediaError, readImage, storeCover } from "@/features/media/media";
import { MEDIA_PATH } from "@/features/media/media-path";
import { getPlacementPayload } from "@/features/public-api/get-placement-payload";
import { launches, media, placements } from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { customCoverInput, setCustomCover } from "./custom-cover";
import { listLaunches } from "./launches";

const { db, close } = await createTestDatabase();
afterAll(close);

const KEY = "CustomCover00001";
const origin = "https://launchcard.crafter.run";
const signalsCover = "https://example.com/cover.png";

async function shownCover() {
  const payload = await getPlacementPayload(db, KEY, origin);
  return payload?.launches[0]?.coverUrl;
}

test("the chosen cover wins over Signals, survives a sync and can be undone", async () => {
  await db.insert(placements).values({
    publicKey: KEY,
    name: "Card",
    style: DEFAULT_CARD_STYLE,
  });
  const [launch] = await db
    .insert(launches)
    .values({
      slug: "petdex",
      name: "Petdex",
      coverUrl: signalsCover,
      websiteUrl: "https://petdex.dev",
      launchAt: new Date(Date.now() + 86_400_000),
      status: "published",
    })
    .returning();
  if (!launch) throw new Error("Fixture insertion failed");
  expect(await shownCover()).toBe(signalsCover);

  await setCustomCover(db, {
    id: launch.id,
    coverUrl: "/backgrounds/fox.webp",
  });
  expect(await shownCover()).toBe(`${origin}/backgrounds/fox.webp`);

  const { update } = planSync({
    feed: [
      {
        id: "lch_1",
        slug: "petdex",
        name: "Petdex",
        logoUrl: null,
        coverUrl: "https://example.com/new.png",
        accentColor: null,
        websiteUrl: "https://petdex.dev",
        teaserUrl: null,
        productHuntUrl: null,
        launchAt: launch.launchAt,
        eventAt: null,
        eventUrl: null,
        teaserDays: null,
        recapHours: null,
        priority: 0,
        copy: {
          es: { tagline: "Hola", description: null },
          en: { tagline: "Hi", description: null },
        },
      } as unknown as Parameters<typeof planSync>[0]["feed"][number],
    ],
    local: await listLaunches(db),
    timing: { liveHours: 24, recapHours: 24 },
    siteOrigin: origin,
    now: Date.now(),
  });
  expect(update[0]?.fields.coverUrl).toBe("https://example.com/new.png");
  expect(update[0]?.fields).not.toHaveProperty("customCoverUrl");

  await setCustomCover(db, { id: launch.id });
  expect(await shownCover()).toBe(signalsCover);
});

test("only suggestions and uploaded images are accepted", () => {
  const id = crypto.randomUUID();
  const accepts = (coverUrl?: string) =>
    customCoverInput.safeParse({ id, coverUrl }).success;
  expect(accepts()).toBe(true);
  expect(accepts("/backgrounds/silk.webp")).toBe(true);
  expect(accepts(`/media/${"a".repeat(64)}.webp`)).toBe(true);
  expect(accepts("/backgrounds/other.webp")).toBe(false);
  expect(accepts("https://evil.test/a.png")).toBe(false);
  expect(accepts("javascript:alert(1)")).toBe(false);
});

test("uploads are redrawn as WebP and kept while a product uses them", async () => {
  const png = async (width: number, height: number) =>
    new Uint8Array(await render("x", { width, height, format: "png" }));
  const path = await storeCover(db, await png(600, 300));
  const id = path.match(MEDIA_PATH)?.[1] ?? "";
  const stored = Buffer.from((await readImage(db, id)) ?? []);
  expect(stored.subarray(8, 12).toString()).toBe("WEBP");

  await db.update(launches).set({ customCoverUrl: path });
  await db
    .update(media)
    .set({ createdAt: new Date(Date.now() - 3 * 86_400_000) });
  await storeCover(db, await png(500, 500));
  expect(await readImage(db, id)).not.toBeNull();

  await db.update(launches).set({ customCoverUrl: null });
  await storeCover(db, await png(500, 500));
  const kept = await db.select().from(media).where(eq(media.id, id));
  expect(kept).toHaveLength(0);

  expect(
    storeCover(db, new TextEncoder().encode("<svg></svg>")),
  ).rejects.toThrow(MediaError);
});
