import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type LaunchCard,
  launchesOnCard,
} from "@/features/placements/card-for-launch";
import type { LaunchChoice } from "./launch-choices";
import { PreviewPanel } from "./preview-panel";
import {
  buildPreview,
  launchesAfter,
  type PreviewLaunch,
  type PreviewSettings,
} from "./preview-payload";
import { FORMATS, THEMES } from "./style-options";

interface ProductCard extends LaunchCard {
  name: string;
}

export function LaunchPreview({
  productId,
  launch,
  others,
  cards,
  settings,
}: {
  productId: string;
  launch: PreviewLaunch;
  others: LaunchChoice[];
  cards: ProductCard[];
  settings: PreviewSettings;
}) {
  const [card = null, setCard] = useState(cards[0]);
  const [payload, setPayload] = useState<ReturnType<
    typeof buildPreview
  > | null>(null);
  useEffect(
    () =>
      setPayload(
        buildPreview({
          launches: [
            launch,
            ...launchesAfter(launchesOnCard(card, others), launch.day),
          ],
          settings,
          style: card?.style ?? DEFAULT_CARD_STYLE,
          showBrand: card?.showBrand ?? true,
        }),
      ),
    [launch, others, settings, card],
  );
  return payload ? (
    <PreviewPanel
      payload={payload}
      extra={
        <ProductCards
          productId={productId}
          cards={cards}
          selected={card}
          onSelect={setCard}
        />
      }
    />
  ) : (
    <div className="min-h-96 rounded-xl border bg-card" />
  );
}

const labelOf = (choices: { value: string; label: string }[], value: string) =>
  choices.find((choice) => choice.value === value)?.label ?? value;

function ProductCards({
  productId,
  cards,
  selected,
  onSelect,
}: {
  productId: string;
  cards: ProductCard[];
  selected: ProductCard | null;
  onSelect: (card: ProductCard) => void;
}) {
  const link = "text-foreground underline underline-offset-4";
  const create = (
    <a href={`/placements/new?product=${productId}`} className={link}>
      {cards.length > 0 ? "crear otra card" : "Crear su card"}
    </a>
  );
  if (cards.length < 2) {
    return (
      <p className="border-t px-1 pt-4 text-muted-foreground text-sm">
        {selected ? (
          <>
            Así se ve en su card.{" "}
            <a href={`/placements/${selected.id}`} className={link}>
              Cambiar diseño
            </a>
            {" o "}
          </>
        ) : (
          "Diseño de muestra: aún no tiene card. "
        )}
        {create}
      </p>
    );
  }
  return (
    <div className="grid gap-3 border-t px-1 pt-4 text-sm">
      <div>
        <h3 className="font-medium">Aparece en {cards.length} cards</h3>
        <p className="mt-0.5 text-muted-foreground text-xs">
          Elige una para ver cómo queda ahí.
        </p>
      </div>
      <ul className="grid gap-1.5">
        {cards.map((card) => (
          <li
            key={card.id}
            className={`flex items-center gap-2 rounded-lg border pr-1.5 ${card === selected ? "border-foreground/50 bg-accent" : ""}`}
          >
            <button
              type="button"
              aria-pressed={card === selected}
              onClick={() => onSelect(card)}
              className="min-w-0 flex-1 rounded-lg px-3 py-2 text-left"
            >
              <span className="block truncate font-medium">{card.name}</span>
              <span className="block truncate text-muted-foreground text-xs">
                {labelOf(FORMATS, card.style.format)} con tema{" "}
                {labelOf(THEMES, card.style.theme)}
                {!card.isActive && ", en pausa"}
              </span>
            </button>
            <Button asChild size="sm" variant="ghost">
              <a
                href={`/placements/${card.id}`}
                aria-label={`Editar la card ${card.name}`}
              >
                Editar
              </a>
            </Button>
          </li>
        ))}
      </ul>
      <p className="first-letter:uppercase">{create}</p>
    </div>
  );
}
