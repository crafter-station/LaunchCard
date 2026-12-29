import {
  type CardSelection,
  type LaunchPhase,
  type PlacementPayload,
  type ResolvedLaunch,
  selectCards,
} from "@launch-card/core";
import {
  computeRefreshDelayMs,
  isPayloadStale,
  pickInitialIndex,
  prefersReducedMotion,
  REFRESH_TTL_MS,
  stepCarouselIndex,
} from "./carousel";
import {
  type ClockSubscriber,
  subscribeClock,
  updateClockState,
} from "./clock";
import { updateCountdown } from "./countdown";
import { isDismissed, markDismissed } from "./dismiss";
import { loadThemeFonts } from "./fonts";
import { resolveLocale } from "./messages";
import { renderAgenda, renderCard } from "./render";
import {
  isLocalhostOrigin,
  validatePayload,
  validatePlacementKey,
} from "./security";
import { attachStyles } from "./styles";
import { resolveActiveAnimation } from "./themes";
import { observeImpression } from "./tracking";

const MAX_TIMEOUT_MS = 2_147_483_647;

function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.hidden === true;
}

function resolveScriptOrigin(): string {
  try {
    if (typeof import.meta.url === "string" && import.meta.url.length > 0) {
      const parsed = new URL(import.meta.url);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        parsed.origin &&
        parsed.origin !== "null"
      ) {
        return parsed.origin;
      }
    }
  } catch {}
  if (
    typeof location !== "undefined" &&
    location.origin &&
    location.origin !== "null"
  ) {
    return location.origin;
  }
  return "";
}

interface WidgetController {
  connect: () => void;
  disconnect: () => void;
  attrChanged: (
    name: string,
    oldVal: string | null,
    newVal: string | null,
  ) => void;
}

