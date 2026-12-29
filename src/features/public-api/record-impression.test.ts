import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { eq } from "drizzle-orm";
import {
  launches,
  launchPlacementExclusions,
  metricsDaily,
  placements,
  settings,
} from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import {
  handleEventRequest,
  IMPRESSION_SAMPLE_WEIGHT,
  MAX_EVENT_BODY_BYTES,
} from "./record-impression";

const KEY_PETDEX = "PetdexEvt0000001";
const KEY_INACTIVE = "InactiveEvt00001";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const NOW = new Date(Date.UTC(2027, 1, 6, 12, 0));

const { db, close } = await createTestDatabase();

beforeEach(async () => {
  await db.delete(placements);
  await db.delete(launches);
  await db.update(settings).set({ isPaused: false }).where(eq(settings.id, 1));
});

afterAll(close);

async function setupDb() {
  return db;
}

function makeEventRequest(
  body: string,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://launchcard.crafter.run/api/v1/events", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": BROWSER_UA,
      ...headers,
    },
    body,
  });
}

describe("POST /api/v1/events", () => {
  test("validates Content-Type, body size limit, and strict Zod schema", async () => {
    const db = await setupDb();

    const wrongType = await handleEventRequest({
      db,
      request: makeEventRequest("{}", { "content-type": "text/plain" }),
      now: NOW,
    });
    expect(wrongType.status).toBe(415);
    expect(
      wrongType.headers.get("Access-Control-Allow-Credentials"),
    ).toBeNull();

    const tooLarge = await handleEventRequest({
      db,
      request: makeEventRequest("x".repeat(MAX_EVENT_BODY_BYTES + 1)),
      now: NOW,
    });
    expect(tooLarge.status).toBe(413);

    const badJson = await handleEventRequest({
      db,
      request: makeEventRequest("{broken"),
      now: NOW,
    });
    expect(badJson.status).toBe(400);

    const extraField = await handleEventRequest({
      db,
      request: makeEventRequest(
        JSON.stringify({
          key: KEY_PETDEX,
          launchId: "11111111-1111-4111-8111-111111111111",
          extra: true,
        }),
      ),
      now: NOW,
    });
    expect(extraField.status).toBe(400);

    const badKey = await handleEventRequest({
      db,
      request: makeEventRequest(
        JSON.stringify({
          key: "short",
          launchId: "11111111-1111-4111-8111-111111111111",
        }),
      ),
      now: NOW,
    });
    expect(badKey.status).toBe(400);

    const badUuid = await handleEventRequest({
      db,
      request: makeEventRequest(
        JSON.stringify({
          key: KEY_PETDEX,
          launchId: "not-a-uuid",
        }),
      ),
      now: NOW,
    });
    expect(badUuid.status).toBe(400);
  });

  test("compensates 10% sampling (+10 per event) via waitUntil and returns 204 with empty body", async () => {
    const db = await setupDb();
    const [placement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_PETDEX,
        name: "Petdex",
        style: DEFAULT_CARD_STYLE,
      })
      .returning();

    const [launch] = await db
      .insert(launches)
      .values({
        slug: "distilled",
        name: "Distilled",
        launchAt: NOW,
        status: "published",
      })
      .returning();

    if (!placement || !launch) {
      throw new Error("Fixture insertion failed");
    }

    const pending: Promise<unknown>[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await handleEventRequest({
        db,
        request: makeEventRequest(
          JSON.stringify({ key: KEY_PETDEX, launchId: launch.id }),
        ),
        now: NOW,
        schedule: (p) => pending.push(p),
      });
      expect(res.status).toBe(204);
      expect(await res.text()).toBe("");
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }

    await Promise.all(pending);

    const rows = await db
      .select()
      .from(metricsDaily)
      .where(eq(metricsDaily.placementId, placement.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.impressions).toBe(3 * IMPRESSION_SAMPLE_WEIGHT);
    expect(rows[0]?.clicks).toBe(0);
  });

  test("does not count bots, inactive placements, drafts, excluded launches, or paused state", async () => {
    const db = await setupDb();
    const [activePlacement] = await db
      .insert(placements)
      .values({
        publicKey: KEY_PETDEX,
        name: "Active",
        style: DEFAULT_CARD_STYLE,
        isActive: true,
      })
      .returning();

    await db.insert(placements).values({
      publicKey: KEY_INACTIVE,
      name: "Inactive",
      style: DEFAULT_CARD_STYLE,
      isActive: false,
    });

    const [publishedLaunch, draftLaunch, excludedLaunch] = await db
      .insert(launches)
      .values([
        {
          slug: "published-app",
          name: "Published",
          launchAt: NOW,
          status: "published",
        },
        {
          slug: "draft-app",
          name: "Draft",
          launchAt: NOW,
          status: "draft",
        },
        {
          slug: "excluded-app",
          name: "Excluded",
          launchAt: NOW,
          status: "published",
        },
      ])
      .returning();

    if (
      !activePlacement ||
      !publishedLaunch ||
      !draftLaunch ||
      !excludedLaunch
    ) {
      throw new Error("Fixture insertion failed");
    }

    await db.insert(launchPlacementExclusions).values({
      placementId: activePlacement.id,
      launchId: excludedLaunch.id,
    });

    const pending: Promise<unknown>[] = [];

    const cases = [
      makeEventRequest(
        JSON.stringify({ key: KEY_PETDEX, launchId: publishedLaunch.id }),
        { "user-agent": "Googlebot/2.1" },
      ),
      makeEventRequest(
        JSON.stringify({ key: KEY_INACTIVE, launchId: publishedLaunch.id }),
      ),
      makeEventRequest(
        JSON.stringify({ key: KEY_PETDEX, launchId: draftLaunch.id }),
      ),
      makeEventRequest(
        JSON.stringify({ key: KEY_PETDEX, launchId: excludedLaunch.id }),
      ),
    ];

    for (const req of cases) {
      const res = await handleEventRequest({
        db,
        request: req,
        now: NOW,
        schedule: (p) => pending.push(p),
      });
      expect(res.status).toBe(204);
    }

    await db.update(settings).set({ isPaused: true }).where(eq(settings.id, 1));

    const pausedRes = await handleEventRequest({
      db,
      request: makeEventRequest(
        JSON.stringify({ key: KEY_PETDEX, launchId: publishedLaunch.id }),
      ),
      now: NOW,
      schedule: (p) => pending.push(p),
    });
    expect(pausedRes.status).toBe(204);

    await Promise.all(pending);

    const rows = await db.select().from(metricsDaily);
    expect(rows).toHaveLength(0);
  });
});
