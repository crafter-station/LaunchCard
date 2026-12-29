import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import * as schema from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { productHuntDay, productHuntLaunchAt } from "./launch-date";
import {
  deleteLaunch,
  getLaunch,
  launchInput,
  saveLaunch,
  setLaunchStatus,
} from "./launches";

const { db, close } = await createTestDatabase();
const actor = "member@example.com";
const form = {
  name: "Distilled",
  slug: "distilled",
  launchDay: "2027-02-06",
  websiteUrl: "https://example.com",
  taglineEs: "Hola",
  taglineEn: "Hello",
};

beforeEach(async () => {
  await db.delete(schema.launches);
});
afterAll(close);

describe("Product Hunt day", () => {
  test("is 3:01 in Lima in winter and 2:01 in summer", () => {
    expect(productHuntLaunchAt("2027-02-06").toISOString()).toBe(
      "2027-02-06T08:01:00.000Z",
    );
    expect(productHuntLaunchAt("2027-07-06").toISOString()).toBe(
      "2027-07-06T07:01:00.000Z",
    );
  });

  test.each(["2027-03-14", "2027-03-15", "2027-11-07", "2027-11-08"])(
    "round-trips around the clock change on %s",
    (day) => {
      expect(productHuntDay(productHuntLaunchAt(day))).toBe(day);
    },
  );
});

describe("launch input", () => {
  test.each([
    ["websiteUrl", "javascript:alert(1)"],
    ["websiteUrl", "http://example.com"],
    ["websiteUrl", "https://user:pass@example.com"],
    ["productHuntUrl", "https://producthunt.com.evil.test/posts/x"],
    ["accentColor", "red;background:url(https://evil.test)"],
    ["slug", "../admin"],
    ["launchDay", "2027-02-31"],
    ["teaserDays", "999"],
  ])("rejects %s = %s", (field, value) => {
    expect(launchInput.safeParse({ ...form, [field]: value }).success).toBe(
      false,
    );
  });

  test("turns empty fields into null", () => {
    const parsed = launchInput.parse({
      ...form,
      teaserDays: "",
      teaserUrl: " ",
    });
    expect(parsed.teaserDays).toBeNull();
    expect(parsed.teaserUrl).toBeNull();
  });
});

describe("launch lifecycle", () => {
  test("creates a draft, publishes it and updates its taglines", async () => {
    const id = await saveLaunch(db, null, launchInput.parse(form), actor);
    expect((await getLaunch(db, id))?.status).toBe("draft");
    await setLaunchStatus(db, id, "published");
    await saveLaunch(
      db,
      id,
      launchInput.parse({ ...form, taglineEs: "Nuevo" }),
      actor,
    );
    const saved = await getLaunch(db, id);
    expect(saved?.status).toBe("published");
    expect(saved?.taglineEs).toBe("Nuevo");
  });

  test("refuses to publish an incomplete launch", async () => {
    const id = await saveLaunch(
      db,
      null,
      launchInput.parse({ ...form, taglineEs: "" }),
      actor,
    );
    expect(setLaunchStatus(db, id, "published")).rejects.toThrow(
      "frase en español",
    );
  });

  test("keeps a published launch complete", async () => {
    const id = await saveLaunch(db, null, launchInput.parse(form), actor);
    await setLaunchStatus(db, id, "published");
    expect(
      saveLaunch(db, id, launchInput.parse({ ...form, websiteUrl: "" }), actor),
    ).rejects.toThrow("pausa");
  });

  test("refuses a duplicated slug", async () => {
    await saveLaunch(db, null, launchInput.parse(form), actor);
    expect(
      saveLaunch(db, null, launchInput.parse(form), actor),
    ).rejects.toThrow("Ya existe");
  });
});

test("accepts only stored images and suggested backgrounds as cover", () => {
  const cover = (coverUrl: string) =>
    launchInput.safeParse({ ...form, coverUrl }).success;
  expect(cover("/backgrounds/silk.webp")).toBe(true);
  expect(cover(`/media/${"a".repeat(64)}.webp`)).toBe(true);
  expect(cover("/backgrounds/../secret.webp")).toBe(false);
  expect(cover("//evil.example/x.webp")).toBe(false);
  expect(cover("https://evil.example/x.webp")).toBe(false);
});

test("deletes a launch once, with its texts", async () => {
  const id = await saveLaunch(db, null, launchInput.parse(form), actor);
  await deleteLaunch(db, id);
  expect(await getLaunch(db, id)).toBeNull();
  expect(await db.$count(schema.launchTranslations)).toBe(0);
  expect(deleteLaunch(db, id)).rejects.toThrow("ya no existe");
});
