import type {
  CardSelection,
  ColorScheme,
  LaunchPayload,
  LaunchPhase,
  Locale,
  PlacementPayload,
  ResolvedLaunch,
} from "@launch-card/core";
import {
  createArt,
  createProductHuntLogo,
  createSeal,
  MARBLE_IMAGE,
  POSTER_THEMES,
  readableOn,
  resolveAccent,
  toSvgElement,
} from "./art";
import { resolveCarouselKey } from "./carousel";
import { createCountdown } from "./countdown";
import { createDitherCanvas } from "./dither-canvas";
import { formatDayMonth, getMessages } from "./messages";
import { sanitizeColor, sanitizeUrl } from "./security";
import {
  type ActiveAnimation,
  computePointerVars,
  THEME_PALETTES,
} from "./themes";

export interface CarouselRenderOptions {
  items: ResolvedLaunch[];
  activeIndex: number;
  onSelect: (index: number, focusDot: boolean) => void;
}

export interface RenderParams {
  payload: PlacementPayload;
  resolved: ResolvedLaunch;
  next: LaunchPayload | null;
  locale: Locale;
  now: number;
  allowLocalhostHttp: boolean;
  activeAnim: ActiveAnimation;
  onDismiss: () => void;
  carousel?: CarouselRenderOptions | null;
  signal: AbortSignal;
}

export interface RenderAgendaParams {
  payload: PlacementPayload;
  selection: CardSelection;
  locale: Locale;
  now: number;
  allowLocalhostHttp: boolean;
  activeAnim: ActiveAnimation;
  signal: AbortSignal;
}

export interface RenderResult {
  root: HTMLElement;
  countdownEl: HTMLElement | null;
  dotButtons: HTMLButtonElement[];
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function resolveColorScheme(scheme: ColorScheme): "dark" | "light" {
  if (scheme === "dark" || scheme === "light") return scheme;
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: light)").matches
  ) {
    return "light";
  }
  return "dark";
}

function createSafeImage(
  src: string,
  alt: string,
  width: number,
  height: number,
  className: string,
  signal: AbortSignal,
): HTMLImageElement {
  const img = el("img", className);
  img.src = src;
  img.alt = alt;
  img.width = width;
  img.height = height;
  img.loading = "lazy";
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";
  img.addEventListener("error", () => img.remove(), {
    once: true,
    passive: true,
    signal,
  });
  return img;
}

/** Click links always point to this service, wherever the card is embedded. */
function marbleImage(href = ""): string {
  try {
    return new URL(MARBLE_IMAGE, href).href;
  } catch {
    return "";
  }
}

function productHuntLogo(color = "currentColor"): SVGElement {
  const logo = toSvgElement(createProductHuntLogo(color));
  logo.classList.add("lc-ph");
  logo.setAttribute("aria-hidden", "true");
  return logo;
}

function createBrandLink(
  payload: PlacementPayload,
  effectiveScheme: "dark" | "light",
  locale: Locale,
  allowLocalhostHttp: boolean,
  signal: AbortSignal,
): HTMLAnchorElement | null {
  const { brand } = payload;
  if (!brand) return null;
  const brandUrl = sanitizeUrl(brand.url, allowLocalhostHttp);
  if (!brandUrl) return null;

  const messages = getMessages(locale);
  const brandLink = el("a", "lc-brand");
  brandLink.href = brandUrl;
  brandLink.target = "_blank";
  brandLink.rel = "noopener noreferrer";

  // Illustrated themes paint the brand tab with the inverse of the card colors.
  const onLight =
    (effectiveScheme === "light") ===
    POSTER_THEMES.includes(payload.style.theme);
  const logoCandidate = onLight ? brand.logoLightUrl : brand.logoDarkUrl;
  const safeBrandLogo = sanitizeUrl(logoCandidate, allowLocalhostHttp);
  if (safeBrandLogo) {
    brandLink.append(
      createSafeImage(safeBrandLogo, "", 16, 16, "lc-brand-logo", signal),
    );
  }
  brandLink.append(el("span", "", messages.byBrand(brand.name)));
  return brandLink;
}

