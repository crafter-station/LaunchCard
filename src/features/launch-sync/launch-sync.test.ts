import { afterAll, beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { listLaunches } from "@/features/launches/launches";
import { launches, launchTranslations, settings } from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { fetchLaunchFeed } from "./launch-feed";
import { planSync } from "./plan-sync";
import { claimSync, syncLaunches } from "./sync-launches";

const ORIGIN = "https://launchcard.crafter.run";
const LAUNCH_AT = "2027-01-03T08:01:00.000Z";
const petdex = {
  id: "lch_ede5fdc9be91",
  slug: "petdex",
  name: "Petdex",
  logoUrl: `${ORIGIN}/media/logo.webp`,
  coverUrl: "https://images.lumacdn.com/cover.png",
  accentColor: "#ffe259",
  websiteUrl: "https://petdex.dev",
  teaserUrl: null,
  productHuntUrl: null,
  launchAt: LAUNCH_AT,
  eventAt: null,
  eventUrl: null,
  teaserDays: null,
  recapHours: null,
  liveHours: 24,
  priority: 0,
  copy: { es: { tagline: "Hola", description: null }, en: null },
  updatedAt: "2026-12-30T19:49:13.671Z",
};

const { db, close } = await createTestDatabase();
beforeEach(async () => {
  await db.delete(launches);
});
afterAll(close);

const read = (body: unknown, status = 200) =>
  fetchLaunchFeed(async () => Response.json(body, { status }));
const readItems = (...items: unknown[]) =>
  read({ schemaVersion: 1, generatedAt: LAUNCH_AT, launches: items });

async function addLocal(values: Partial<typeof launches.$inferInsert> = {}) {
  const [row] = await db
    .insert(launches)
    .values({
      slug: "petdex",
      name: "Petdex",
      logoUrl: "/media/logo.webp",
      coverUrl: petdex.coverUrl,
      accentColor: petdex.accentColor,
      websiteUrl: petdex.websiteUrl,
      launchAt: new Date(LAUNCH_AT),
      status: "published",
      ...values,
    })
    .returning();
  if (!row) throw new Error("Insert returned no row");
  await db
    .insert(launchTranslations)
    .values({ launchId: row.id, locale: "es", tagline: "Hola" });
  return row;
}

async function plan(items: unknown[], now = Date.parse(LAUNCH_AT)) {
  return planSync({
    feed: await readItems(...items),
    local: await listLaunches(db),
    timing: { liveHours: 24, recapHours: 24 },
    siteOrigin: ORIGIN,
    now,
  });
}

test("reads the published contract", async () => {
  const [launch] = await readItems(petdex);
  expect(launch?.launchAt).toEqual(new Date(LAUNCH_AT));
  expect(launch?.copy.en).toBeNull();
});

test("a broken feed is refused as a whole", async () => {
  const broken = [
    read({ schemaVersion: 2, launches: [petdex] }),
    read({ error: "down" }, 503),
    readItems(petdex, { ...petdex, id: "lch_other" }),
    readItems(petdex, { ...petdex, slug: "../admin", id: "lch_other" }),
    readItems({ ...petdex, websiteUrl: "javascript:alert(1)" }),
    fetchLaunchFeed(async () => new Response("{")),
  ];
  for (const result of await Promise.allSettled(broken)) {
    expect(result.status).toBe("rejected");
  }
});

test("an existing launch is linked by slug and keeps its id", async () => {
  const local = await addLocal();
  const { create, update } = await plan([petdex]);
  expect(create).toEqual([]);
  expect(update.map(({ launch }) => launch.id)).toEqual([local.id]);
  expect(update[0]?.changed).toEqual(["externalId"]);
});

test("a linked launch is followed when its slug changes", async () => {
  await addLocal({ externalId: petdex.id });
  expect((await plan([petdex])).update).toEqual([]);
  const { create, update } = await plan([{ ...petdex, slug: "petdex-app" }]);
  expect(create).toEqual([]);
  expect(update[0]?.changed).toEqual(["slug"]);
});

test("a launch recreated under another id keeps its card", async () => {
  const local = await addLocal({ externalId: "lch_old" });
  const { create, update } = await plan([petdex]);
  expect(create).toEqual([]);
  expect(update[0]?.launch.id).toBe(local.id);
  expect(update[0]?.changed).toEqual(["externalId"]);
});

test("a sync writes the feed once and then has nothing to do", async () => {
  const local = await addLocal({ priority: 5 });
  const feed = await readItems(
    { ...petdex, copy: { ...petdex.copy, en: { ...petdex.copy.es } } },
    { ...petdex, id: "lch_new", slug: "maca", name: "Maca" },
  );
  const sync = () => syncLaunches(db, ORIGIN, async () => feed);
  expect(await sync()).toBe(true);
  const saved = await listLaunches(db);
  expect(saved.map(({ slug }) => slug)).toEqual(["maca", "petdex"]);
  expect(saved[1]).toMatchObject({
    id: local.id,
    externalId: petdex.id,
    priority: 0,
    taglineEn: "Hola",
  });
  expect(saved[0]).toMatchObject({ status: "published", taglineEs: "Hola" });
  expect(await sync()).toBe(false);

  expect(await syncLaunches(db, ORIGIN, async () => [])).toBe(true);
  expect((await listLaunches(db)).map(({ status }) => status)).toEqual([
    "paused",
    "paused",
  ]);
});

test("a failed feed changes nothing", async () => {
  await addLocal({ externalId: petdex.id });
  const failing = async () => {
    throw new Error("API is down");
  };
  expect(syncLaunches(db, ORIGIN, failing)).rejects.toThrow("API is down");
  expect((await listLaunches(db))[0]?.status).toBe("published");
});

test("only one visit every five minutes starts a sync", async () => {
  await db.update(settings).set({ launchesSyncedAt: null });
  const claims = await Promise.all([claimSync(db), claimSync(db)]);
  expect(claims.toSorted()).toEqual([false, true]);
  await db
    .update(settings)
    .set({ launchesSyncedAt: sql`now() - interval '6 minutes'` });
  expect(await claimSync(db)).toBe(true);
  expect(await claimSync(db)).toBe(false);
});

test("launches the feed does not manage are left alone", async () => {
  await addLocal();
  const { pause, onlyLocal } = await plan([]);
  expect(pause).toEqual([]);
  expect(onlyLocal).toHaveLength(1);
});

test("a withdrawn launch is paused, but a finished one is kept", async () => {
  await addLocal({ externalId: petdex.id });
  expect((await plan([])).pause).toHaveLength(1);
  const finished = Date.parse(LAUNCH_AT) + 48 * 3_600_000;
  expect((await plan([], finished)).pause).toEqual([]);
  await db
    .update(launches)
    .set({ status: "draft" })
    .where(eq(launches.externalId, petdex.id));
  expect((await plan([])).pause).toEqual([]);
});
