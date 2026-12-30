import { actions } from "astro:actions";
import type { CardStyle } from "@launch-card/core";
import { useState } from "react";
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
  const [previewedId, setPreviewedId] = useState(cards[0]?.id);
  const { busy, run } = useBusy();
  const previewed = cards.find(({ id }) => id === previewedId);

  const remove = (id: string) =>
    run(async () => {
      const { error } = await actions.placements.remove(toFormData({ id }));
      if (error) throw error;
      window.location.reload();
    });

  return (
    <>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {cards.map(({ id, name, style, isActive }) => (
            <li
              key={id}
              data-previewed={id === previewedId || undefined}
              onPointerEnter={() => setPreviewedId(id)}
              onFocus={() => setPreviewedId(id)}
              className="flex items-center pr-3 transition-colors data-previewed:bg-accent"
            >
              <a
                href={`/placements/${id}`}
                className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-1 px-5 py-4 text-sm focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
              >
                <span className="min-w-40 font-medium">{name}</span>
                <span className="text-muted-foreground">
                  {labelOf(FORMATS, style.format)} · tema{" "}
                  {labelOf(THEMES, style.theme)}
                </span>
                <span className="ml-auto">
                  {isActive ? "Activo" : "En pausa"}
                </span>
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
                    <AlertDialogTitle>
                      ¿Eliminar la card {name}?
                    </AlertDialogTitle>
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
                      Sí, eliminar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
        {previewed && (
          <aside
            aria-label="Vista previa"
            className="hidden lg:sticky lg:top-6 lg:block"
          >
            {previewed.launches.length > 0 ? (
              <NextLaunchPreview
                launches={previewed.launches}
                settings={settings}
                style={previewed.style}
                showBrand={previewed.showBrand}
              />
            ) : (
              <p className="grid min-h-96 place-items-center rounded-lg border border-dashed p-8 text-center text-muted-foreground text-sm">
                Esta card no tiene productos por mostrar.
              </p>
            )}
          </aside>
        )}
      </div>
      <Toaster position="bottom-center" />
    </>
  );
}
