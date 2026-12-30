import type { listLaunches } from "@/features/launches/launches";
import type { FeedLaunch } from "./launch-feed";

const HOUR_MS = 3_600_000;

type LocalLaunch = Awaited<ReturnType<typeof listLaunches>>[number];

/** Images stored here are saved as paths, so they work on any domain. */
function toLocalImage(url: string | null, siteOrigin: string) {
  return url?.startsWith(`${siteOrigin}/`) ? url.slice(siteOrigin.length) : url;
}

function toFields(launch: FeedLaunch, siteOrigin: string) {
  const { id, copy, ...fields } = launch;
  return {
    ...fields,
    externalId: id,
    status: "published" as const,
    logoUrl: toLocalImage(launch.logoUrl, siteOrigin),
    coverUrl: toLocalImage(launch.coverUrl, siteOrigin),
    taglineEs: copy.es.tagline,
    taglineEn: copy.en?.tagline ?? null,
  };
}

type SyncedFields = ReturnType<typeof toFields>;

const comparable = (value: unknown) =>
  value instanceof Date ? value.getTime() : value;

function changedFields(local: LocalLaunch, fields: SyncedFields) {
  return (Object.keys(fields) as (keyof SyncedFields)[]).filter(
    (field) => comparable(local[field]) !== comparable(fields[field]),
  );
}

export function planSync(options: {
  feed: FeedLaunch[];
  local: LocalLaunch[];
  timing: { liveHours: number; recapHours: number };
  siteOrigin: string;
  now: number;
}) {
  const { feed, local, timing, siteOrigin, now } = options;
  const create: SyncedFields[] = [];
  const update: {
    launch: LocalLaunch;
    fields: SyncedFields;
    changed: (keyof SyncedFields)[];
  }[] = [];
  const matched = new Set<string>();
  const feedIds = new Set(feed.map(({ id }) => id));

  for (const item of feed) {
    const fields = toFields(item, siteOrigin);
    const launch =
      local.find(({ externalId }) => externalId === item.id) ??
      local.find(
        ({ externalId, slug }) =>
          slug === item.slug && (!externalId || !feedIds.has(externalId)),
      );
    if (!launch) {
      create.push(fields);
      continue;
    }
    matched.add(launch.id);
    const changed = changedFields(launch, fields);
    if (changed.length > 0) update.push({ launch, fields, changed });
  }

  const absent = local.filter(({ id }) => !matched.has(id));
  return {
    create,
    update,
    // The feed also drops finished launches, which must keep their status.
    pause: absent.filter(
      ({ externalId, status, launchAt, recapHours }) =>
        externalId !== null &&
        status === "published" &&
        launchAt.getTime() +
          (timing.liveHours + (recapHours ?? timing.recapHours)) * HOUR_MS >
          now,
    ),
    /** Not managed by the feed yet, so a sync leaves them alone. */
    onlyLocal: absent.filter(({ externalId }) => externalId === null),
  };
}
