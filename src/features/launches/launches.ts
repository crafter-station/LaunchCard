import { LOCALES, type Locale } from "@launch-card/core";
import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { launches, launchTranslations } from "@/lib/db/schema";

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
