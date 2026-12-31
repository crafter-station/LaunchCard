import { actions } from "astro:actions";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { EditorSection } from "./controls";
import { CoverPicker } from "./cover-picker";
import { LaunchPreview } from "./launch-preview";
import { toFormData, useBusy, useUnsavedWarning } from "./use-save";

export function LaunchDesigner({
  customCover,
  signalsCover,
  children,
  launch,
  ...preview
}: ComponentProps<typeof LaunchPreview> & {
  customCover: string | null;
  signalsCover: string | null;
  children?: ReactNode;
}) {
  const [saved, setSaved] = useState(customCover);
  const [cover, setCover] = useState(customCover);
  const [justSaved, setJustSaved] = useState(false);
  const { busy, run } = useBusy();
  const dirty = cover !== saved;
  useUnsavedWarning(dirty);
  const shown = useMemo(
    () => ({ ...launch, coverUrl: cover ?? signalsCover }),
    [launch, cover, signalsCover],
  );

  const save = () =>
    run(async () => {
      await actions.launches.setCover.orThrow(
        toFormData({ id: preview.productId, coverUrl: cover }),
      );
      setSaved(cover);
      setJustSaved(true);
    });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid gap-6">
        <EditorSection
          title="Portada"
          description="El fondo de este producto en las cards que muestran su imagen."
        >
          <CoverPicker
            value={cover}
            signalsCover={signalsCover}
            onChange={setCover}
          />
          <div className="flex items-center justify-end gap-2 border-t pt-4">
            <span className="mr-2 text-muted-foreground text-sm" role="status">
              {justSaved && !dirty && !busy && "Guardado"}
            </span>
            {dirty && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setCover(saved)}
              >
                Descartar
              </Button>
            )}
            <Button type="button" disabled={!dirty || busy} onClick={save}>
              {busy ? "Guardando…" : "Guardar portada"}
            </Button>
          </div>
        </EditorSection>
        {children}
      </div>
      <LaunchPreview {...preview} launch={shown} />
      <Toaster />
    </div>
  );
}
