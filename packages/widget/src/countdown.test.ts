import { describe, expect, test } from "bun:test";
import { formatCountdown, getCountdownParts } from "./countdown";

describe("countdown", () => {
  test("computes parts and clamps negative diffs to zero", () => {
    const now = 1_000_000;
    expect(getCountdownParts(now + 90_061_000, now)).toEqual({
      days: 1,
      hours: 1,
      minutes: 1,
      seconds: 1,
      totalSeconds: 90_061,
    });
    expect(getCountdownParts(now - 5000, now).totalSeconds).toBe(0);
  });

  test("formats compact readable strings", () => {
    const now = 0;
    expect(formatCountdown(90_061_000, now)).toBe("1d 01h 01m 01s");
    expect(formatCountdown(3_665_000, now)).toBe("01h 01m 05s");
    expect(formatCountdown(125_000, now)).toBe("02m 05s");
    expect(formatCountdown(0, now)).toBe("00m 00s");
  });
});

