import { type ImpressionEvent, PLACEMENT_KEY_PATTERN } from "@launch-card/core";

export const IMPRESSION_SAMPLE_RATE = 0.1;
export const IMPRESSION_DWELL_MS = 1000;
export const IMPRESSION_THRESHOLD = 0.5;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const trackedPlacements = new Set<string>();

export function isValidImpressionEvent(event: ImpressionEvent): boolean {
  return PLACEMENT_KEY_PATTERN.test(event.key) && UUID_RE.test(event.launchId);
}

export function sendImpression(
  origin: string,
  event: ImpressionEvent,
): boolean {
  if (!origin || !isValidImpressionEvent(event)) return false;
  const url = `${origin}/api/v1/events`;
  const body = JSON.stringify(event);

  try {
    if (typeof fetch === "function") {
      // Cross-origin sendBeacon with application/json forces credentials:"include",
      // which browsers reject against Access-Control-Allow-Origin: *.
      // fetch with keepalive:true and credentials:"omit" survives unload and passes CORS.
      void fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
        credentials: "omit",
      }).catch(() => {});
      return true;
    }
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([body], { type: "application/json" });
      return navigator.sendBeacon(url, blob);
    }
  } catch {}
  return false;
}

export interface ImpressionTrackerOptions {
  origin: string;
  key: string;
  launchId: string;
  target: Element;
  sampleRate?: number;
  dwellMs?: number;
  random?: () => number;
  send?: (origin: string, event: ImpressionEvent) => boolean;
}

export function observeImpression(
  options: ImpressionTrackerOptions,
): () => void {
  const {
    origin,
    key,
    launchId,
    target,
    sampleRate = IMPRESSION_SAMPLE_RATE,
    dwellMs = IMPRESSION_DWELL_MS,
    random = Math.random,
    send = sendImpression,
  } = options;

  if (
    trackedPlacements.has(key) ||
    !isValidImpressionEvent({ key, launchId }) ||
    typeof IntersectionObserver === "undefined"
  ) {
    return () => {};
  }

  if (random() >= sampleRate) {
    trackedPlacements.add(key);
    return () => {};
  }

  let dwellTimer: ReturnType<typeof setTimeout> | null = null;
  let inView = false;
  let stopped = false;

  function clearDwell(): void {
    if (dwellTimer !== null) {
      clearTimeout(dwellTimer);
      dwellTimer = null;
    }
  }

  function isHidden(): boolean {
    return typeof document !== "undefined" && document.hidden === true;
  }

  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearDwell();
    observer.disconnect();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibility);
    }
  }

  function syncDwell(): void {
    if (stopped || trackedPlacements.has(key)) {
      stop();
      return;
    }
    if (inView && !isHidden()) {
      if (dwellTimer === null) {
        dwellTimer = setTimeout(() => {
          dwellTimer = null;
          if (
            !stopped &&
            inView &&
            !isHidden() &&
            !trackedPlacements.has(key)
          ) {
            trackedPlacements.add(key);
            send(origin, { key, launchId });
            stop();
          }
        }, dwellMs);
      }
    } else {
      clearDwell();
    }
  }

  function onVisibility(): void {
    syncDwell();
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      inView =
        entry.isIntersecting && entry.intersectionRatio >= IMPRESSION_THRESHOLD;
      syncDwell();
    },
    { threshold: [0, IMPRESSION_THRESHOLD] },
  );

  observer.observe(target);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility, {
      passive: true,
    });
  }

  return stop;
}

export function resetTrackedImpressions(): void {
  trackedPlacements.clear();
}
