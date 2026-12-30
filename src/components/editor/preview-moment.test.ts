import { expect, test } from "bun:test";
import { phaseAt, previewMoment } from "./preview-moment";

const HOUR = 3_600_000;
const launch = { launchAt: 1000 * HOUR, liveUntil: 1024 * HOUR };

test("counts down from the real time before the launch", () => {
  const now = launch.launchAt - 107 * HOUR;
  expect(phaseAt(launch, now)).toBe("teaser");
  expect(previewMoment(launch, "teaser", now)).toBe(now);
});

test("samples the phases that are not happening now", () => {
  const now = launch.launchAt + 5 * HOUR;
  expect(previewMoment(launch, "live", now)).toBe(now);
  expect(previewMoment(launch, "teaser", now)).toBeLessThan(launch.launchAt);
  expect(previewMoment(launch, "recap", now)).toBeGreaterThan(launch.liveUntil);
});
