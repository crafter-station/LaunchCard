import { beforeEach, describe, expect, test } from "bun:test";
import { clearDismissedMemory, isDismissed, markDismissed } from "./dismiss";

describe("dismiss storage", () => {
  beforeEach(() => {
    clearDismissedMemory();
  });

  test("tracks dismissal per placement and launch id independently", () => {
    expect(isDismissed("petdex", "launch-1")).toBe(false);
    markDismissed("petdex", "launch-1");
    expect(isDismissed("petdex", "launch-1")).toBe(true);
    expect(isDismissed("petdex", "launch-2")).toBe(false);
    expect(isDismissed("other", "launch-1")).toBe(false);
  });
});

