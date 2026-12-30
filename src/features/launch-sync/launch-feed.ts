import { z } from "zod";
import { readBounded } from "@/features/media/read-bounded";
import { httpsUrl } from "@/lib/validation";

const FEED_URL = "https://api.crafter.run/v1/launches/public";
const TIMEOUT_MS = 5_000;
const MAX_FEED_BYTES = 512 * 1024;

const url = httpsUrl.nullable();
const instant = z.iso.datetime().transform((value) => new Date(value));
const copy = z.object({
  tagline: z.string().trim().min(1),
  description: z.string().nullable(),
});

const feedLaunch = z.object({
  id: z.string().regex(/^lch_[0-9a-z]+$/),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().trim().min(1),
  logoUrl: url,
  coverUrl: url,
  accentColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/)
    .nullable(),
  websiteUrl: url,
  teaserUrl: url,
  productHuntUrl: url,
  launchAt: instant,
  eventAt: instant.nullable(),
  eventUrl: url,
  teaserDays: z.number().int().min(0).max(60).nullable(),
  recapHours: z.number().int().min(0).max(720).nullable(),
  priority: z.number().int(),
  copy: z.object({ es: copy, en: copy.nullable() }),
});

const isUnique = (values: string[]) => new Set(values).size === values.length;

const launchFeed = z.object({
  schemaVersion: z.literal(1),
  launches: z
    .array(feedLaunch)
    .refine(
      (items) =>
        isUnique(items.map(({ id }) => id)) &&
        isUnique(items.map(({ slug }) => slug)),
      "Launches must have unique ids and slugs",
    ),
});

export type FeedLaunch = z.output<typeof feedLaunch>;

/** Fails as a whole: a partial feed would look like launches had been withdrawn. */
export async function fetchLaunchFeed(
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<FeedLaunch[]> {
  const response = await request(FEED_URL, {
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Launch feed answered ${response.status}`);
  const body = await readBounded(response, MAX_FEED_BYTES);
  return launchFeed.parse(JSON.parse(new TextDecoder().decode(body))).launches;
}
