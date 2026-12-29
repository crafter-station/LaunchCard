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

/** The card whose design represents a product: one made for it, then one that shows all. */
export function cardForLaunch(
  cards: Card[],
  launchId: string | null,
): LaunchCard | null {
  const rank = (card: Card) =>
    (card.mode === "selected" ? 0 : 1) + (card.isActive ? 0 : 2);
  const [match] = cards
    .filter(
      ({ mode, launchIds }) =>
        mode === "auto" || (launchId !== null && launchIds.includes(launchId)),
    )
    .sort((a, b) => rank(a) - rank(b));
  return (
    (match && {
      id: match.id,
      style: match.style,
      showBrand: match.showBrand,
    }) ??
    null
  );
}
