import type { CardStyle } from "@launch-card/core";

export interface LaunchCard {
  id: string;
  style: CardStyle;
  showBrand: boolean;
}

interface Card extends LaunchCard {
  mode: "auto" | "selected";
  isActive: boolean;
  launchIds: string[];
}

/** Every card that shows a product: the ones made for it, then those that show all. */
export function cardsForLaunch<T extends Card>(
  cards: T[],
  launchId: string | null,
): T[] {
  const rank = (card: Card) =>
    (card.mode === "selected" ? 0 : 1) + (card.isActive ? 0 : 2);
  return cards
    .filter(
      ({ mode, launchIds }) =>
        mode === "auto" || (launchId !== null && launchIds.includes(launchId)),
    )
    .sort((a, b) => rank(a) - rank(b));
}

/** The card whose design represents a product. */
export function cardForLaunch(
  cards: Card[],
  launchId: string | null,
): LaunchCard | null {
  const [match] = cardsForLaunch(cards, launchId);
  return match
    ? { id: match.id, style: match.style, showBrand: match.showBrand }
    : null;
}