function createStyledShell(params: {
  payload: PlacementPayload;
  format: string;
  phase: LaunchPhase | null;
  effectiveScheme: "dark" | "light";
  accent: string | null;
  activeAnim: ActiveAnimation;
  regionLabel: string;
  signal: AbortSignal;
}): { root: HTMLElement; card: HTMLElement } {
  const {
    payload,
    format,
    phase,
    effectiveScheme,
    accent,
    activeAnim,
    regionLabel,
    signal,
  } = params;
  const { style } = payload;
  const palette = THEME_PALETTES[style.theme][effectiveScheme];

  const root = el("div", "lc-root");
  root.dataset.format = format;
  root.dataset.theme = style.theme;
  root.dataset.scheme = effectiveScheme;
  if (POSTER_THEMES.includes(style.theme)) root.dataset.poster = "";
  if (phase) root.dataset.phase = phase;
  root.dataset.backdrop = style.backdrop;
  root.dataset.border = style.borderEffect;
  root.dataset.cursor = style.cursorEffect;
  root.dataset.anim = activeAnim;

  const rs = root.style;
  rs.setProperty("--lc-bg", palette.bg);
  rs.setProperty("--lc-surface", palette.surface);
  rs.setProperty("--lc-fg", palette.fg);
  rs.setProperty("--lc-muted", palette.muted);
  rs.setProperty("--lc-border", palette.border);
  rs.setProperty("--lc-cta-bg", palette.ctaBg);
  rs.setProperty("--lc-cta-fg", palette.ctaFg);
  rs.setProperty("--lc-badge-bg", palette.badgeBg);
  rs.setProperty("--lc-radius", `${style.radius}px`);
  const color = resolveAccent(style.theme, accent, effectiveScheme === "light");
  rs.setProperty("--lc-accent", color);
  rs.setProperty("--lc-on-accent", readableOn(color));

  const shell = el("div", "lc-shell");
  if (style.borderEffect === "beam") {
    const beam = el("div", "lc-beam");
    beam.setAttribute("aria-hidden", "true");
    shell.append(beam);
  }

  const card = el("section", "lc-card");
  card.setAttribute("aria-label", regionLabel);

  if (style.backdrop !== "none") {
    const bg = el("div", "lc-bg");
    bg.setAttribute("aria-hidden", "true");
    card.append(bg);
  }

  const hasFxLayer =
    style.cursorEffect === "spotlight" || style.theme === "holo";
  if (hasFxLayer) {
    const fx = el("div", "lc-fx");
    fx.setAttribute("aria-hidden", "true");
    card.append(fx);
  }

  const wantsPointer = style.cursorEffect !== "none" || style.theme === "holo";
  if (wantsPointer) {
    let cachedRect: DOMRect | null = null;
    let rafId: number | null = null;
    let lastX = 0;
    let lastY = 0;

    const applyPointer = () => {
      rafId = null;
      if (!cachedRect || root.dataset.anim !== "cursor") return;
      const { nx, ny, rx, ry } = computePointerVars(lastX, lastY, cachedRect);
      if (style.cursorEffect === "tilt") {
        rs.setProperty("--lc-rx", `${rx}deg`);
        rs.setProperty("--lc-ry", `${ry}deg`);
      }
      if (style.cursorEffect === "spotlight") {
        const sx = Math.round((nx - 0.5) * cachedRect.width);
        const sy = Math.round((ny - 0.5) * cachedRect.height);
        rs.setProperty("--lc-sx", `${sx}px`);
        rs.setProperty("--lc-sy", `${sy}px`);
      }
      if (style.theme === "holo") {
        const hx = ((nx - 0.5) * 32).toFixed(1);
        const hy = ((ny - 0.5) * 32).toFixed(1);
        rs.setProperty("--lc-hx", `${hx}%`);
        rs.setProperty("--lc-hy", `${hy}%`);
      }
    };

    card.addEventListener(
      "pointerenter",
      () => {
        if (root.dataset.anim !== "cursor") return;
        cachedRect = card.getBoundingClientRect();
        root.dataset.hover = "1";
      },
      { passive: true, signal },
    );

    card.addEventListener(
      "pointermove",
      (event) => {
        if (root.dataset.anim !== "cursor") return;
        if (!cachedRect) cachedRect = card.getBoundingClientRect();
        lastX = event.clientX;
        lastY = event.clientY;
        if (rafId === null && typeof requestAnimationFrame === "function") {
          rafId = requestAnimationFrame(applyPointer);
        }
      },
      { passive: true, signal },
    );

    card.addEventListener(
      "pointerleave",
      () => {
        cachedRect = null;
        if (rafId !== null && typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        delete root.dataset.hover;
      },
      { passive: true, signal },
    );

    signal.addEventListener(
      "abort",
      () => {
        if (rafId !== null && typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      },
      { once: true },
    );
  }

  shell.append(card);
  root.append(shell);
  return { root, card };
}

function getLaunchPhase(
  launch: LaunchPayload,
  now: number,
): LaunchPhase | null {
  if (now >= launch.launchAt && now < launch.liveUntil) return "live";
  if (now >= launch.teaserAt && now < launch.launchAt) return "teaser";
  if (now >= launch.liveUntil && now < launch.recapUntil) return "recap";
  return null;
}

export function renderAgenda(params: RenderAgendaParams): RenderResult | null {
  const {
    payload,
    selection,
    locale,
    now,
    allowLocalhostHttp,
    activeAnim,
    signal,
  } = params;

  const items = payload.launches
    .filter((launch) => launch.recapUntil > now)
    .sort((a, b) => {
      if (a.launchAt !== b.launchAt) return a.launchAt - b.launchAt;
      if (a.priority !== b.priority) return b.priority - a.priority;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    })
    .slice(0, 10);

  const safeItems = items
    .map((launch) => ({
      launch,
      href: sanitizeUrl(launch.href, allowLocalhostHttp),
    }))
    .filter(
      (entry): entry is { launch: LaunchPayload; href: string } =>
        entry.href !== null,
    );

  if (safeItems.length === 0) return null;

  const highlightId =
    selection.current[0]?.launch.id ??
    selection.next?.id ??
    safeItems[0]?.launch.id ??
    null;

  const messages = getMessages(locale);
  const effectiveScheme = resolveColorScheme(payload.style.colorScheme);
  const accent = sanitizeColor(payload.style.accentColor);
  const hasLive = selection.current.some((c) => c.phase === "live");

  const { root, card } = createStyledShell({
    payload,
    format: "agenda",
    phase: hasLive ? "live" : null,
    effectiveScheme,
    accent,
    activeAnim,
    regionLabel: messages.agendaTitle,
    signal,
  });

  const head = el("div", "lc-ag-head");
  const headArt = toSvgElement(
    createArt({
      theme: payload.style.theme,
      accent,
      seed: payload.key,
      phase: null,
      light: effectiveScheme === "light",
      image: marbleImage(items[0]?.href),
    }),
  );
  headArt.setAttribute("aria-hidden", "true");
  head.append(headArt);
  const title = el("span", "lc-ag-title");
  title.append(productHuntLogo("#ff6154"), messages.agendaTitle);
  head.append(title);
  card.append(head);

  const list = el("div", "lc-ag-list");
  for (const { launch, href } of safeItems) {
    const row = el("a", "lc-ag-row");
    row.href = href;
    row.target = "_blank";
    row.rel = "noopener noreferrer";
    if (launch.id === highlightId) {
      row.dataset.active = "true";
    }

    const { day, month } = formatDayMonth(locale, launch.launchAt);
    const dateBox = el("div", "lc-ag-date");
    dateBox.append(
      el("span", "lc-ag-day", day),
      el("span", "lc-ag-mon", month),
    );
    row.append(dateBox);

    const safeLogo = sanitizeUrl(launch.logoUrl, allowLocalhostHttp);
    if (safeLogo) {
      row.append(
        createSafeImage(safeLogo, launch.name, 28, 28, "lc-ag-logo", signal),
      );
    } else {
      const mono = el(
        "span",
        "lc-ag-mono",
        launch.name.charAt(0).toUpperCase() || "?",
      );
      mono.setAttribute("aria-hidden", "true");
      const rowAccent = sanitizeColor(launch.accentColor);
      if (rowAccent) mono.style.setProperty("--lc-row-accent", rowAccent);
      row.append(mono);
    }

    const info = el("div", "lc-ag-info");
    info.append(el("span", "lc-ag-name", launch.name));
    const tagline = launch.copy[locale]?.tagline ?? launch.copy.en.tagline;
    if (tagline) info.append(el("span", "lc-ag-tag", tagline));
    row.append(info);

    const rowPhase = getLaunchPhase(launch, now);
    row.append(
      el(
        "span",
        "lc-ag-pill",
        messages.agendaStatus(rowPhase, launch.launchAt, now),
      ),
    );

    list.append(row);
  }
  card.append(list);

  const brandLink = createBrandLink(
    payload,
    effectiveScheme,
    locale,
    allowLocalhostHttp,
    signal,
  );
  if (brandLink) {
    const footer = el("div", "lc-footer");
    footer.append(brandLink);
    card.append(footer);
  }

  return { root, countdownEl: null, dotButtons: [] };
}

export function renderCard(params: RenderParams): RenderResult | null {
  const {
    payload,
    resolved,
    next,
    locale,
    now,
    allowLocalhostHttp,
    activeAnim,
    onDismiss,
    carousel,
    signal,
  } = params;
  const { launch, phase } = resolved;
  const { style } = payload;

  const safeHref = sanitizeUrl(launch.href, allowLocalhostHttp);
  if (!safeHref) return null;

  const messages = getMessages(locale);
  const effectiveScheme = resolveColorScheme(style.colorScheme);
  const format = style.format === "agenda" ? "vertical" : style.format;
  const isDismissible = format === "bar" || format === "floating";
  const accent =
    sanitizeColor(style.accentColor) ?? sanitizeColor(launch.accentColor);

  const { root, card } = createStyledShell({
    payload,
    format,
    phase,
    effectiveScheme,
    accent,
    activeAnim,
    regionLabel: messages.regionLabel,
    signal,
  });

  const dotButtons: HTMLButtonElement[] = [];

  if (carousel && carousel.items.length > 1) {
    card.addEventListener(
      "keydown",
      (event) => {
        const nextIdx = resolveCarouselKey(
          event.key,
          carousel.activeIndex,
          carousel.items.length,
        );
        if (nextIdx === null) return;
        event.preventDefault();
        const focusDot =
          event.target instanceof Element &&
          event.target.classList.contains("lc-dot-btn");
        carousel.onSelect(nextIdx, focusDot);
      },
      { signal },
    );
  }

  const hero = el("div", "lc-hero");
  const art = toSvgElement(
    createArt({
      theme: style.theme,
      accent,
      seed: launch.slug,
      phase,
      light: effectiveScheme === "light",
      image: marbleImage(launch.href),
    }),
  );
  art.setAttribute("aria-hidden", "true");
  hero.append(art);
  const safeCover =
    style.showCover && format !== "bar"
      ? sanitizeUrl(launch.coverUrl, allowLocalhostHttp)
      : null;
  if (style.theme === "dither") {
    const ditherCanvas = createDitherCanvas({
      root,
      accent: resolveAccent(style.theme, accent, effectiveScheme === "light"),
      light: effectiveScheme === "light",
      coverUrl: safeCover,
      signal,
    });
    if (ditherCanvas) art.replaceWith(ditherCanvas);
  } else if (safeCover) {
    hero.append(createSafeImage(safeCover, "", 360, 180, "lc-cover", signal));
  }

  const badge = el("span", "lc-badge");
  const dot = el("span", "lc-dot");
  dot.setAttribute("aria-hidden", "true");
  badge.append(
    dot,
    productHuntLogo("#ff6154"),
    el("span", "", messages.phaseText(phase, launch.launchAt, now)),
  );
  hero.append(badge);
  card.append(hero);

  const { day, month } = formatDayMonth(locale, launch.launchAt);
  if (POSTER_THEMES.includes(style.theme)) {
    hero.append(el("span", "lc-date", `${day} ${month}`));
  } else if (format !== "bar") {
    const seal = el("div", "lc-seal");
    seal.setAttribute("aria-hidden", "true");
    const color = resolveAccent(style.theme, accent);
    seal.append(
      toSvgElement(
        phase === "live"
          ? createSeal(color, "LIVE", "")
          : createSeal(color, day, month),
      ),
    );
    hero.append(seal);
  }

  const body = el("div", "lc-body");

  let closeButton: HTMLButtonElement | null = null;
  if (isDismissible) {
    closeButton = el("button", "lc-close", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", messages.closeLabel);
    closeButton.addEventListener("click", onDismiss, { signal });
    if (format === "floating") card.append(closeButton);
  }

  const head = el("div", "lc-head");
  const safeLogo = sanitizeUrl(launch.logoUrl, allowLocalhostHttp);
  if (safeLogo) {
    const size = format === "bar" ? 36 : 72;
    head.append(
      createSafeImage(safeLogo, launch.name, size, size, "lc-logo", signal),
    );
  } else {
    const mono = el(
      "span",
      "lc-logo lc-mono",
      launch.name.charAt(0).toUpperCase(),
    );
    mono.setAttribute("aria-hidden", "true");
    head.append(mono);
  }

  const titles = el("div", "lc-titles");
  titles.append(el("span", "lc-name", launch.name));

  const taglineText = launch.copy[locale]?.tagline ?? launch.copy.en.tagline;
  if (taglineText) titles.append(el("span", "lc-tagline", taglineText));

  head.append(titles);
  body.append(head);

  let countdownEl: HTMLElement | null = null;
  if (phase === "teaser" && style.showCountdown && launch.launchAt > now) {
    countdownEl = createCountdown(launch.launchAt, now, locale);
    countdownEl.setAttribute("aria-label", messages.countdownLabel);
    body.append(countdownEl);
  }

  const actions = el("div", "lc-actions");
  const cta = el("a", "lc-cta");
  cta.append(productHuntLogo(), messages.cta);
  cta.href = safeHref;
  cta.target = "_blank";
  cta.rel = "noopener noreferrer";
  actions.append(cta);

  if (closeButton && format === "bar") actions.append(closeButton);
  body.append(actions);

  let dotsEl: HTMLElement | null = null;
  if (carousel && carousel.items.length > 1) {
    dotsEl = el("div", "lc-dots");
    dotsEl.setAttribute("role", "group");
    dotsEl.setAttribute("aria-label", messages.carouselLabel);

    for (let i = 0; i < carousel.items.length; i += 1) {
      const item = carousel.items[i];
      if (!item) continue;
      const btn = el("button", "lc-dot-btn");
      btn.type = "button";
      btn.setAttribute(
        "aria-label",
        messages.slideLabel(item.launch.name, i, carousel.items.length),
      );
      if (i === carousel.activeIndex) {
        btn.setAttribute("aria-current", "true");
      }
      btn.append(el("span", "lc-dot-pip"));
      const idx = i;
      btn.addEventListener("click", () => carousel.onSelect(idx, false), {
        signal,
      });
      dotButtons.push(btn);
      dotsEl.append(btn);
    }
  }

  const hasNext = style.showNext && next !== null;
  const brandLink = createBrandLink(
    payload,
    effectiveScheme,
    locale,
    allowLocalhostHttp,
    signal,
  );

  if (format === "bar") {
    if (dotsEl) body.append(dotsEl);
    if (hasNext && next) {
      body.append(
        el("span", "lc-next", messages.nextText(next.name, next.launchAt, now)),
      );
    }
  } else if (dotsEl || hasNext || brandLink) {
    const footer = el("div", "lc-footer");
    if (dotsEl) {
      footer.append(dotsEl);
    } else if (hasNext && next) {
      footer.append(
        el("span", "lc-next", messages.nextText(next.name, next.launchAt, now)),
      );
    }
    if (brandLink) {
      footer.append(brandLink);
    }
    body.append(footer);
    if (dotsEl && hasNext && next) {
      body.append(
        el("span", "lc-next", messages.nextText(next.name, next.launchAt, now)),
      );
    }
  }

  card.append(body);
  return { root, countdownEl, dotButtons };
}
