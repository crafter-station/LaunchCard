import type { CardStyle } from "@launch-card/core";

export interface LaunchCard {
  id: string;
  style: CardStyle;
  showBrand: boolean;
  isActive: boolean;
  mode: "auto" | "selected";
  launchIds: string[];
}

/** Every card that shows a product: the ones made for it, then those that show all. */
export function cardsForLaunch<T extends LaunchCard>(
  cards: T[],
  launchId: string | null,
): T[] {
  const rank = (card: LaunchCard) =>
    (card.mode === "selected" ? 0 : 1) + (card.isActive ? 0 : 2);
  return cards
    .filter(
      ({ mode, launchIds }) =>
        mode === "auto" || (launchId !== null && launchIds.includes(launchId)),
    )
    .sort((a, b) => rank(a) - rank(b));
}

/** The card whose design represents a product. */
export function cardForLaunch<T extends LaunchCard>(
  cards: T[],
  launchId: string | null,
): T | null {
  return cardsForLaunch(cards, launchId)[0] ?? null;
}

/** The products that visitors see on a card, so previews never promise others. */
export function launchesOnCard<T extends { id: string; isPublished: boolean }>(
  card: Pick<LaunchCard, "mode" | "launchIds"> | null,
  launches: T[],
): T[] {
  return launches.filter(
    ({ id, isPublished }) =>
      isPublished && (card?.mode !== "selected" || card.launchIds.includes(id)),
  );
}
