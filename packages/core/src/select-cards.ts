import type {
  CardSelection,
  LaunchPayload,
  LaunchPhase,
  PlacementPayload,
  ResolvedLaunch,
} from "./contract";

const HOUR_MS = 3_600_000;
const PHASE_RANK = { recap: 1, teaser: 2, live: 3 } as const;

function getPhase(launch: LaunchPayload, now: number): LaunchPhase | null {
  if (now >= launch.launchAt && now < launch.liveUntil) return "live";
  if (now >= launch.teaserAt && now < launch.launchAt) return "teaser";
  if (now >= launch.liveUntil && now < launch.recapUntil) return "recap";
  return null;
}

/**
 * Puts the launches being announced ahead of any already launched. Without one,
 * the latest launch stays until its recap ends, and a scheduled launch never shows alone.
 */
export function announcedFirst(
  payload: PlacementPayload,
  now: number,
): PlacementPayload {
  const { launches } = payload;
  const hasPhase = (...phases: LaunchPhase[]) =>
    launches.some((launch) => {
      const phase = getPhase(launch, now);
      return phase !== null && phases.includes(phase);
    });
  if (hasPhase("teaser")) {
    return {
      ...payload,
      launches: launches.filter(({ launchAt }) => launchAt > now),
    };
  }
  return hasPhase("live", "recap") ? payload : { ...payload, launches: [] };
}

function compare(a: LaunchPayload, b: LaunchPayload, nextFirst = false) {
  if (nextFirst && a.launchAt !== b.launchAt) return a.launchAt - b.launchAt;
  if (a.priority !== b.priority) return b.priority - a.priority;
  if (a.launchAt !== b.launchAt) return a.launchAt - b.launchAt;
  return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
}

export function selectCards(
  payload: PlacementPayload,
  now: number,
): CardSelection {
  const { launches, rotation } = payload;
  let winningPhase: LaunchPhase | null = null;
  let winningRank = 0;
  let winners: LaunchPayload[] = [];
  let changesAt: number | null = null;

  const track = (t: number) => {
    if (t > now && (changesAt === null || t < changesAt)) changesAt = t;
  };

  for (const launch of launches) {
    track(launch.teaserAt);
    track(launch.launchAt);
    track(launch.liveUntil);
    track(launch.recapUntil);

    const phase = getPhase(launch, now);
    if (phase === null) continue;
    const rank = PHASE_RANK[phase];
    if (rank > winningRank) {
      winningRank = rank;
      winningPhase = phase;
      winners = [launch];
    } else if (rank === winningRank) {
      winners.push(launch);
    }
  }

  const { mode } = rotation;
  let current: ResolvedLaunch[] = [];
  if (winningPhase !== null) {
    if (mode === "priority") {
      let best = winners[0];
      for (const candidate of winners) {
        if (best && compare(candidate, best) < 0) best = candidate;
      }
      if (best) current = [{ launch: best, phase: winningPhase }];
    } else {
      if (winners.length > 1) winners.sort((a, b) => compare(a, b));
      if (mode === "carousel") {
        current = winners.map((launch) => ({ launch, phase: winningPhase }));
      } else {
        const hour = Math.floor(now / HOUR_MS);
        const len = winners.length;
        const winner = winners[((hour % len) + len) % len];
        if (winner) current = [{ launch: winner, phase: winningPhase }];
        if (len > 1) track((hour + 1) * HOUR_MS);
      }
    }
  }

  let next: LaunchPayload | null = null;
  const singleId = mode !== "carousel" ? current[0]?.launch.id : undefined;
  for (const launch of launches) {
    if (launch.launchAt <= now) continue;
    const inCurrent =
      mode === "carousel"
        ? winningPhase !== null && getPhase(launch, now) === winningPhase
        : launch.id === singleId;
    if (!inCurrent && (next === null || compare(launch, next, true) < 0)) {
      next = launch;
    }
  }

  return { current, next, changesAt };
}
