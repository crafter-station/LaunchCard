import { afterAll, beforeEach, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE, PLACEMENT_KEY_PATTERN } from "@launch-card/core";
import * as schema from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import {
  cardForLaunch,
  cardsForLaunch,
  launchesOnCard,
} from "./card-for-launch";
import { cardName } from "./card-name";
import {
  createPlacementKey,
  deletePlacement,
  getPlacement,
  listPlacements,
  placementInput,
  savePlacement,
} from "./placements";

const { db, close } = await createTestDatabase();
const form = {
  ...DEFAULT_CARD_STYLE,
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
  expect(await listPlacements(db)).toMatchObject([
    { name: "A", launchIds: [launch?.id] },
  ]);
  await savePlacement(db, id, placementInput.parse({ ...form, launchIds }));
  expect((await getPlacement(db, id))?.launchIds).toHaveLength(0);
});

test("deleting a card keeps its products", async () => {
  const [launch] = await db
    .insert(schema.launches)
    .values({ slug: "a", name: "A", launchAt: new Date() })
    .returning();
  const input = { ...form, mode: "selected", launchIds: [launch?.id] };
  const id = await savePlacement(db, null, placementInput.parse(input));
  await deletePlacement(db, id);
  expect(await getPlacement(db, id)).toBeNull();
  expect(await db.query.launches.findMany()).toHaveLength(1);
  expect(deletePlacement(db, id)).rejects.toThrow("ya no existe");
});

test.each([
  ["accentColor", "#fff;}"],
  ["theme", "unknown"],
  ["radius", 99],
])("rejects %s = %s", (field, value) => {
  expect(placementInput.safeParse({ ...form, [field]: value }).success).toBe(
    false,
  );
});

test("names cards after their products", () => {
  expect(cardName("auto", ["A"])).toBe("Todos los productos");
  expect(cardName("selected", ["A"])).toBe("A");
  expect(cardName("selected", ["A", "B"])).toBe("A y B");
  expect(cardName("selected", ["A", "B", "C"])).toBe("A y 2 más");
});

test("a product takes the design of its own card before the general one", () => {
  const card = {
    style: DEFAULT_CARD_STYLE,
    showBrand: true,
    isActive: true,
    launchIds: [],
  };
  const cards = [
    { ...card, id: "all", mode: "auto" as const },
    { ...card, id: "own", mode: "selected" as const, launchIds: ["a"] },
  ];
  expect(cardForLaunch(cards, "a")?.id).toBe("own");
  expect(cardForLaunch(cards, "b")?.id).toBe("all");
  expect(cardForLaunch(cards.slice(1), "b")).toBeNull();
  expect(cardsForLaunch(cards, "a").map(({ id }) => id)).toEqual([
    "own",
    "all",
  ]);
});

test("previews only include the products visitors will see", () => {
  const launches = [
    { id: "a", isPublished: true },
    { id: "b", isPublished: true },
    { id: "draft", isPublished: false },
  ];
  const ids = (card: Parameters<typeof launchesOnCard>[0]) =>
    launchesOnCard(card, launches).map(({ id }) => id);
  expect(ids({ mode: "selected", launchIds: ["a", "draft"] })).toEqual(["a"]);
  expect(ids({ mode: "auto", launchIds: [] })).toEqual(["a", "b"]);
  expect(ids(null)).toEqual(["a", "b"]);
});
