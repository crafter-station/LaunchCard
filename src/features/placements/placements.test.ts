import { afterAll, beforeEach, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE, PLACEMENT_KEY_PATTERN } from "@launch-card/core";
import * as schema from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import {
  createPlacementKey,
  getPlacement,
  placementInput,
  savePlacement,
} from "./placements";

const { db, close } = await createTestDatabase();
const form = {
  ...DEFAULT_CARD_STYLE,
  name: "Petdex",
  url: "https://example.com",
  kind: "web",
  mode: "auto",
  locale: "",
  isActive: true,
  showBrand: true,
  launchIds: [],
};

beforeEach(async () => {
  await db.delete(schema.placements);
  await db.delete(schema.launches);
});
afterAll(close);

test("keys are valid and unique", () => {
  const keys = Array.from({ length: 500 }, createPlacementKey);
  expect(new Set(keys).size).toBe(500);
  expect(keys.every((key) => PLACEMENT_KEY_PATTERN.test(key))).toBe(true);
});

test("editing keeps the public key so the snippet never changes", async () => {
  const id = await savePlacement(db, null, placementInput.parse(form));
  const before = await getPlacement(db, id);
  await savePlacement(
    db,
    id,
    placementInput.parse({ ...form, theme: "holo", isActive: false }),
  );
  const after = await getPlacement(db, id);
  expect(after?.publicKey).toBe(before?.publicKey ?? "");
  expect(after?.style.theme).toBe("holo");
  expect(after?.isActive).toBe(false);
});

test("stores chosen launches only in selected mode", async () => {
  const [launch] = await db
    .insert(schema.launches)
    .values({ slug: "a", name: "A", launchAt: new Date() })
    .returning();
  const launchIds = [launch?.id, launch?.id];
  const selected = placementInput.parse({
    ...form,
    mode: "selected",
    launchIds,
  });
  const id = await savePlacement(db, null, selected);
  expect((await getPlacement(db, id))?.launchIds).toHaveLength(1);
  await savePlacement(db, id, placementInput.parse({ ...form, launchIds }));
  expect((await getPlacement(db, id))?.launchIds).toHaveLength(0);
});

test.each([
  ["url", "javascript:alert(1)"],
  ["accentColor", "#fff;}"],
  ["theme", "unknown"],
  ["radius", 99],
])("rejects %s = %s", (field, value) => {
  expect(placementInput.safeParse({ ...form, [field]: value }).success).toBe(
    false,
  );
});
