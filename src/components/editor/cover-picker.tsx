import { actions } from "astro:actions";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BACKGROUNDS, backgroundUrl } from "@/features/media/backgrounds";
import { toFormData, useBusy } from "./use-save";

const MAX_BYTES = 4 * 1024 * 1024;
const TILE =
  "relative grid aspect-video w-full cursor-pointer place-items-center overflow-hidden rounded-lg border bg-secondary/40 text-muted-foreground text-xs opacity-80 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:opacity-100";

function CoverTile({
  label,
  image,
  chosen,
  onChoose,
}: {
  label: string;
  image: string | null;
  chosen: boolean;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={`Portada: ${label}`}
      aria-pressed={chosen}
      onClick={onChoose}
      className={TILE}
    >
      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {!image && "Fondo del tema"}
      {chosen && (
        <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background">
          <span aria-hidden="true" className="icon-[lucide--check] size-3" />
        </span>
      )}
    </button>
  );
}

/** `value` is null while the card uses the cover from Signals. */
export function CoverPicker({
  value,
  signalsCover,
  onChange,
}: {
  value: string | null;
  signalsCover: string | null;
  onChange: (url: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useBusy();
  const isOwn = value?.startsWith("/media/") ?? false;

  function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("La imagen pesa más de 4 MB.");
      return;
    }
    void run(async () => {
      const { url } = await actions.launches.uploadCover.orThrow(
        toFormData({ file }),
      );
      onChange(url);
    }, "No se subió la imagen. Inténtalo de nuevo.");
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <span className="flex min-h-6 items-center font-medium text-sm">
            De Signals
          </span>
          <CoverTile
            label="La de Signals"
            image={signalsCover}
            chosen={value === null}
            onChoose={() => onChange(null)}
          />
        </div>
        <div className="grid content-start gap-2">
          <div className="flex min-h-6 items-center justify-between">
            <span className="font-medium text-sm">Tu imagen</span>
            {isOwn && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                Cambiar
              </Button>
            )}
          </div>
          {isOwn ? (
            <CoverTile
              label="Tu imagen"
              image={value}
              chosen
              onChoose={() => input.current?.click()}
            />
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                upload(event.dataTransfer.files[0]);
              }}
              className={`${TILE} border-dashed`}
            >
              <span className="grid justify-items-center gap-2 px-3">
                <span
                  aria-hidden="true"
                  className="icon-[lucide--image-up] size-5"
                />
                {busy ? "Subiendo…" : "Sube o arrastra PNG, JPG o WebP"}
              </span>
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Subir portada"
            className="hidden"
            onChange={({ target }) => {
              upload(target.files?.[0]);
              target.value = "";
            }}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <span className="font-medium text-sm">Sugerencias</span>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {BACKGROUNDS.map(({ id, label }) => (
            <CoverTile
              key={id}
              label={label}
              image={`/backgrounds/${id}-thumb.webp`}
              chosen={value === backgroundUrl(id)}
              onChoose={() => onChange(backgroundUrl(id))}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
