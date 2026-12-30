import { actions } from "astro:actions";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import {
  formatLima,
  productHuntLaunchAt,
} from "@/features/launches/launch-date";
import { BACKGROUNDS, backgroundUrl } from "@/features/media/backgrounds";
import {
  type LaunchCard,
  launchesOnCard,
} from "@/features/placements/card-for-launch";
import { toSlug } from "@/lib/slug";
import { ColorPicker } from "./color-picker";
import { EditorField, EditorSection, Segmented } from "./controls";
import { DatePicker } from "./date-picker";
import { ImagePicker } from "./image-picker";
import type { LaunchChoice } from "./launch-choices";
import { PreviewPanel } from "./preview-panel";
import {
  buildPreview,
  launchesAfter,
  type PreviewSettings,
} from "./preview-payload";
import { FORMATS, THEMES } from "./style-options";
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
  websiteUrl: string;
  productHuntUrl: string;
  teaserUrl: string;
  teaserDays: string;
  recapHours: string;
  priority: string;
}

interface ProductCard extends LaunchCard {
  name: string;
}

interface Props {
  initial: LaunchDraft;
  others: LaunchChoice[];
  cards: ProductCard[];
  settings: PreviewSettings;
  canTranslate: boolean;
}

const TAGLINE_MAX = 60;

export function LaunchEditor({
  initial,
  others,
  cards,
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
  const [mounted, setMounted] = useState(false);
  const [card = null, setCard] = useState(cards[0]);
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
              ...launchesAfter(launchesOnCard(card, others), draft.launchDay),
            ],
            settings,
            style: card?.style ?? DEFAULT_CARD_STYLE,
            showBrand: card?.showBrand ?? true,
          })
        : null,
    [mounted, draft, others, settings, card],
  );

  async function translate(text: string, to: "es" | "en") {
    if (!text.trim()) return null;
    setTranslating(true);
    const { data, error } = await actions.launches.translate(
      toFormData({ text: text.trim(), to }),
    );
    setTranslating(false);
    if (error) {
      toast.warning(
        "No se pudo traducir. Escríbelo a mano o inténtalo de nuevo.",
      );
      return null;
    }
    return data.text;
  }

  async function translateToEnglish(text = draft.taglineEs, force = false) {
    const source = text.trim();
    if (!force && draft.taglineEn && source === translatedFrom.current) {
      return draft.taglineEn;
    }
    const taglineEn = await translate(source, "en");
    if (taglineEn === null) return draft.taglineEn;
    translatedFrom.current = source;
    update({ taglineEn });
    return taglineEn;
  }

  async function translateToSpanish(english: string) {
    const taglineEs = await translate(english, "es");
    if (taglineEs === null) return;
    translatedFrom.current = taglineEs;
    setAutoEnglish(false);
    update({ taglineEs, taglineEn: english });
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
    if (!canTranslate || !tagline || draft.taglineEs) return;
    if (isSpanish) await translateToEnglish(tagline);
    else await translateToSpanish(draft.taglineEn || tagline);
  }

  async function save() {
    const taglineEn = autoEnglish
      ? await translateToEnglish()
      : draft.taglineEn;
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

  async function remove() {
    const { error } = await actions.launches.remove(
      toFormData({ id: draft.id }),
    );
    if (error) throw error;
    setSaved(draft);
    window.location.assign("/launches");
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
            {draft.name || "Nuevo producto"}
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
              hint="Pégala y trae el nombre, la frase, el logo y la portada."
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
              label="Frase corta en español"
              htmlFor="taglineEs"
              hint="Di qué hace, en pocas palabras."
              aside={
                <span className="flex items-center gap-2">
                  {canTranslate && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={
                        translating || !(draft.taglineEn || draft.taglineEs)
                      }
                      onClick={() =>
                        translateToSpanish(draft.taglineEn || draft.taglineEs)
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="icon-[lucide--languages] size-3.5"
                      />
                      Traducir del inglés
                    </Button>
                  )}
                  <span
                    className={`text-xs tabular-nums ${taglineLeft < 0 ? "text-amber-400" : "text-muted-foreground"}`}
                  >
                    {draft.taglineEs.length}/{TAGLINE_MAX}
                  </span>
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
                  if (autoEnglish) void translateToEnglish();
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
                      void translateToEnglish(draft.taglineEs, true);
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
            icon="icon-[akar-icons--product-hunt-fill]"
            title="Product Hunt"
            description="Cuándo sale y a dónde lleva el botón de la card."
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
            <EditorField
              label="Enlace del lanzamiento"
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
              <EditorField label="Si coincide con otro producto">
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
          {draft.id && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-6">
              <div>
                <h2 className="font-semibold">Eliminar producto</h2>
                <p className="mt-1 text-muted-foreground text-sm">
                  Si solo quieres ocultarlo, usa Pausar.
                </p>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="destructive" disabled={busy}>
                    <span
                      aria-hidden="true"
                      className="icon-[lucide--trash-2] size-4"
                    />
                    Eliminar
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar {saved.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Desaparecerá de todas las cards y se borrarán sus
                      métricas. No se puede deshacer.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => run(remove)}
                    >
                      Sí, eliminar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}
        </div>

        {payload && (
          <PreviewPanel
            payload={payload}
            extra={
              <>
                <ProductCards
                  productId={draft.id}
                  cards={cards}
                  selected={card}
                  onSelect={setCard}
                />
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

const labelOf = (choices: { value: string; label: string }[], value: string) =>
  choices.find((choice) => choice.value === value)?.label ?? value;

function ProductCards({
  productId,
  cards,
  selected,
  onSelect,
}: {
  productId: string | null;
  cards: ProductCard[];
  selected: ProductCard | null;
  onSelect: (card: ProductCard) => void;
}) {
  const link = "text-foreground underline underline-offset-4";
  const create = productId && (
    <a href={`/placements/new?product=${productId}`} className={link}>
      {cards.length > 0 ? "Crear otra card" : "Crear su card"}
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
            {create && " · "}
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
                {labelOf(FORMATS, card.style.format)} ·{" "}
                {labelOf(THEMES, card.style.theme)}
                {!card.isActive && " · Pausada"}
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
      {create && <p>{create}</p>}
    </div>
  );
}
