import { actions } from "astro:actions";
import type { CardStyle } from "@launch-card/core";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { agentPrompt } from "@/features/placements/agent-prompt";
import { launchesOnCard } from "@/features/placements/card-for-launch";
import { cardName } from "@/features/placements/card-name";
import { readmeCode, widgetCode } from "@/features/placements/embed-code";
import { ColorPicker } from "./color-picker";
import { EditorField, EditorSection, Segmented } from "./controls";
import { type LaunchChoice, LaunchChoices } from "./launch-choices";
import { PreviewPanel } from "./preview-panel";
import {
  buildPreview,
  type PreviewLaunch,
  type PreviewSettings,
} from "./preview-payload";
import {
  BACKDROP_CHOICES,
  BORDERS,
  CURSORS,
  FORMAT_HINTS,
  FORMATS,
  radiusFor,
  SCHEMES,
} from "./style-options";
import { ThemePicker } from "./theme-picker";
import { toFormData, useBusy, useUnsavedWarning } from "./use-save";

export interface PlacementDraft {
  id: string | null;
  publicKey: string | null;
  mode: "auto" | "selected";
  locale: "" | "es" | "en";
  isActive: boolean;
  showBrand: boolean;
  launchIds: string[];
  style: CardStyle;
}

interface Props {
  initial: PlacementDraft;
  launches: LaunchChoice[];
  settings: PreviewSettings;
  origin: string;
}

const SAMPLE: PreviewLaunch = {
  name: "Tu producto",
  day: "",
  accentColor: null,
  logoUrl: null,
  coverUrl: null,
  taglineEs: "Aquí va la frase corta del lanzamiento",
  taglineEn: "Your launch tagline goes here",
};

function Toggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-4 text-sm"
    >
      {label}
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function copy(text: string, message: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success(message),
    () => toast.error("No se pudo copiar. Permite el portapapeles."),
  );
}

