import { actions } from "astro:actions";
import { type CardStyle, DEFAULT_CARD_STYLE } from "@launch-card/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toaster } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import {
  formatLima,
  productHuntLaunchAt,
} from "@/features/launches/launch-date";
import { BACKGROUNDS, backgroundUrl } from "@/features/media/backgrounds";
import { toSlug } from "@/lib/slug";
import { ColorPicker } from "./color-picker";
import { EditorField, EditorSection, Segmented } from "./controls";
import { DatePicker } from "./date-picker";
import { ImagePicker } from "./image-picker";
import { PreviewPanel } from "./preview-panel";
import {
  buildPreview,
  launchesAfter,
  type PreviewLaunch,
  type PreviewSettings,
} from "./preview-payload";
import { FORMATS, radiusFor, SCHEMES } from "./style-options";
import { ThemePicker } from "./theme-picker";
import { toFormData, useBusy, useUnsavedWarning } from "./use-save";

export interface LaunchDraft {
  id: string | null;
  status: "draft" | "published" | "paused";
  name: string;
  slug: string;
  taglineEs: string;
  taglineEn: string;
  accentColor: string;
  logoUrl: string;
  coverUrl: string;
  launchDay: string;
  eventAt: string;
  eventUrl: string;
  websiteUrl: string;
  productHuntUrl: string;
  teaserUrl: string;
  teaserDays: string;
  recapHours: string;
  priority: string;
}

interface Props {
  initial: LaunchDraft;
  others: PreviewLaunch[];
  settings: PreviewSettings;
  canTranslate: boolean;
}

const TAGLINE_MAX = 60;
const TIMES = Array.from({ length: 48 }, (_, index) => {
  const hour = String(Math.floor(index / 2)).padStart(2, "0");
  return `${hour}:${index % 2 ? "30" : "00"}`;
});

