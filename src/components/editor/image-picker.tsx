import { actions } from "astro:actions";
import { cn } from "cn";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { describeError, toFormData } from "./use-save";

const TYPES = "image/png,image/jpeg,image/webp,image/svg+xml";

export function ImagePicker({
  kind,
  label,
  hint,
  value,
  onChange,
}: {
  kind: "logo" | "cover";
  label: string;
  hint: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const id = useId();
  const [uploading, setUploading] = useState(false);
  const [over, setOver] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error("La imagen pesa más de 4 MB.");
      return;
    }
    setUploading(true);
    const { data, error } = await actions.launches.uploadImage(
      toFormData({ kind, file }),
    );
    setUploading(false);
    if (error) toast.error(describeError(error));
    else onChange(data.url);
  }

  return (
    <div className="grid content-start gap-2">
      <div className="flex min-h-6 items-center justify-between">
        <span className="font-medium text-sm">{label}</span>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={`Quitar ${label.toLowerCase()}`}
            onClick={() => onChange("")}
          >
            Quitar
          </Button>
        )}
      </div>
      <label
        htmlFor={id}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void upload(event.dataTransfer.files[0]);
        }}
        className={cn(
          "relative grid h-28 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed bg-secondary/40 text-center text-muted-foreground text-xs transition-colors hover:border-foreground/40 hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
          kind === "logo" ? "w-28" : "w-full",
          over && "border-foreground text-foreground",
        )}
      >
        {value ? (
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          <span className="grid justify-items-center gap-2 px-3">
            <span
              aria-hidden="true"
              className="icon-[lucide--image-up] size-5"
            />
            {uploading ? "Subiendo…" : hint}
          </span>
        )}
        {value && uploading && (
          <span className="absolute inset-0 grid place-items-center bg-black/70 text-white">
            Subiendo…
          </span>
        )}
        <input
          id={id}
          type="file"
          accept={TYPES}
          disabled={uploading}
          aria-label={`Subir ${label.toLowerCase()}`}
          className="sr-only"
          onChange={({ target }) => {
            void upload(target.files?.[0]);
            target.value = "";
          }}
        />
      </label>
    </div>
  );
}
