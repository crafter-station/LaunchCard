export const REFRESH_TTL_MS = 30 * 60 * 1000;
export const REFRESH_JITTER_MS = 5 * 60 * 1000;

export function pickInitialIndex(
  length: number,
  random: () => number = Math.random,
): number {
  if (length <= 1) return 0;
  const idx = Math.floor(random() * length);
  return Math.max(0, Math.min(length - 1, idx));
}

export function stepCarouselIndex(
  current: number,
  length: number,
  delta: number,
): number {
  if (length <= 1) return 0;
  return (((current + delta) % length) + length) % length;
}

export function resolveCarouselKey(
  key: string,
  current: number,
  length: number,
): number | null {
  if (length <= 1) return null;
  if (key === "ArrowRight") return stepCarouselIndex(current, length, 1);
  if (key === "ArrowLeft") return stepCarouselIndex(current, length, -1);
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return null;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function computeRefreshDelayMs(
  random: () => number = Math.random,
  baseMs: number = REFRESH_TTL_MS,
  jitterMs: number = REFRESH_JITTER_MS,
): number {
  return baseMs + Math.floor(random() * jitterMs);
}

export function isPayloadStale(
  lastFetchedAt: number,
  now: number,
  hidden: boolean,
  ttlMs: number = REFRESH_TTL_MS,
): boolean {
  if (hidden || lastFetchedAt <= 0) return false;
  return now - lastFetchedAt >= ttlMs;
}