export function PlacementEditor({
  initial,
  launches,
  settings,
  origin,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [target, setTarget] = useState<"web" | "readme">("web");
  const [mounted, setMounted] = useState(false);
  const { busy, run } = useBusy();
  useEffect(() => setMounted(true), []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedWarning(dirty && !busy);

  const update = (patch: Partial<PlacementDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const restyle = (patch: Partial<CardStyle>) =>
    setDraft((current) => ({
      ...current,
      style: { ...current.style, ...patch },
    }));

  const missingLaunch =
    draft.mode === "selected" && draft.launchIds.length === 0;
  const hasUnpublished = launches.some(
    ({ id, isPublished }) =>
      !isPublished && (draft.mode === "auto" || draft.launchIds.includes(id)),
  );
  const toggleLaunch = (id: string) =>
    update({
      mode: "selected",
      launchIds:
        draft.mode === "auto"
          ? [id]
          : draft.launchIds.includes(id)
            ? draft.launchIds.filter((item) => item !== id)
            : [...draft.launchIds, id],
    });

  const { style } = draft;
  const payload = useMemo(() => {
    if (!mounted) return null;
    const chosen =
      draft.mode === "selected"
        ? launches.filter(({ id }) => draft.launchIds.includes(id))
        : launches;
    const visible = launchesOnCard(
      { mode: draft.mode, launchIds: draft.launchIds },
      launches,
    );
    const shown = visible.length > 0 ? visible : chosen.slice(0, 1);
    return buildPreview({
      launches: shown.length > 0 ? shown.slice(0, 4) : [SAMPLE],
      settings,
      style,
      showBrand: draft.showBrand,
    });
  }, [
    mounted,
    draft.mode,
    draft.launchIds,
    draft.showBrand,
    launches,
    settings,
    style,
  ]);

  const prompt = agentPrompt(target, origin, draft.publicKey ?? "");
  const code = draft.publicKey
    ? target === "readme"
      ? readmeCode(origin, draft.publicKey, saved.style.format)
      : widgetCode(origin, draft.publicKey)
    : null;
  const title = cardName(
    saved.mode,
    launches
      .filter(({ id }) => saved.launchIds.includes(id))
      .map(({ name }) => name),
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const {
            publicKey: _key,
            style: { accentColor, ...look },
            ...fields
          } = draft;
          const { data, error } = await actions.placements.save(
            toFormData({ ...fields, ...look, accentColor: accentColor ?? "" }),
          );
          if (error) throw error;
          if (draft.id) {
            setSaved(draft);
            toast.success("Cambios guardados");
          } else {
            setSaved(draft);
            window.location.assign(`/placements/${data.id}`);
          }
        });
      }}
    >
      <Toaster position="bottom-center" />
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <a
            href="/placements"
            className="mb-2 inline-flex items-center gap-1 text-muted-foreground text-sm hover:text-foreground"
          >
            <span
              aria-hidden="true"
              className="icon-[lucide--arrow-left] size-4"
            />
            Cards
          </a>
          <h1 className="font-semibold text-2xl tracking-tight">
            {draft.id ? title : "Nueva card"}
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-muted-foreground text-sm" role="status">
            {busy ? "Guardando…" : dirty ? "Cambios sin guardar" : ""}
          </span>
          <Button
            type="submit"
            disabled={busy || missingLaunch || (draft.id !== null && !dirty)}
          >
            {draft.id ? "Guardar" : "Guardar y obtener código"}
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid min-w-0 gap-6">
          {code && (
            <EditorSection
              icon="icon-[lucide--code]"
              title="Código para compartir"
              description="Pásalo al equipo: cada quien lo pega donde quiera. Los cambios de esta card se actualizan solos."
            >
              <Segmented
                label="Dónde se pega"
                value={target}
                choices={[
                  {
                    value: "web",
                    label: "Web o app",
                    icon: "icon-[lucide--globe]",
                  },
                  {
                    value: "readme",
                    label: "README de GitHub",
                    icon: "icon-[lucide--book-open]",
                  },
                ]}
                onChange={setTarget}
              />
              <div className="min-w-0 overflow-hidden rounded-lg border bg-background">
                <div className="flex flex-wrap gap-2 border-b p-2.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => copy(code, "Código copiado")}
                  >
                    <span
                      aria-hidden="true"
                      className="icon-[lucide--copy] size-3.5"
                    />
                    Copiar código
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      copy(prompt, "Prompt copiado: pégalo en tu agente")
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="icon-[lucide--bot] size-3.5"
                    />
                    AI
                  </Button>
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
                  <code>{code}</code>
                </pre>
              </div>
              <p className="text-muted-foreground text-xs">
                El prompt lleva un enlace que le explica a tu agente de código{" "}
                {target === "readme"
                  ? "dónde ponerla en el README y qué revisar."
                  : "dónde ponerla según el formato, cómo adaptarla a tu web y qué revisar."}
              </p>
            </EditorSection>
          )}
          <EditorSection
            icon="icon-[lucide--rocket]"
            title="1. Elige qué productos anuncia"
            description="Llegan de Signals cuando se publican."
          >
            <Segmented
              label="Productos de la card"
              value={draft.mode}
              choices={[
                { value: "auto", label: "Todos, según su fecha" },
                { value: "selected", label: "Solo los que elija" },
              ]}
              onChange={(mode) => update({ mode })}
            />
            <LaunchChoices
              launches={launches}
              chosenIds={
                draft.mode === "auto"
                  ? launches.map(({ id }) => id)
                  : draft.launchIds
              }
              onToggle={toggleLaunch}
            />
            <p className="text-muted-foreground text-xs" role="status">
              {missingLaunch
                ? "Elige al menos un producto."
                : draft.mode === "auto"
                  ? "La card cambia sola al siguiente producto. Toca uno para mostrar solo ese."
                  : "La card muestra solo los productos marcados."}
              {hasUnpublished &&
                " Los que dicen “Sin publicar” saldrán cuando se publiquen en Signals."}
            </p>
          </EditorSection>

          <EditorSection
            icon="icon-[lucide--palette]"
            title="2. Elige el diseño"
            description="Mira el resultado a la derecha mientras pruebas."
          >
            <EditorField label="Formato" hint={FORMAT_HINTS[style.format]}>
              <Segmented
                label="Formato"
                value={style.format}
                choices={FORMATS}
                onChange={(format) => restyle({ format })}
              />
            </EditorField>
            <EditorField label="Tema">
              <ThemePicker
                value={style.theme}
                onChange={(theme) =>
                  restyle({
                    theme,
                    radius: radiusFor(theme, style.radius),
                  })
                }
              />
            </EditorField>
            <EditorField label="Modo de color">
              <Segmented
                label="Modo de color"
                value={style.colorScheme}
                choices={SCHEMES}
                onChange={(colorScheme) => restyle({ colorScheme })}
              />
            </EditorField>
            <EditorField label="Color de acento">
              <ColorPicker
                value={style.accentColor ?? ""}
                emptyLabel="Usar el de cada producto"
                onChange={(color) => restyle({ accentColor: color || null })}
              />
            </EditorField>
          </EditorSection>

          <details className="group rounded-xl border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between p-6 font-semibold focus-visible:outline-2 focus-visible:outline-ring">
              Más opciones
              <span
                aria-hidden="true"
                className="icon-[lucide--chevron-down] size-4 transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="grid gap-6 border-t p-6">
              <p className="text-muted-foreground text-sm">
                La textura, el borde y el efecto del cursor solo se ven en la
                web, no en la imagen para README.
              </p>
              <EditorField label="Idioma de la card">
                <Segmented
                  label="Idioma"
                  value={draft.locale}
                  choices={[
                    { value: "", label: "El del visitante" },
                    { value: "es", label: "Español" },
                    { value: "en", label: "Inglés" },
                  ]}
                  onChange={(locale) => update({ locale })}
                />
              </EditorField>
              <EditorField
                label="Textura del fondo"
                hint="Va detrás del texto, sin tapar la imagen ni el arte del tema."
              >
                <Segmented
                  label="Textura del fondo"
                  value={style.backdrop}
                  choices={BACKDROP_CHOICES}
                  onChange={(backdrop) => restyle({ backdrop })}
                />
              </EditorField>
              <EditorField label="Borde">
                <Segmented
                  label="Borde"
                  value={style.borderEffect}
                  choices={BORDERS}
                  onChange={(borderEffect) => restyle({ borderEffect })}
                />
              </EditorField>
              <EditorField label="Al pasar el cursor">
                <Segmented
                  label="Efecto del cursor"
                  value={style.cursorEffect}
                  choices={CURSORS}
                  onChange={(cursorEffect) => restyle({ cursorEffect })}
                />
              </EditorField>
              <EditorField
                label="Esquinas"
                htmlFor="radius"
                aside={
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {style.radius} px
                  </span>
                }
              >
                <input
                  id="radius"
                  type="range"
                  min={0}
                  max={32}
                  value={style.radius}
                  onChange={({ target }) =>
                    restyle({ radius: Number(target.value) })
                  }
                  className="w-full cursor-pointer accent-foreground"
                />
              </EditorField>
              <div className="grid gap-4 border-t pt-6">
                <Toggle
                  id="isActive"
                  label="Card activa (apágala para ocultarla en todas partes)"
                  checked={draft.isActive}
                  onChange={(isActive) => update({ isActive })}
                />
                <Toggle
                  id="showCover"
                  label="Imagen del producto como fondo"
                  checked={style.showCover}
                  onChange={(showCover) => restyle({ showCover })}
                />
                {style.showCover && (
                  <p className="-mt-2 text-muted-foreground text-xs">
                    Elige otra imagen o sube la tuya en cada{" "}
                    <a
                      href="/launches"
                      className="text-foreground underline underline-offset-4"
                    >
                      producto
                    </a>
                    .
                  </p>
                )}
                <Toggle
                  id="showCountdown"
                  label="Cuenta regresiva"
                  checked={style.showCountdown}
                  onChange={(showCountdown) => restyle({ showCountdown })}
                />
                <Toggle
                  id="showNext"
                  label="Siguiente producto"
                  checked={style.showNext}
                  onChange={(showNext) => restyle({ showNext })}
                />
                <Toggle
                  id="showBrand"
                  label={`Marca ${settings.brandName}`}
                  checked={draft.showBrand}
                  onChange={(showBrand) => update({ showBrand })}
                />
              </div>
            </div>
          </details>
        </div>
        {payload && <PreviewPanel payload={payload} />}
      </div>
    </form>
  );
}
