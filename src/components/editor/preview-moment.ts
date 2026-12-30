import type { LaunchPayload, LaunchPhase } from "@launch-card/core";

const HOUR_MS = 3_600_000;
type Times = Pick<LaunchPayload, "launchAt" | "liveUntil">;

export function phaseAt(launch: Times, now: number): LaunchPhase {
  if (now < launch.launchAt) return "teaser";
  return now < launch.liveUntil ? "live" : "recap";
}

/** The real time when the launch is in that phase right now, otherwise a sample of it. */
export function previewMoment(launch: Times, phase: LaunchPhase, now: number) {
  if (phaseAt(launch, now) === phase) return now;
  if (phase === "live") return launch.launchAt + HOUR_MS;
  if (phase === "recap") return launch.liveUntil + HOUR_MS;
  return launch.launchAt - 27 * HOUR_MS;
}
