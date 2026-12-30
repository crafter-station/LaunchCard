import {
  BACKDROPS,
  BORDER_EFFECTS,
  CARD_FORMATS,
  CARD_THEMES,
  COLOR_SCHEMES,
  CURSOR_EFFECTS,
  DEFAULT_CARD_STYLE,
  LOCALES,
} from "@launch-card/core";
import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { launches, placementLaunches, placements } from "@/lib/db/schema";
import { emptyToNull } from "@/lib/validation";
import { cardName } from "./card-name";

const KEY_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const KEY_LENGTH = 16;
const UNBIASED_LIMIT = 256 - (256 % KEY_ALPHABET.length);

export const placementInput = z.object({
  mode: z.enum(["auto", "selected"]),
  locale: emptyToNull(z.enum(LOCALES)),
  isActive: z.boolean(),
  showBrand: z.boolean(),
  launchIds: z.array(z.uuid()).max(100),
  format: z.enum(CARD_FORMATS),
  theme: z.enum(CARD_THEMES),
  colorScheme: z.enum(COLOR_SCHEMES),
  accentColor: emptyToNull(
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^#[0-9a-f]{6}$/, "Usa un color como #ffc107"),
  ),
  radius: z.number().int().min(0).max(32),
  backdrop: z.enum(BACKDROPS),
  borderEffect: z.enum(BORDER_EFFECTS),
  cursorEffect: z.enum(CURSOR_EFFECTS),
  showCover: z.boolean(),
  showCountdown: z.boolean(),
  showNext: z.boolean(),
});

export type PlacementInput = z.output<typeof placementInput>;

export class PlacementError extends Error {}

export function createPlacementKey() {
  let key = "";
  while (key.length < KEY_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(KEY_LENGTH))) {
      if (byte < UNBIASED_LIMIT && key.length < KEY_LENGTH) {
        key += KEY_ALPHABET[byte % KEY_ALPHABET.length];
      }
    }
  }
  return key;
}

export async function listPlacements(db: Database) {
  const [cards, links] = await Promise.all([
    db.query.placements.findMany({ orderBy: [asc(placements.name)] }),
    db
      .select({
        placementId: placementLaunches.placementId,
        launchId: launches.id,
        product: launches.name,
      })
      .from(placementLaunches)
      .innerJoin(launches, eq(launches.id, placementLaunches.launchId))
      .orderBy(asc(launches.launchAt)),
  ]);
  return cards.map((card) => {
    const chosen = links.filter(({ placementId }) => placementId === card.id);
    return {
      ...card,
      style: { ...DEFAULT_CARD_STYLE, ...card.style },
      name: cardName(
        card.mode,
        chosen.map(({ product }) => product),
      ),
      launchIds: chosen.map(({ launchId }) => launchId),
    };
  });
}

export async function getPlacement(db: Database, id: string) {
  const [placement, selected] = await Promise.all([
    db.query.placements.findFirst({ where: eq(placements.id, id) }),
    db
      .select({ launchId: placementLaunches.launchId })
      .from(placementLaunches)
      .where(eq(placementLaunches.placementId, id)),
  ]);
  if (!placement) return null;
  return { ...placement, launchIds: selected.map(({ launchId }) => launchId) };
}

export async function savePlacement(
  db: Database,
  id: string | null,
  input: PlacementInput,
) {
  const { mode, locale, isActive, showBrand, launchIds } = input;
  const products =
    mode === "selected" && launchIds.length > 0
      ? await db
          .select({ name: launches.name })
          .from(launches)
          .where(inArray(launches.id, launchIds))
          .orderBy(asc(launches.launchAt))
      : [];
  const values = {
    name: cardName(
      mode,
      products.map(({ name }) => name),
    ),
    mode,
    locale,
    isActive,
    showBrand,
    style: {
      format: input.format,
      theme: input.theme,
      colorScheme: input.colorScheme,
      accentColor: input.accentColor,
      radius: input.radius,
      backdrop: input.backdrop,
      borderEffect: input.borderEffect,
      cursorEffect: input.cursorEffect,
      showCover: input.showCover,
      showCountdown: input.showCountdown,
      showNext: input.showNext,
    },
  };

  const [saved] = id
    ? await db
        .update(placements)
        .set(values)
        .where(eq(placements.id, id))
        .returning({ id: placements.id })
    : await db
        .insert(placements)
        .values({ ...values, publicKey: createPlacementKey() })
        .returning({ id: placements.id });
  if (!saved) throw new PlacementError("Esa card ya no existe.");

  await db
    .delete(placementLaunches)
    .where(eq(placementLaunches.placementId, saved.id));
  if (mode === "selected" && launchIds.length > 0) {
    await db.insert(placementLaunches).values(
      [...new Set(launchIds)].map((launchId) => ({
        placementId: saved.id,
        launchId,
      })),
    );
  }
  return saved.id;
}

export async function deletePlacement(db: Database, id: string) {
  const deleted = await db
    .delete(placements)
    .where(eq(placements.id, id))
    .returning({ id: placements.id });
  if (deleted.length === 0) throw new PlacementError("Esa card ya no existe.");
}
