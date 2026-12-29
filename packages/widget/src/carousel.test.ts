import { describe, expect, test } from "bun:test";
import {
  computeRefreshDelayMs,
  isPayloadStale,
  pickInitialIndex,
  REFRESH_JITTER_MS,
  REFRESH_TTL_MS,
  resolveCarouselKey,
  stepCarouselIndex,
} from "./carousel";

describe("carousel and refresh helpers", () => {
  test("picks random initial index within valid bounds", () => {
    expect(pickInitialIndex(0)).toBe(0);
    expect(pickInitialIndex(1)).toBe(0);
    expect(pickInitialIndex(3, () => 0)).toBe(0);
    expect(pickInitialIndex(3, () => 0.5)).toBe(1);
    expect(pickInitialIndex(3, () => 0.999)).toBe(2);
  });

  test("steps carousel index with wrap-around", () => {
    expect(stepCarouselIndex(0, 3, 1)).toBe(1);
    expect(stepCarouselIndex(2, 3, 1)).toBe(0);
    expect(stepCarouselIndex(0, 3, -1)).toBe(2);
    expect(stepCarouselIndex(0, 1, 1)).toBe(0);
  });

  test("resolves keyboard navigation keys", () => {
    expect(resolveCarouselKey("ArrowRight", 0, 3)).toBe(1);
    expect(resolveCarouselKey("ArrowLeft", 0, 3)).toBe(2);
    expect(resolveCarouselKey("Home", 2, 3)).toBe(0);
    expect(resolveCarouselKey("End", 0, 3)).toBe(2);
    expect(resolveCarouselKey("Enter", 0, 3)).toBeNull();
    expect(resolveCarouselKey("ArrowRight", 0, 1)).toBeNull();
  });

  test("computes refresh delay with jitter and staleness checks", () => {
    expect(computeRefreshDelayMs(() => 0)).toBe(REFRESH_TTL_MS);
    expect(computeRefreshDelayMs(() => 0.5)).toBe(
      REFRESH_TTL_MS + Math.floor(0.5 * REFRESH_JITTER_MS),
    );
    expect(isPayloadStale(1000, 1000 + REFRESH_TTL_MS - 1, false)).toBe(false);
    expect(isPayloadStale(1000, 1000 + REFRESH_TTL_MS, false)).toBe(true);
    expect(isPayloadStale(1000, 1000 + REFRESH_TTL_MS, true)).toBe(false);
  });
});
