import { actions } from "astro:actions";
import type { CardStyle } from "@launch-card/core";
import { useCallback, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { isWideFormat } from "./card-preview";
import { HoverPopup, type Point } from "./hover-popup";
import { NextLaunchPreview } from "./next-launch-preview";
import type { PreviewLaunch, PreviewSettings } from "./preview-payload";
import { FORMATS, THEMES } from "./style-options";
import { toFormData, useBusy } from "./use-save";

interface ListedCard {
  id: string;
  name: string;
  style: CardStyle;
  showBrand: boolean;
  isActive: boolean;
  launches: PreviewLaunch[];
}

const labelOf = (choices: { value: string; label: string }[], value: string) =>
  choices.find((choice) => choice.value === value)?.label;

export function PlacementList({
  cards,
  settings,
}: {
  cards: ListedCard[];
  settings: PreviewSettings;
}) {
  const [preview, setPreview] = useState<{ id: string; origin: Point } | null>(
    null,
  );
  const closePreview = useCallback(() => setPreview(null), []);
  const { busy, run } = useBusy();
  const previewed = cards.find(({ id }) => id === preview?.id);

  const remove = (id: string) =>
    run(async () => {
      const { error } = await actions.placements.remove(toFormData({ id }));
      if (error) throw error;
      window.location.reload();
    }, "No se eliminó la card. Inténtalo de nuevo.");

  return (
    <>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {cards.map(({ id, name, style, isActive }) => (
          <li
            key={id}
            className="flex items-center pr-3 transition-colors hover:bg-accent"
          >
            <a
              href={`/placements/${id}`}
              onPointerEnter={({ pointerType, clientX, clientY }) => {
                if (pointerType !== "mouse") return;
                setPreview({ id, origin: { x: clientX, y: clientY } });
              }}
              onPointerLeave={closePreview}
              onFocus={({ currentTarget }) => {
                if (!currentTarget.matches(":focus-visible")) return;
                const { left, width, bottom } =
                  currentTarget.getBoundingClientRect();
                setPreview({
                  id,
                  origin: { x: left + width / 2, y: bottom },
                });
              }}
              onBlur={closePreview}
              className="grid min-w-0 flex-1 grid-cols-2 items-center gap-x-6 gap-y-1 px-5 py-4 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_5rem] focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
            >
              <span className="truncate font-medium max-sm:col-span-2">
                {name}
              </span>
              <span className="text-muted-foreground">
                {labelOf(FORMATS, style.format)}
              </span>
              <span className="text-muted-foreground">
                Tema {labelOf(THEMES, style.theme)}
              </span>
              {!isActive && <span className="sm:text-right">En pausa</span>}
            </a>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  title="Eliminar"
                  aria-label={`Eliminar la card ${name}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <span
                    aria-hidden="true"
                    className="icon-[lucide--trash-2] size-4"
                  />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar la card {name}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Dejará de verse en todas las webs y README que usan su
                    código, y se borrarán sus métricas. No se puede deshacer.
                    Los productos no se eliminan.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={() => remove(id)}
                  >
                    Eliminar card
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </li>
        ))}
      </ul>
      {preview && previewed && (
        <HoverPopup
          origin={preview.origin}
          scale={isWideFormat(previewed.style.format) ? 0.8 : 0.6}
          onClose={closePreview}
        >
          {previewed.launches.length > 0 ? (
            <NextLaunchPreview
              launches={previewed.launches}
              settings={settings}
              style={previewed.style}
              showBrand={previewed.showBrand}
            />
          ) : (
            <p className="rounded-lg border bg-popover p-6 text-center text-muted-foreground text-sm">
              Esta card no tiene productos por mostrar.
            </p>
          )}
        </HoverPopup>
      )}
      <Toaster position="bottom-center" />
    </>
  );
}