function createController(host: HTMLElement): WidgetController {
  let shadow: ShadowRoot | null = null;
  let rootNode: HTMLElement | null = null;
  let payload: PlacementPayload | null = null;
  let selection: CardSelection | null = null;
  let activeItems: ResolvedLaunch[] = [];
  let carouselSignature = "";
  let carouselIndex = 0;
  let nextAdvanceAt = 0;
  let hovered = false;
  let focused = false;
  let reducedMotion = false;
  let activePhase: LaunchPhase | null = null;
  let countdownEl: HTMLElement | null = null;
  let activeTargetMs: number | null = null;
  let lastFetchedAt = 0;
  let fetchAbort: AbortController | null = null;
  let renderAbort: AbortController | null = null;
  let hostAbort: AbortController | null = null;
  let observer: IntersectionObserver | null = null;
  let colorSchemeQuery: MediaQueryList | null = null;
  let colorSchemeHandler: (() => void) | null = null;
  let motionQuery: MediaQueryList | null = null;
  let motionHandler: (() => void) | null = null;
  let unsubscribeClock: (() => void) | null = null;
  let stopImpression: (() => void) | null = null;
  let transitionTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let connected = false;
  let hostVisible = true;
  let scriptOrigin = "";
  let allowLocalhostHttp = false;

  const clockSub: ClockSubscriber = {
    needsTick: false,
    visible: true,
    onTick: (now) => handleTick(now),
    onWake: (now) => handleWake(now),
    onHide: () => {
      clearRefreshTimer();
      if (rootNode) rootNode.dataset.anim = "none";
    },
  };

  function abortFetch(): void {
    if (fetchAbort) {
      fetchAbort.abort();
      fetchAbort = null;
    }
  }

  function abortRender(): void {
    if (renderAbort) {
      renderAbort.abort();
      renderAbort = null;
    }
  }

  function clearTransitionTimer(): void {
    if (transitionTimer !== null) {
      clearTimeout(transitionTimer);
      transitionTimer = null;
    }
  }

  function clearRefreshTimer(): void {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  function unbindColorSchemeListener(): void {
    if (colorSchemeQuery && colorSchemeHandler) {
      colorSchemeQuery.removeEventListener("change", colorSchemeHandler);
    }
    colorSchemeQuery = null;
    colorSchemeHandler = null;
  }

  function bindColorSchemeListener(): void {
    unbindColorSchemeListener();
    if (
      payload?.style.colorScheme !== "auto" ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const handler = () => {
      if (connected && payload) {
        syncAndRender(Date.now());
      }
    };
    mq.addEventListener("change", handler);
    colorSchemeQuery = mq;
    colorSchemeHandler = handler;
  }

  function unbindMotionListener(): void {
    if (motionQuery && motionHandler) {
      motionQuery.removeEventListener("change", motionHandler);
    }
    motionQuery = null;
    motionHandler = null;
  }

  function bindMotionListener(): void {
    unbindMotionListener();
    reducedMotion = prefersReducedMotion();
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => {
      reducedMotion = mq.matches;
      syncClockNeeds();
    };
    mq.addEventListener("change", handler);
    motionQuery = mq;
    motionHandler = handler;
  }

  function canAutoAdvance(): boolean {
    return activeItems.length > 1 && !hovered && !focused && !reducedMotion;
  }

  function resetAdvanceDeadline(now: number): void {
    const interval = payload?.rotation.intervalMs ?? 8000;
    nextAdvanceAt = now + interval;
  }

  function computeAnim() {
    if (!payload) return "none" as const;
    return resolveActiveAnimation({
      theme: payload.style.theme,
      borderEffect: payload.style.borderEffect,
      cursorEffect: payload.style.cursorEffect,
      phase: activePhase,
      reducedMotion,
      visible: clockSub.visible && !isDocumentHidden(),
    });
  }

  function syncClockNeeds(): void {
    const isFloating = payload?.style.format === "floating";
    clockSub.visible = isFloating ? true : hostVisible;
    clockSub.needsTick = countdownEl !== null || canAutoAdvance();
    if (rootNode) {
      rootNode.dataset.anim = computeAnim();
    }
    updateClockState();
  }

  function clearImpressionTracker(): void {
    if (stopImpression) {
      stopImpression();
      stopImpression = null;
    }
  }

  function hideCard(): void {
    abortRender();
    clearImpressionTracker();
    if (rootNode) {
      rootNode.remove();
      rootNode = null;
    }
    countdownEl = null;
    activeTargetMs = null;
    activeItems = [];
    clockSub.needsTick = false;
    host.removeAttribute("data-format");
    host.setAttribute("hidden", "");
    updateClockState();
  }

  function scheduleTransition(changesAt: number | null, now: number): void {
    clearTransitionTimer();
    if (changesAt === null || !connected) return;
    const delay = Math.min(Math.max(50, changesAt - now), MAX_TIMEOUT_MS);
    transitionTimer = setTimeout(() => {
      transitionTimer = null;
      if (connected && payload) {
        syncAndRender(Date.now());
      }
    }, delay);
  }

  function scheduleRefresh(now = Date.now()): void {
    clearRefreshTimer();
    if (!connected || !payload || isDocumentHidden()) return;
    const remainingBase =
      lastFetchedAt > 0
        ? Math.max(0, REFRESH_TTL_MS - (now - lastFetchedAt))
        : REFRESH_TTL_MS;
    const delay = Math.min(
      computeRefreshDelayMs(Math.random, remainingBase),
      MAX_TIMEOUT_MS,
    );
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (connected && !isDocumentHidden()) {
        void loadPlacement(true);
      }
    }, delay);
  }

  function renderActiveSlide(now: number, focusDot = false): void {
    if (!connected || !payload || !shadow) {
      hideCard();
      return;
    }

    const locale = resolveLocale(
      host.getAttribute("lang"),
      payload.locale,
      typeof document !== "undefined" ? document.documentElement.lang : null,
      typeof navigator !== "undefined" ? navigator.language : null,
    );

    abortRender();
    const renderController = new AbortController();
    renderAbort = renderController;

    loadThemeFonts(host.ownerDocument, payload.style.theme, scriptOrigin);
    const format = payload.style.format;
    let rendered = null;
    let trackedLaunchId: string | null = null;

    if (format === "agenda" && selection) {
      activePhase = selection.current.some((c) => c.phase === "live")
        ? "live"
        : null;
      trackedLaunchId =
        selection.current[0]?.launch.id ??
        selection.next?.id ??
        payload.launches.find((l) => l.recapUntil > now)?.id ??
        null;
      rendered = renderAgenda({
        payload,
        selection,
        locale,
        now,
        allowLocalhostHttp,
        activeAnim: computeAnim(),
        signal: renderController.signal,
      });
    } else {
      const resolved = activeItems[carouselIndex] ?? null;
      if (!resolved) {
        hideCard();
        return;
      }
      activePhase = resolved.phase;
      trackedLaunchId = resolved.launch.id;
      const placementKey = payload.key;
      const launchId = resolved.launch.id;

      rendered = renderCard({
        payload,
        resolved,
        next: selection?.next ?? null,
        locale,
        now,
        allowLocalhostHttp,
        activeAnim: computeAnim(),
        onDismiss: () => {
          markDismissed(placementKey, launchId);
          syncAndRender(Date.now());
        },
        carousel:
          activeItems.length > 1
            ? {
                items: activeItems,
                activeIndex: carouselIndex,
                onSelect: (index, shouldFocusDot) => {
                  if (index < 0 || index >= activeItems.length) return;
                  carouselIndex = index;
                  const ts = Date.now();
                  resetAdvanceDeadline(ts);
                  renderActiveSlide(ts, shouldFocusDot);
                },
              }
            : null,
        signal: renderController.signal,
      });
      activeTargetMs = resolved.launch.launchAt;
    }

    if (!rendered) {
      hideCard();
      return;
    }

    if (rootNode) {
      rootNode.replaceWith(rendered.root);
    } else {
      shadow.appendChild(rendered.root);
    }
    rootNode = rendered.root;
    countdownEl = rendered.countdownEl;
    if (format === "agenda") activeTargetMs = null;
    host.dataset.format = format;
    host.removeAttribute("hidden");
    syncClockNeeds();

    if (focusDot) {
      rendered.dotButtons[carouselIndex]?.focus();
    }

    clearImpressionTracker();
    if (trackedLaunchId) {
      const target = rendered.root.querySelector(".lc-card") ?? rendered.root;
      stopImpression = observeImpression({
        origin: scriptOrigin,
        key: payload.key,
        launchId: trackedLaunchId,
        target,
      });
    }
  }

  function syncAndRender(now: number): void {
    if (!connected || !payload || !shadow) {
      hideCard();
      return;
    }

    const nextSelection = selectCards(payload, now);
    selection = nextSelection;
    scheduleTransition(nextSelection.changesAt, now);

    const format = payload.style.format;
    if (format === "agenda") {
      carouselSignature = "";
      carouselIndex = 0;
      activeItems = [];
      renderActiveSlide(now);
      return;
    }

    const isDismissible = format === "bar" || format === "floating";
    const visibleItems = isDismissible
      ? nextSelection.current.filter(
          (item) => !isDismissed(payload?.key ?? "", item.launch.id),
        )
      : nextSelection.current;

    if (visibleItems.length === 0) {
      carouselSignature = "";
      carouselIndex = 0;
      hideCard();
      return;
    }

    const nextSignature = visibleItems.map((i) => i.launch.id).join(",");
    if (nextSignature !== carouselSignature) {
      carouselSignature = nextSignature;
      carouselIndex = pickInitialIndex(visibleItems.length);
      resetAdvanceDeadline(now);
    } else if (carouselIndex >= visibleItems.length) {
      carouselIndex = 0;
    }

    activeItems = visibleItems;
    renderActiveSlide(now);
  }

  function handleTick(now: number): void {
    if (
      selection?.changesAt !== null &&
      selection?.changesAt !== undefined &&
      now >= selection.changesAt
    ) {
      syncAndRender(now);
      return;
    }
    if (countdownEl && activeTargetMs !== null) {
      updateCountdown(countdownEl, activeTargetMs, now);
    }
    if (canAutoAdvance() && now >= nextAdvanceAt) {
      carouselIndex = stepCarouselIndex(carouselIndex, activeItems.length, 1);
      resetAdvanceDeadline(now);
      renderActiveSlide(now);
    }
  }

  function handleWake(now: number): void {
    if (!connected || !payload) return;
    if (isPayloadStale(lastFetchedAt, now, isDocumentHidden())) {
      void loadPlacement(true);
    } else {
      scheduleRefresh(now);
    }
    if (clockSub.visible) {
      handleTick(now);
    }
  }

  async function loadPlacement(isRefresh = false): Promise<void> {
    if (isRefresh && isDocumentHidden()) return;
    abortFetch();
    const key = validatePlacementKey(host.getAttribute("placement"));
    if (!key || !scriptOrigin) {
      if (!isRefresh) {
        clearTransitionTimer();
        clearRefreshTimer();
        hideCard();
      }
      return;
    }

    const controller = new AbortController();
    fetchAbort = controller;

    try {
      const url = `${scriptOrigin}/api/v1/placements/${encodeURIComponent(key)}`;
      const response = await fetch(url, {
        credentials: "omit",
        signal: controller.signal,
      });
      if (!response.ok) {
        if (isRefresh && payload) {
          scheduleRefresh();
        } else {
          clearTransitionTimer();
          hideCard();
        }
        return;
      }
      const raw: unknown = await response.json();
      if (!connected || controller.signal.aborted) return;

      const validated = validatePayload(raw);
      if (!validated) {
        if (isRefresh && payload) {
          scheduleRefresh();
        } else {
          clearTransitionTimer();
          hideCard();
        }
        return;
      }

      payload = validated;
      lastFetchedAt = Date.now();
      bindColorSchemeListener();
      syncAndRender(lastFetchedAt);
      scheduleRefresh();
    } catch {
      if (!controller.signal.aborted) {
        if (isRefresh && payload) {
          scheduleRefresh();
        } else {
          clearTransitionTimer();
          hideCard();
        }
      }
    } finally {
      if (fetchAbort === controller) {
        fetchAbort = null;
      }
    }
  }

  return {
    connect() {
      connected = true;
      if (!scriptOrigin) {
        scriptOrigin = resolveScriptOrigin();
        allowLocalhostHttp = isLocalhostOrigin(scriptOrigin);
      }
      if (!shadow) {
        shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
      }
      attachStyles(shadow);

      hostAbort?.abort();
      hostAbort = new AbortController();
      const { signal } = hostAbort;

      host.addEventListener(
        "pointerenter",
        () => {
          hovered = true;
          syncClockNeeds();
        },
        { passive: true, signal },
      );
      host.addEventListener(
        "pointerleave",
        () => {
          hovered = false;
          resetAdvanceDeadline(Date.now());
          syncClockNeeds();
        },
        { passive: true, signal },
      );
      host.addEventListener(
        "focusin",
        () => {
          focused = true;
          syncClockNeeds();
        },
        { passive: true, signal },
      );
      host.addEventListener(
        "focusout",
        (event) => {
          const related = event.relatedTarget;
          const inside =
            related instanceof Node &&
            (host.contains(related) || Boolean(shadow?.contains(related)));
          if (!inside) {
            focused = false;
            resetAdvanceDeadline(Date.now());
            syncClockNeeds();
          }
        },
        { passive: true, signal },
      );

      bindMotionListener();

      if (typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver(
          (entries) => {
            const entry = entries[entries.length - 1];
            if (!entry) return;
            hostVisible = entry.isIntersecting;
            syncClockNeeds();
          },
          { threshold: 0 },
        );
        observer.observe(host);
      }

      unsubscribeClock = subscribeClock(clockSub);

      if (payload) {
        bindColorSchemeListener();
        syncAndRender(Date.now());
        scheduleRefresh();
      } else {
        void loadPlacement(false);
      }
    },
    disconnect() {
      connected = false;
      hovered = false;
      focused = false;
      abortFetch();
      abortRender();
      clearImpressionTracker();
      hostAbort?.abort();
      hostAbort = null;
      clearTransitionTimer();
      clearRefreshTimer();
      unbindColorSchemeListener();
      unbindMotionListener();

      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (unsubscribeClock) {
        unsubscribeClock();
        unsubscribeClock = null;
      }

      clockSub.needsTick = false;
      countdownEl = null;
    },
    attrChanged(name, oldVal, newVal) {
      if (oldVal === newVal || !connected) return;
      if (name === "placement") {
        payload = null;
        selection = null;
        carouselSignature = "";
        carouselIndex = 0;
        lastFetchedAt = 0;
        clearTransitionTimer();
        clearRefreshTimer();
        void loadPlacement(false);
      } else if (name === "lang" && payload) {
        renderActiveSlide(Date.now());
      }
    },
  };
}

export function registerCrafterLaunch(): CustomElementConstructor | null {
  if (
    typeof HTMLElement === "undefined" ||
    typeof customElements === "undefined"
  ) {
    return null;
  }
  const existing = customElements.get("crafter-launch");
  if (existing) return existing;

  const controllers = new WeakMap<HTMLElement, WidgetController>();

  function getController(host: HTMLElement): WidgetController {
    let ctrl = controllers.get(host);
    if (!ctrl) {
      ctrl = createController(host);
      controllers.set(host, ctrl);
    }
    return ctrl;
  }

  class CrafterLaunchElement extends HTMLElement {
    static observedAttributes = ["placement", "lang"];

    connectedCallback(): void {
      getController(this).connect();
    }

    disconnectedCallback(): void {
      controllers.get(this)?.disconnect();
    }

    attributeChangedCallback(
      name: string,
      oldValue: string | null,
      newValue: string | null,
    ): void {
      controllers.get(this)?.attrChanged(name, oldValue, newValue);
    }
  }

  customElements.define("crafter-launch", CrafterLaunchElement);
  return CrafterLaunchElement;
}
