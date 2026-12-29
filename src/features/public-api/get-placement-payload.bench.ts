import os from "node:os";
import { PGlite } from "@electric-sql/pglite";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/lib/db/schema";
import { getPlacementPayload } from "./get-placement-payload";

const DAY_MS = 24 * 3_600_000;
const ORIGIN = "https://launchcard.crafter.run";

const REALISTIC_LAUNCHES = [
  {
    slug: "distilled",
    name: "Distilled",
    es: "Resume artículos largos y podcasts en notas accionables.",
    en: "Turn long articles and podcasts into actionable study notes.",
  },
  {
    slug: "openhero",
    name: "openhero",
    es: "Encuentra buenos issues open source según tu stack real.",
    en: "Match with high-impact open source issues tailored to your stack.",
  },
  {
    slug: "maca",
    name: "Maca",
    es: "Atajos inteligentes y portapapeles semántico para macOS.",
    en: "Smart shortcuts and semantic clipboard history for macOS.",
  },
  {
    slug: "mdverse",
    name: "Mdverse",
    es: "Publica documentación viva desde Markdown con previews reales.",
    en: "Ship living documentation from Markdown with interactive previews.",
  },
  {
    slug: "makeables",
    name: "Makeables",
    es: "Directorio curado de kits y plantillas listas para lanzar.",
    en: "Curated directory of launch-ready starter kits and templates.",
  },
  {
    slug: "hoja",
    name: "Hoja",
    es: "Hojas de cálculo colaborativas con fórmulas tipadas en local.",
    en: "Local-first collaborative spreadsheets with typed formulas.",
  },
  {
    slug: "gpt-chain",
    name: "GPT Chain",
    es: "Orquesta cadenas reproducibles de prompts con trazas y costos.",
    en: "Orchestrate reproducible prompt chains with traces and cost limits.",
  },
  {
    slug: "petdex",
    name: "Petdex",
    es: "Pasaporte digital de salud y vacunas para tus mascotas.",
    en: "Digital health passport and vaccine tracker for your pets.",
  },
  {
    slug: "muelle",
    name: "Muelle",
    es: "Lanzador ligero y dock productivo para Windows en Rust.",
    en: "Lightweight launcher and productive dock for Windows built in Rust.",
  },
  {
    slug: "tambo",
    name: "Tambo",
    es: "Tablero de métricas de comunidad sin cookies ni rastreo.",
    en: "Community metrics dashboard with zero cookies or visitor tracking.",
  },
];

async function main() {
  const client = new PGlite();
  let queryCount = 0;
  const origQuery = client.query.bind(client);
  client.query = ((...args: Parameters<typeof client.query>) => {
    queryCount += 1;
    return origQuery(...args);
  }) as typeof client.query;

  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "drizzle" });

  const BENCH_KEY = "PetdexBench00001";
  const BENCH_NOW = new Date(Date.UTC(2027, 1, 5, 12, 0));

  await db.insert(schema.placements).values({
    publicKey: BENCH_KEY,
    name: "Petdex",
    style: DEFAULT_CARD_STYLE,
  });

  const base = Date.UTC(2027, 1, 6, 8, 1);
  for (let i = 0; i < REALISTIC_LAUNCHES.length; i++) {
    const item = REALISTIC_LAUNCHES[i];
    if (!item) continue;
    const [inserted] = await db
      .insert(schema.launches)
      .values({
        slug: item.slug,
        name: item.name,
        logoUrl: `https://blob.vercel-storage.com/launches/${item.slug}-logo.webp`,
        coverUrl: `https://blob.vercel-storage.com/launches/${item.slug}-cover.webp`,
        accentColor: "#f59e0b",
        launchAt: new Date(base + i * 2 * DAY_MS),
        priority: i % 3,
        status: "published",
      })
      .returning();
    if (inserted) {
      await db.insert(schema.launchTranslations).values([
        {
          launchId: inserted.id,
          locale: "es",
          tagline: item.es,
          description: null,
        },
        {
          launchId: inserted.id,
          locale: "en",
          tagline: item.en,
          description: null,
        },
      ]);
    }
  }

  queryCount = 0;
  const payload = await getPlacementPayload(db, BENCH_KEY, ORIGIN, BENCH_NOW);
  const queriesForOneRequest = queryCount;
  const json = JSON.stringify(payload);
  const rawBytes = new TextEncoder().encode(json).byteLength;
  const gzipBytes = Bun.gzipSync(new TextEncoder().encode(json)).byteLength;

  for (let i = 0; i < 50; i++) {
    await getPlacementPayload(db, BENCH_KEY, ORIGIN, BENCH_NOW);
  }

  const iterations = 200;
  const samples = new Float64Array(iterations);
  for (let i = 0; i < iterations; i++) {
    const t0 = Bun.nanoseconds();
    await getPlacementPayload(db, BENCH_KEY, ORIGIN, BENCH_NOW);
    const t1 = Bun.nanoseconds();
    samples[i] = (t1 - t0) / 1_000_000;
  }
  samples.sort();
  const meanMs = samples.reduce((acc, v) => acc + v, 0) / iterations;
  const p95Ms = samples[Math.floor(iterations * 0.95)] ?? 0;

  const cpu = os.cpus()[0]?.model ?? "unknown";
  console.log(
    `Machine: ${os.platform()} ${os.arch()} | CPU: ${cpu} | Bun ${Bun.version}`,
  );
  console.log(`SQL queries per uncached request: ${queriesForOneRequest}`);
  console.log(
    `10-launch JSON size: raw=${rawBytes} B, gzip=${gzipBytes} B (budget <= 4096 B)`,
  );
  console.log(
    `PGlite query latency (${iterations} runs): mean=${meanMs.toFixed(2)} ms, p95=${p95Ms.toFixed(2)} ms`,
  );

  await client.close();
}

await main();
