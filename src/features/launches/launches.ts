import { LOCALES, type Locale } from "@launch-card/core";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { isBackgroundUrl } from "@/features/media/backgrounds";
import { MEDIA_PATH } from "@/features/media/media-path";
import type { Database } from "@/lib/db/client";
import { launches, launchTranslations } from "@/lib/db/schema";
import { emptyToNull, httpsUrl, optionalInteger } from "@/lib/validation";
import { productHuntLaunchAt } from "./launch-date";

const tagline = emptyToNull(z.string().trim().max(120));
const mediaPath = emptyToNull(z.string().regex(MEDIA_PATH, "Imagen no válida"));
const productHuntUrl = httpsUrl.refine((value) => {
  const host = URL.parse(value)?.hostname;
  return host === "producthunt.com" || host === "www.producthunt.com";
}, "Debe ser una dirección de producthunt.com");

export const launchInput = z.object({
  name: z.string().trim().min(1, "Escribe el nombre").max(60),
  slug: z
    .string()
    .trim()
    .max(60)
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      "El nombre en el enlace solo admite minúsculas, números y guiones",
    ),
  launchDay: z.iso.date("Elige una fecha").transform(productHuntLaunchAt),
  websiteUrl: emptyToNull(httpsUrl),
  teaserUrl: emptyToNull(httpsUrl),
  productHuntUrl: emptyToNull(productHuntUrl),
  accentColor: emptyToNull(
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^#[0-9a-f]{6}$/, "Usa un color como #ffc107"),
  ),
  logoUrl: mediaPath,
  coverUrl: emptyToNull(
    z
      .string()
      .refine(
        (value) => MEDIA_PATH.test(value) || isBackgroundUrl(value),
        "Imagen no válida",
      ),
  ),
  teaserDays: optionalInteger(0, 60),
  recapHours: optionalInteger(0, 720),
  priority: z.coerce.number().int().min(0).max(100).default(0),
  taglineEs: tagline,
  taglineEn: tagline,
});

export type LaunchInput = z.output<typeof launchInput>;
export type LaunchStatus = (typeof launches.$inferSelect)["status"];

export class LaunchError extends Error {}

export async function listLaunches(db: Database) {
  const [rows, translations] = await Promise.all([
    db.query.launches.findMany({
      orderBy: [asc(launches.launchAt), asc(launches.slug)],
    }),
    db.select().from(launchTranslations),
  ]);
  const taglines = new Map(
    translations.map(({ launchId, locale, tagline }) => [
      `${launchId}:${locale}`,
      tagline,
    ]),
  );
  return rows.map((launch) => ({
    ...launch,
    taglineEs: taglines.get(`${launch.id}:es`) ?? null,
    taglineEn: taglines.get(`${launch.id}:en`) ?? null,
  }));
}

export async function getLaunch(db: Database, id: string) {
  const [launch, translations] = await Promise.all([
    db.query.launches.findFirst({ where: eq(launches.id, id) }),
    db
      .select()
      .from(launchTranslations)
      .where(eq(launchTranslations.launchId, id)),
  ]);
  if (!launch) return null;
  const taglineFor = (locale: "es" | "en") =>
    translations.find((row) => row.locale === locale)?.tagline ?? null;
  return {
    ...launch,
    taglineEs: taglineFor("es"),
    taglineEn: taglineFor("en"),
  };
}

export function missingForPublish(launch: {
  taglineEs: string | null;
  websiteUrl: string | null;
  teaserUrl: string | null;
  productHuntUrl: string | null;
}) {
  const missing: string[] = [];
  if (!launch.taglineEs) missing.push("frase en español");
  if (!launch.websiteUrl && !(launch.teaserUrl && launch.productHuntUrl)) {
    missing.push("web del producto");
  }
  return missing;
}

export async function saveTaglines(
  db: Database,
  launchId: string,
  taglines: Record<Locale, string | null>,
) {
  for (const [locale, text] of LOCALES.map(
    (locale) => [locale, taglines[locale]] as const,
  )) {
    if (text) {
      await db
        .insert(launchTranslations)
        .values({ launchId, locale, tagline: text })
        .onConflictDoUpdate({
          target: [launchTranslations.launchId, launchTranslations.locale],
          set: { tagline: text },
        });
    } else {
      await db
        .delete(launchTranslations)
        .where(
          and(
            eq(launchTranslations.launchId, launchId),
            eq(launchTranslations.locale, locale),
          ),
        );
    }
  }
}

export async function saveLaunch(
  db: Database,
  id: string | null,
  { taglineEs, taglineEn, launchDay, ...input }: LaunchInput,
  actor: string,
) {
  const sameSlug = await db.query.launches.findFirst({
    columns: { id: true },
    where: eq(launches.slug, input.slug),
  });
  if (sameSlug && sameSlug.id !== id) {
    throw new LaunchError(
      "Ya existe un lanzamiento con ese nombre en el enlace.",
    );
  }

  const values = { ...input, launchAt: launchDay };
  let launchId = id;
  if (launchId) {
    const current = await db.query.launches.findFirst({
      columns: { status: true },
      where: eq(launches.id, launchId),
    });
    if (!current) throw new LaunchError("El lanzamiento ya no existe.");
    if (
      current.status === "published" &&
      missingForPublish({ ...input, taglineEs }).length > 0
    ) {
      throw new LaunchError(
        "Está publicado: pásalo a pausa antes de quitar datos obligatorios.",
      );
    }
    await db.update(launches).set(values).where(eq(launches.id, launchId));
  } else {
    const [created] = await db
      .insert(launches)
      .values({ ...values, createdBy: actor })
      .returning({ id: launches.id });
    if (!created) throw new Error("Launch insert returned no row");
    launchId = created.id;
  }

  await saveTaglines(db, launchId, { es: taglineEs, en: taglineEn });
  return launchId;
}

export async function deleteLaunch(db: Database, id: string) {
  const deleted = await db
    .delete(launches)
    .where(eq(launches.id, id))
    .returning({ id: launches.id });
  if (deleted.length === 0) throw new LaunchError("El producto ya no existe.");
}

export async function setLaunchStatus(
  db: Database,
  id: string,
  status: LaunchStatus,
) {
  const launch = await getLaunch(db, id);
  if (!launch) throw new LaunchError("El lanzamiento ya no existe.");
  if (status === "published") {
    const missing = missingForPublish(launch);
    if (missing.length > 0) {
      throw new LaunchError(`Falta completar: ${missing.join(", ")}.`);
    }
  }
  await db.update(launches).set({ status }).where(eq(launches.id, id));
}
