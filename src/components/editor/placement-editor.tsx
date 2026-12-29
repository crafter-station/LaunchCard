import { actions } from "astro:actions";
import { type CardStyle, DEFAULT_CARD_STYLE } from "@launch-card/core";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { readmeCode, widgetCode } from "@/features/placements/embed-code";
import { ColorPicker } from "./color-picker";
import { EditorField, EditorSection, Segmented } from "./controls";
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
  FORMATS,
  SCHEMES,
} from "./style-options";
import { ThemePicker } from "./theme-picker";
import { toFormData, useBusy, useUnsavedWarning } from "./use-save";

export interface PlacementDraft {
  id: string | null;
  publicKey: string | null;
  name: string;
  url: string;
  kind: "web" | "readme" | "desktop";
  mode: "auto" | "selected";
  locale: "" | "es" | "en";
  isActive: boolean;
  showBrand: boolean;
  launchIds: string[];
  style: CardStyle;
}

interface Props {
  initial: PlacementDraft;
  launches: (PreviewLaunch & { id: string })[];
  settings: PreviewSettings;
  origin: string;
}

const SAMPLE: PreviewLaunch = {
  name: "Distilled",
  day: "",
  accentColor: null,
  taglineEs: "Resume textos largos en segundos",
  taglineEn: "Summarize long texts in seconds",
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

export function PlacementEditor({
  initial,
  launches,
  settings,
  origin,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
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

  const { style } = draft;
  const payload = useMemo(() => {
    if (!mounted) return null;
    const shown =
      draft.mode === "selected"
        ? launches.filter(({ id }) => draft.launchIds.includes(id))
        : launches;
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

  const code = draft.publicKey
    ? (saved.kind === "readme" ? readmeCode : widgetCode)(
        origin,
        draft.publicKey,
      )
    : null;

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
            Sitios
          </a>
          <h1 className="font-semibold text-2xl tracking-tight">
            {draft.name || "Nuevo sitio"}
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-muted-foreground text-sm" role="status">
            {busy ? "Guardando…" : dirty ? "Cambios sin guardar" : ""}
          </span>
          <Button type="submit" disabled={busy || !dirty}>
            {draft.id ? "Guardar" : "Guardar y obtener código"}
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid min-w-0 gap-6">
          {code && (
            <EditorSection
              icon="icon-[lucide--code]"
              title="Código para el maintainer"
              description="Se pega una sola vez. Lo que cambies aquí se actualiza solo."
            >
              <div className="relative min-w-0">
                <pre className="overflow-x-auto rounded-lg border bg-background p-4 pr-24 font-mono text-xs leading-relaxed">
                  <code>{code}</code>
                </pre>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="absolute top-2.5 right-2.5"
                  onClick={() =>
                    navigator.clipboard.writeText(code).then(
                      () => toast.success("Código copiado"),
                      () => toast.error("Selecciona el código y cópialo"),
                    )
                  }
                >
                  <span
                    aria-hidden="true"
                    className="icon-[lucide--copy] size-3.5"
                  />
                  Copiar
                </Button>
              </div>
            </EditorSection>
          )}
          <EditorSection icon="icon-[lucide--globe]" title="Sitio">
            <EditorField label="Nombre" htmlFor="name">
              <Input
                id="name"
                required
                maxLength={60}
                placeholder="Petdex"
                value={draft.name}
                onChange={({ target }) => update({ name: target.value })}
              />
            </EditorField>
            <EditorField label="Dónde se mostrará">
              <Segmented
                label="Tipo de sitio"
                value={draft.kind}
                choices={[
                  { value: "web", label: "Web", icon: "icon-[lucide--globe]" },
                  {
                    value: "desktop",
                    label: "App de escritorio",
                    icon: "icon-[lucide--monitor]",
                  },
                  {
                    value: "readme",
                    label: "README",
                    icon: "icon-[lucide--book-open]",
                  },
                ]}
                onChange={(kind) => update({ kind })}
              />
            </EditorField>
            <EditorField label="Dirección (opcional)" htmlFor="url">
              <Input
                id="url"
                type="url"
                pattern="https://.*"
                placeholder="https://…"
                value={draft.url}
                onChange={({ target }) => update({ url: target.value })}
              />
            </EditorField>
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
            <Toggle
              id="isActive"
              label="Mostrar la card en este sitio"
              checked={draft.isActive}
              onChange={(isActive) => update({ isActive })}
            />
          </EditorSection>

          <EditorSection
            icon="icon-[lucide--rocket]"
            title="Lanzamientos"
            description="Los nuevos entran solos, salvo que elijas cuáles."
          >
            <Segmented
              label="Modo"
              value={draft.mode}
              choices={[
                { value: "auto", label: "Todos" },
                { value: "selected", label: "Solo algunos" },
              ]}
              onChange={(mode) => update({ mode })}
            />
            {draft.mode === "selected" && (
              <div className="flex flex-wrap gap-2">
                {launches.map(({ id, name }) => {
                  const chosen = draft.launchIds.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={chosen}
                      onClick={() =>
                        update({
                          launchIds: chosen
                            ? draft.launchIds.filter((item) => item !== id)
                            : [...draft.launchIds, id],
                        })
                      }
                      className="flex h-9 cursor-pointer items-center gap-2 rounded-full border px-4 text-muted-foreground text-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:text-foreground"
                    >
                      <span
                        aria-hidden="true"
                        className={`size-3.5 ${chosen ? "icon-[lucide--check]" : "icon-[lucide--plus]"}`}
                      />
                      {name}
                    </button>
                  );
                })}
                {launches.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    Todavía no hay lanzamientos próximos.
                  </p>
                )}
              </div>
            )}
          </EditorSection>

          <EditorSection
            icon="icon-[lucide--palette]"
            title="Diseño"
            description="Mira el resultado a la derecha mientras pruebas."
          >
            <EditorField label="Formato">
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
                scheme={style.colorScheme === "light" ? "light" : "dark"}
                onChange={(theme) =>
                  restyle({
                    theme,
                    radius:
                      theme === "pixel"
                        ? 0
                        : style.radius || DEFAULT_CARD_STYLE.radius,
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
            <EditorField label="Fondo">
              <Segmented
                label="Fondo"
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
                id="showCover"
                label="Portada"
                checked={style.showCover}
                onChange={(showCover) => restyle({ showCover })}
              />
              <Toggle
                id="showCountdown"
                label="Cuenta regresiva"
                checked={style.showCountdown}
                onChange={(showCountdown) => restyle({ showCountdown })}
              />
              <Toggle
                id="showNext"
                label="Siguiente lanzamiento"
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
          </EditorSection>
        </div>
        {payload && <PreviewPanel payload={payload} />}
      </div>
    </form>
  );
}
