import type {
  ColorScheme,
  LaunchPayload,
  Locale,
  PlacementPayload,
  ResolvedLaunch,
} from "@launch-card/core";
import { resolveCarouselKey } from "./carousel";
import { formatCountdown } from "./countdown";
import { getMessages } from "./messages";
import { sanitizeColor, sanitizeUrl } from "./security";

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
  onDismiss: () => void;
  carousel?: CarouselRenderOptions | null;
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

export function renderCard(params: RenderParams): RenderResult | null {
  const {
    payload,
    resolved,
    next,
    locale,
    now,
    allowLocalhostHttp,
    onDismiss,
    carousel,
    signal,
  } = params;
  const { launch, phase } = resolved;
  const { style, brand } = payload;

  const safeHref = sanitizeUrl(launch.href, allowLocalhostHttp);
  if (!safeHref) return null;

  const messages = getMessages(locale);
  const effectiveScheme = resolveColorScheme(style.colorScheme);
  const format = style.format === "agenda" ? "vertical" : style.format;
  const isDismissible = format === "bar" || format === "floating";

  const root = el("div", "lc-root");
  root.dataset.format = format;
  root.dataset.theme = "mono";
  root.dataset.scheme = effectiveScheme;
  root.dataset.phase = phase;
  root.style.setProperty("--lc-radius", `${style.radius}px`);

  const accent =
    sanitizeColor(style.accentColor) ?? sanitizeColor(launch.accentColor);
  if (accent) root.style.setProperty("--lc-accent", accent);

  const card = el("section", "lc-card");
  card.setAttribute("aria-label", messages.regionLabel);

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

  const safeCover =
    style.showCover && format !== "bar"
      ? sanitizeUrl(launch.coverUrl, allowLocalhostHttp)
      : null;
  if (safeCover) {
    card.append(
      createSafeImage(safeCover, launch.name, 320, 180, "lc-cover", signal),
    );
  }

  const body = el("div", "lc-body");
  const top = el("div", "lc-top");
  const badge = el("span", "lc-badge");

  if (phase === "live") {
    const dot = el("span", "lc-dot");
    dot.setAttribute("aria-hidden", "true");
    badge.append(dot);
  }

  badge.append(el("span", "", messages.phaseText(phase, launch.launchAt, now)));
  top.append(badge);

  let closeButton: HTMLButtonElement | null = null;
  if (isDismissible) {
    closeButton = el("button", "lc-close", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", messages.closeLabel);
    closeButton.addEventListener("click", onDismiss, { signal });
    if (format === "floating") top.append(closeButton);
  }

  body.append(top);

  const head = el("div", "lc-head");
  const safeLogo = sanitizeUrl(launch.logoUrl, allowLocalhostHttp);
  if (safeLogo) {
    const size = format === "bar" ? 24 : 36;
    head.append(
      createSafeImage(safeLogo, launch.name, size, size, "lc-logo", signal),
    );
  }

  const titles = el("div", "lc-titles");
  titles.append(el("span", "lc-name", launch.name));

  const taglineText = launch.copy[locale]?.tagline ?? launch.copy.en.tagline;
  if (taglineText) titles.append(el("span", "lc-tagline", taglineText));

  head.append(titles);
  body.append(head);

  let countdownEl: HTMLElement | null = null;
  if (phase === "teaser" && style.showCountdown && launch.launchAt > now) {
    countdownEl = el(
      "time",
      "lc-countdown",
      formatCountdown(launch.launchAt, now),
    );
    countdownEl.setAttribute("aria-label", messages.countdownLabel);
    body.append(countdownEl);
  }

  const actions = el("div", "lc-actions");
  const cta = el("a", "lc-cta", messages.cta);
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
  const brandUrl = brand ? sanitizeUrl(brand.url, allowLocalhostHttp) : null;
  const hasBrand = brand !== null && brandUrl !== null;

  if (format === "bar") {
    if (dotsEl) body.append(dotsEl);
    if (hasNext && next) {
      body.append(
        el("span", "lc-next", messages.nextText(next.name, next.launchAt, now)),
      );
    }
  } else if (dotsEl || hasNext || hasBrand) {
    const footer = el("div", "lc-footer");
    if (dotsEl) {
      footer.append(dotsEl);
    } else if (hasNext && next) {
      footer.append(
        el("span", "lc-next", messages.nextText(next.name, next.launchAt, now)),
      );
    }
    if (hasBrand && brand && brandUrl) {
      const brandLink = el("a", "lc-brand");
      brandLink.href = brandUrl;
      brandLink.target = "_blank";
      brandLink.rel = "noopener noreferrer";

      const logoCandidate =
        effectiveScheme === "light" ? brand.logoLightUrl : brand.logoDarkUrl;
      const safeBrandLogo = sanitizeUrl(logoCandidate, allowLocalhostHttp);
      if (safeBrandLogo) {
        brandLink.append(
          createSafeImage(safeBrandLogo, "", 14, 14, "lc-brand-logo", signal),
        );
      }
      brandLink.append(el("span", "", messages.byBrand(brand.name)));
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
  root.append(card);
  return { root, countdownEl, dotButtons };
}
