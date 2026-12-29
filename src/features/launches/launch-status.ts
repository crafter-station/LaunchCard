import type { launches } from "@/lib/db/schema";

type Launch = Pick<
  typeof launches.$inferSelect,
  "status" | "launchAt" | "teaserDays" | "recapHours"
>;
interface Timing {
  teaserDays: number;
  liveHours: number;
  recapHours: number;
}

const HOUR_MS = 3_600_000;

export function describeLaunch(launch: Launch, timing: Timing, now: number) {
  if (launch.status === "draft") return "Borrador";
  if (launch.status === "paused") return "En pausa";
  const launchAt = launch.launchAt.getTime();
  const teaserAt =
    launchAt - (launch.teaserDays ?? timing.teaserDays) * 24 * HOUR_MS;
  const liveUntil = launchAt + timing.liveHours * HOUR_MS;
  const recapUntil =
    liveUntil + (launch.recapHours ?? timing.recapHours) * HOUR_MS;
  if (now < teaserAt) return "Programado";
  if (now < launchAt) return "En anuncio";
  if (now < liveUntil) return "En vivo";
  if (now < recapUntil) return "Recién lanzado";
  return "Terminado";
}
