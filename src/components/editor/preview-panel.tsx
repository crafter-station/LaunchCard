import type { LaunchPhase, Locale, PlacementPayload } from "@launch-card/core";
import { type ReactNode, useState } from "react";
import { CardPreview } from "./card-preview";
import { Segmented } from "./controls";

const PHASES = [
  { value: "teaser", label: "Antes" },
  { value: "live", label: "En vivo" },
  { value: "recap", label: "Después" },
] as const;
const LANGUAGES = [
  { value: "es", label: "Español" },
  { value: "en", label: "Inglés" },
] as const;

export function PreviewPanel({
  payload,
  extra,
}: {
  payload: PlacementPayload;
  extra?: ReactNode;
}) {
  const [phase, setPhase] = useState<LaunchPhase>("teaser");
  const [locale, setLocale] = useState<Locale>(
    payload.locale === "en" ? "en" : "es",
  );
  return (
    <aside
      aria-label="Vista previa"
      className="grid content-start gap-3 rounded-xl border bg-card p-4 lg:sticky lg:top-6"
    >
      <h2 className="flex items-center gap-2 px-1 font-semibold text-sm">
        <span aria-hidden="true" className="icon-[lucide--eye] size-4" />
        Vista previa
      </h2>
      <CardPreview payload={payload} phase={phase} locale={locale} />
      <Segmented
        label="Momento"
        value={phase}
        choices={PHASES}
        onChange={setPhase}
      />
      <Segmented
        label="Idioma"
        value={locale}
        choices={LANGUAGES}
        onChange={setLocale}
      />
      {extra}
    </aside>
  );
}