export function LaunchEditor({
  initial,
  others,
  settings,
  canTranslate,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [slugEdited, setSlugEdited] = useState(initial.slug !== "");
  const [autoEnglish, setAutoEnglish] = useState(
    canTranslate && initial.taglineEn === "",
  );
  const [translating, setTranslating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [style, setStyle] = useState<CardStyle>(DEFAULT_CARD_STYLE);
  const [mounted, setMounted] = useState(false);
  const translatedFrom = useRef(initial.taglineEs);
  const { busy, run } = useBusy();

  useEffect(() => setMounted(true), []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedWarning(dirty && !busy);

  const update = (patch: Partial<LaunchDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const sameDay = others.filter(({ day }) => day === draft.launchDay);
  const payload = useMemo(
    () =>
      mounted
        ? buildPreview({
            launches: [
              {
                name: draft.name,
                day: draft.launchDay,
                accentColor: draft.accentColor || null,
                logoUrl: draft.logoUrl || null,
                coverUrl: draft.coverUrl || null,
                taglineEs: draft.taglineEs,
                taglineEn: draft.taglineEn,
              },
              ...launchesAfter(others, draft.launchDay),
            ],
            settings,
            style,
          })
        : null,
    [mounted, draft, others, settings, style],
  );

  async function translate(force = false) {
    const text = draft.taglineEs.trim();
    if (!text) return draft.taglineEn;
    if (!force && draft.taglineEn && text === translatedFrom.current) {
      return draft.taglineEn;
    }
    setTranslating(true);
    const { data, error } = await actions.launches.translate(
      toFormData({ text }),
    );
    setTranslating(false);
    if (error) {
      toast.warning(
        "No se pudo traducir. Puedes escribir el inglés o intentarlo luego.",
      );
      return draft.taglineEn;
    }
    translatedFrom.current = text;
    update({ taglineEn: data.text });
    return data.text;
  }

  async function importSite() {
    const url = /^https?:\/\//i.test(draft.websiteUrl)
      ? draft.websiteUrl.replace(/^http:/i, "https:")
      : `https://${draft.websiteUrl.trim()}`;
    setImporting(true);
    const { data, error } = await actions.launches.importSite(
      toFormData({ url }),
    );
    setImporting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    const { name, tagline, isSpanish, logoUrl, coverUrl } = data;
    const found = [logoUrl && "logo", coverUrl && "portada"].filter(Boolean);
    setDraft((current) => ({
      ...current,
      websiteUrl: url,
      name: current.name || name,
      slug: current.slug || toSlug(name),
      taglineEs: current.taglineEs || (isSpanish ? tagline : ""),
      taglineEn: current.taglineEn || (isSpanish ? "" : tagline),
      logoUrl: logoUrl || current.logoUrl,
      coverUrl: coverUrl || current.coverUrl,
    }));
    toast.success(
      found.length > 0
        ? `Listo: se trajo ${found.join(" y ")}`
        : "Esa web no publica logo ni portada. Súbelos aquí.",
    );
  }

  async function save() {
    const taglineEn = autoEnglish ? await translate() : draft.taglineEn;
    const next = { ...draft, taglineEn };
    const { id, status: _status, ...fields } = next;
    const { data, error } = await actions.launches.save(
      toFormData({ ...fields, id }),
    );
    if (error) throw error;
    const stored = { ...next, id: data.id };
    setDraft(stored);
    setSaved(stored);
    window.history.replaceState(null, "", `/launches/${data.id}`);
    return stored;
  }

  async function changeStatus(id: string, status: "published" | "paused") {
    const { error } = await actions.launches.setStatus(
      toFormData({ id, status }),
    );
    if (error) throw error;
    setDraft((current) => ({ ...current, status }));
    setSaved((current) => ({ ...current, status }));
  }

  const hasDestination =
    draft.websiteUrl !== "" ||
    (draft.teaserUrl !== "" && draft.productHuntUrl !== "");
  const checklist = [
    { label: "Nombre", done: draft.name.trim() !== "" },
    { label: "Frase en español", done: draft.taglineEs.trim() !== "" },
    { label: "Día de lanzamiento", done: draft.launchDay !== "" },
    { label: "Web del producto", done: hasDestination },
  ];
  const ready = checklist.every(({ done }) => done);
  const published = draft.status === "published";
  const [eventDay = "", eventTime = "10:00"] = draft.eventAt.split("T");
  const taglineLeft = TAGLINE_MAX - draft.taglineEs.length;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await save();
          toast.success("Cambios guardados");
        });
      }}
    >
      <Toaster position="bottom-center" />
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <a
            href="/launches"
            className="mb-2 inline-flex items-center gap-1 text-muted-foreground text-sm hover:text-foreground"
          >
            <span
              aria-hidden="true"
              className="icon-[lucide--arrow-left] size-4"
            />
            Productos
          </a>
          <h1 className="font-semibold text-2xl tracking-tight">
            {draft.name || "Nuevo lanzamiento"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="mr-2 text-muted-foreground text-sm empty:hidden"
            role="status"
          >
            {busy ? "Guardando…" : dirty ? "Cambios sin guardar" : ""}
          </span>
          <Button type="submit" variant="outline" disabled={busy || !dirty}>
            {draft.id ? "Guardar" : "Guardar borrador"}
          </Button>
          {published ? (
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (draft.id) await changeStatus(draft.id, "paused");
                  toast.success("En pausa: ya no se muestra en las webs");
                })
              }
            >
              Pausar
            </Button>
          ) : (
            <Button
              type="button"
              disabled={busy || !ready}
              onClick={() =>
                run(async () => {
                  const { id } = await save();
                  await changeStatus(id, "published");
                  toast.success("Publicado: saldrá solo en su fecha");
                })
              }
            >
              Publicar
            </Button>
          )}
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-6">
          <EditorSection
            icon="icon-[lucide--sparkles]"
            title="Producto"
            description="Lo que la gente lee en la card."
          >
            <EditorField
              label="Web del producto"
              htmlFor="websiteUrl"
              hint="Pégala y trae el nombre, el logo y la portada."
            >
              <div className="flex gap-2">
                <Input
                  id="websiteUrl"
                  type="url"
                  pattern="https://.*"
                  placeholder="https://distilled.dev"
                  value={draft.websiteUrl}
                  onChange={({ target }) =>
                    update({ websiteUrl: target.value })
                  }
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={importing || !draft.websiteUrl.includes(".")}
                  onClick={importSite}
                >
                  <span
                    aria-hidden="true"
                    className="icon-[lucide--wand-sparkles] size-4"
                  />
                  {importing ? "Buscando…" : "Autocompletar"}
                </Button>
              </div>
            </EditorField>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
              <ImagePicker
                kind="logo"
                label="Logo"
                hint="Suelta o elige"
                value={draft.logoUrl}
                onChange={(logoUrl) => update({ logoUrl })}
              />
              <ImagePicker
                kind="cover"
                label="Fondo o portada"
                hint="Opcional. Sin él, la card usa el arte de su tema."
                value={draft.coverUrl}
                onChange={(coverUrl) => update({ coverUrl })}
              />
            </div>
            <EditorField label="Fondos sugeridos">
              <div className="grid grid-cols-5 gap-2">
                {BACKGROUNDS.map(({ id, label }) => {
                  const url = backgroundUrl(id);
                  const chosen = draft.coverUrl === url;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      aria-label={`Fondo: ${label}`}
                      aria-pressed={chosen}
                      onClick={() => update({ coverUrl: chosen ? "" : url })}
                      className="cursor-pointer overflow-hidden rounded-lg border opacity-80 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:opacity-100"
                    >
                      <img
                        src={`/backgrounds/${id}-thumb.webp`}
                        alt=""
                        width={192}
                        height={108}
                        loading="lazy"
                        className="aspect-video w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </EditorField>
            <EditorField label="Nombre" htmlFor="name">
              <Input
                id="name"
                required
                maxLength={60}
                placeholder="Distilled"
                autoComplete="off"
                value={draft.name}
                onChange={({ target }) =>
                  update({
                    name: target.value,
                    ...(!slugEdited && { slug: toSlug(target.value) }),
                  })
                }
              />
            </EditorField>
            <EditorField
              label="Frase corta"
              htmlFor="taglineEs"
              hint="Di qué hace, en pocas palabras."
              aside={
                <span
                  className={`text-xs tabular-nums ${taglineLeft < 0 ? "text-amber-400" : "text-muted-foreground"}`}
                >
                  {draft.taglineEs.length}/{TAGLINE_MAX}
                </span>
              }
            >
              <Input
                id="taglineEs"
                maxLength={120}
                placeholder="Resume textos largos en segundos"
                value={draft.taglineEs}
                onChange={({ target }) => update({ taglineEs: target.value })}
                onBlur={() => {
                  if (autoEnglish) void translate();
                }}
              />
            </EditorField>
            <EditorField
              label="En inglés"
              htmlFor="taglineEn"
              hint={
                canTranslate
                  ? "Se traduce sola. Si la corriges, se respeta tu versión."
                  : "Opcional. Si la dejas vacía, la card en inglés usa la frase en español."
              }
              aside={
                canTranslate && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={translating || !draft.taglineEs}
                    onClick={() => {
                      setAutoEnglish(true);
                      void translate(true);
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="icon-[lucide--languages] size-3.5"
                    />
                    {translating ? "Traduciendo…" : "Traducir"}
                  </Button>
                )
              }
            >
              <Input
                id="taglineEn"
                maxLength={120}
                placeholder="Summarize long texts in seconds"
                value={draft.taglineEn}
                onChange={({ target }) => {
                  setAutoEnglish(false);
                  update({ taglineEn: target.value });
                }}
              />
            </EditorField>
            <EditorField label="Color del producto">
              <ColorPicker
                value={draft.accentColor}
                emptyLabel="Quitar"
                onChange={(accentColor) => update({ accentColor })}
              />
            </EditorField>
          </EditorSection>

          <EditorSection
            icon="icon-[lucide--calendar-days]"
            title="Fecha"
            description="La card aparece y desaparece sola."
          >
            <EditorField
              label="Día en Product Hunt"
              htmlFor="launchDay"
              hint={
                draft.launchDay
                  ? `Sale el ${formatLima(productHuntLaunchAt(draft.launchDay))}, hora de Lima.`
                  : "La hora la pone Product Hunt."
              }
            >
              <DatePicker
                id="launchDay"
                value={draft.launchDay}
                placeholder="Elige el día"
                markedDays={others.map(({ day }) => day)}
                onChange={(launchDay) => update({ launchDay })}
              />
            </EditorField>
            {sameDay.length > 0 && (
              <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-amber-200 text-sm">
                Ese día también sale{" "}
                {sameDay.map(({ name }) => name).join(" y ")}. Se repartirán la
                card según tus Ajustes.
              </p>
            )}
            <div className="grid gap-4 border-t pt-6">
              <label
                htmlFor="hasEvent"
                className="flex cursor-pointer items-center justify-between gap-4"
              >
                <span>
                  <span className="block font-medium text-sm">
                    Reunión del equipo
                  </span>
                  <span className="text-muted-foreground text-xs">
                    Solo se ve en este panel.
                  </span>
                </span>
                <Switch
                  id="hasEvent"
                  checked={draft.eventAt !== ""}
                  disabled={!draft.launchDay && !draft.eventAt}
                  onCheckedChange={(on) =>
                    update(
                      on
                        ? { eventAt: `${draft.launchDay}T10:00` }
                        : { eventAt: "", eventUrl: "" },
                    )
                  }
                />
              </label>
              {draft.eventAt && (
                <div className="grid gap-4 sm:grid-cols-[1fr_130px]">
                  <DatePicker
                    id="eventDay"
                    value={eventDay}
                    placeholder="Elige el día"
                    onChange={(day) =>
                      update({ eventAt: `${day}T${eventTime}` })
                    }
                  />
                  <Select
                    value={eventTime}
                    onValueChange={(time) =>
                      update({ eventAt: `${eventDay}T${time}` })
                    }
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-label="Hora de la reunión en Lima"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[...new Set([...TIMES, eventTime])]
                        .sort()
                        .map((time) => (
                          <SelectItem key={time} value={time}>
                            {time}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="url"
                    pattern="https://.*"
                    aria-label="Enlace de la reunión"
                    placeholder="https://meet.google.com/…"
                    className="sm:col-span-2"
                    value={draft.eventUrl}
                    onChange={({ target }) =>
                      update({ eventUrl: target.value })
                    }
                  />
                </div>
              )}
            </div>
          </EditorSection>

          <EditorSection
            icon="icon-[lucide--link]"
            title="Enlaces"
            description="A dónde lleva el botón de la card."
          >
            <EditorField
              label="Product Hunt"
              htmlFor="productHuntUrl"
              hint="Desde el lanzamiento, el botón lleva aquí. Puedes agregarlo después."
            >
              <Input
                id="productHuntUrl"
                type="url"
                pattern="https://.*"
                placeholder="https://www.producthunt.com/products/…"
                value={draft.productHuntUrl}
                onChange={({ target }) =>
                  update({ productHuntUrl: target.value })
                }
              />
            </EditorField>
          </EditorSection>

          <details className="group rounded-xl border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between p-6 font-semibold focus-visible:outline-2 focus-visible:outline-ring">
              Opciones avanzadas
              <span
                aria-hidden="true"
                className="icon-[lucide--chevron-down] size-4 transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="grid gap-6 border-t p-6 sm:grid-cols-2">
              <EditorField
                label="Nombre en el enlace"
                htmlFor="slug"
                hint={`Se crea solo. El botón usará …/${draft.slug || "producto"}`}
              >
                <Input
                  id="slug"
                  maxLength={60}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  value={draft.slug}
                  onChange={({ target }) => {
                    setSlugEdited(target.value !== "");
                    update({ slug: target.value });
                  }}
                />
              </EditorField>
              <EditorField
                label="Página de aviso"
                htmlFor="teaserUrl"
                hint="Antes del lanzamiento, el botón lleva aquí."
              >
                <Input
                  id="teaserUrl"
                  type="url"
                  pattern="https://.*"
                  placeholder="https://…"
                  value={draft.teaserUrl}
                  onChange={({ target }) => update({ teaserUrl: target.value })}
                />
              </EditorField>
              <EditorField label="Días de anuncio previo" htmlFor="teaserDays">
                <Input
                  id="teaserDays"
                  type="number"
                  min={0}
                  max={60}
                  placeholder={`${settings.teaserDays} (general)`}
                  value={draft.teaserDays}
                  onChange={({ target }) =>
                    update({ teaserDays: target.value })
                  }
                />
              </EditorField>
              <EditorField
                label="Horas visible después del lanzamiento"
                htmlFor="recapHours"
              >
                <Input
                  id="recapHours"
                  type="number"
                  min={0}
                  max={720}
                  placeholder={`${settings.recapHours} (general)`}
                  value={draft.recapHours}
                  onChange={({ target }) =>
                    update({ recapHours: target.value })
                  }
                />
              </EditorField>
              <EditorField label="Si coincide con otro lanzamiento">
                <Segmented
                  label="Prioridad"
                  value={draft.priority}
                  choices={[
                    { value: "0", label: "Normal" },
                    { value: "50", label: "Alta" },
                    { value: "100", label: "Máxima" },
                  ]}
                  onChange={(priority) => update({ priority })}
                />
              </EditorField>
            </div>
          </details>
        </div>

        {payload && (
          <PreviewPanel
            payload={payload}
            extra={
              <>
                <div className="grid gap-4 border-t px-1 pt-4">
                  <div>
                    <h3 className="font-medium text-sm">
                      Míralo en cada diseño
                    </h3>
                    <p className="mt-0.5 text-muted-foreground text-xs">
                      Aquí solo pruebas.{" "}
                      {draft.id ? (
                        <a
                          href={`/placements/new?product=${draft.id}`}
                          className="text-foreground underline underline-offset-4"
                        >
                          Crear una card con este producto
                        </a>
                      ) : (
                        "Al guardar, podrás crear su card."
                      )}
                    </p>
                  </div>
                  <Segmented
                    label="Formato"
                    value={style.format}
                    choices={FORMATS}
                    onChange={(format) => setStyle({ ...style, format })}
                  />
                  <Segmented
                    label="Modo de color"
                    value={style.colorScheme}
                    choices={SCHEMES.slice(0, 2)}
                    onChange={(colorScheme) =>
                      setStyle({ ...style, colorScheme })
                    }
                  />
                  <ThemePicker
                    value={style.theme}
                    onChange={(theme) =>
                      setStyle({
                        ...style,
                        theme,
                        radius: radiusFor(theme, style.radius),
                      })
                    }
                  />
                </div>
                {!published && (
                  <ul className="grid gap-2 border-t px-1 pt-4 text-sm">
                    {checklist.map(({ label, done }) => (
                      <li
                        key={label}
                        className={`flex items-center gap-2 ${done ? "" : "text-muted-foreground"}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-4 ${done ? "icon-[lucide--circle-check] text-emerald-400" : "icon-[lucide--circle-dashed]"}`}
                        />
                        {label}
                        <span className="sr-only">
                          {done ? "listo" : "pendiente"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            }
          />
        )}
      </div>
    </form>
  );
}
