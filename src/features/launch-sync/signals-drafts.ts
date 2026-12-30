import { z } from "zod";
import { readBounded } from "@/features/media/read-bounded";

const LAUNCHES_URL = "https://api.crafter.run/v1/signals/launches";
const TIMEOUT_MS = 4_000;
const MAX_BYTES = 1024 * 1024;

const MISSING_LABELS: Record<string, string> = {
  name: "nombre",
  slug: "nombre en el enlace",
  targetDate: "fecha",
  taglineEs: "frase en español",
  websiteUrl: "web del producto",
};

const response = z.object({
  launches: z.array(
    z.object({
      slug: z.string().min(1),
      name: z.string().min(1),
      status: z.string(),
      dates: z.object({ launchAt: z.iso.datetime().nullable() }),
      media: z.object({
        logoUrl: z.url({ protocol: /^https$/ }).nullable(),
        accentColor: z
          .string()
          .regex(/^#[0-9a-f]{6}$/)
          .nullable(),
      }),
      copy: z.object({ taglineEs: z.string().nullable() }),
      missingForPublish: z.array(z.string()),
    }),
  ),
});

/** Products not published yet. Null when Signals cannot answer, which is not the same as none. */
export async function fetchSignalsDrafts(
  token: string,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  try {
    const answer = await request(LAUNCHES_URL, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const body = await readBounded(answer, MAX_BYTES);
    const { launches } = response.parse(
      JSON.parse(new TextDecoder().decode(body)),
    );
    return launches
      .filter(({ status }) => status === "draft" || status === "paused")
      .map(({ slug, name, status, dates, media, copy, missingForPublish }) => ({
        slug,
        name,
        status: status === "draft" ? "Borrador" : "En pausa",
        launchAt: dates.launchAt ? new Date(dates.launchAt) : null,
        logoUrl: media.logoUrl,
        accentColor: media.accentColor,
        tagline: copy.taglineEs,
        missing: missingForPublish.map(
          (field) => MISSING_LABELS[field] ?? field,
        ),
      }));
  } catch {
    // Drafts are private, so nothing from the answer is logged.
    console.error("Signals drafts could not be read");
    return null;
  }
}
