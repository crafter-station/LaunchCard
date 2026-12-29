import os from "node:os";
import { DEFAULT_CARD_STYLE, type PlacementPayload } from "@launch-card/core";
import { cacheStats } from "takumi-js";
import { renderPlacementCardPng } from "./render-card";

const DAY_MS = 24 * 3_600_000;
const SITE_ORIGIN = "https://launchcard.crafter.run";
const NOW = new Date(Date.UTC(2027, 1, 6, 12, 0));
const FEB_6 = Date.UTC(2027, 1, 6, 8, 1);
const FEB_7 = Date.UTC(2027, 1, 7, 8, 1);

const PAYLOAD: PlacementPayload = {
  version: 1,
  key: "CardBench0000001",
  locale: "es",
  style: { ...DEFAULT_CARD_STYLE, theme: "marble" },
  rotation: { mode: "carousel", intervalMs: 8000 },
  brand: {
    name: "Crafter Station",
    url: "https://crafter.run/",
    logoLightUrl: `${SITE_ORIGIN}/brand/icon-light.svg`,
    logoDarkUrl: `${SITE_ORIGIN}/brand/icon-dark.svg`,
  },
  launches: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      slug: "distilled",
      name: "Distilled",
      logoUrl: null,
      coverUrl: null,
      accentColor: "#f59e0b",
      priority: 2,
      teaserAt: FEB_6 - 3 * DAY_MS,
      launchAt: FEB_6,
      liveUntil: FEB_6 + DAY_MS,
      recapUntil: FEB_6 + 2 * DAY_MS,
      copy: {
        es: {
          tagline: "Resume artículos largos y podcasts en notas accionables.",
          description: null,
        },
        en: {
          tagline: "Turn long articles and podcasts into actionable notes.",
          description: null,
        },
      },
      href: `${SITE_ORIGIN}/go/CardBench0000001/distilled`,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      slug: "openhero",
      name: "openhero",
      logoUrl: null,
      coverUrl: null,
      accentColor: "#38bdf8",
      priority: 1,
      teaserAt: FEB_7 - 3 * DAY_MS,
      launchAt: FEB_7,
      liveUntil: FEB_7 + DAY_MS,
      recapUntil: FEB_7 + 2 * DAY_MS,
      copy: {
        es: {
          tagline: "Encuentra buenos issues open source.",
          description: null,
        },
        en: {
          tagline: "Match with great open source issues.",
          description: null,
        },
      },
      href: `${SITE_ORIGIN}/go/CardBench0000001/openhero`,
    },
  ],
};

async function main() {
  const rssStartMb = process.memoryUsage().rss / (1024 * 1024);

  const coldStart = Bun.nanoseconds();
  const samplePng = await renderPlacementCardPng({
    payload: PAYLOAD,
    siteOrigin: SITE_ORIGIN,
    locale: "es",
    now: NOW,
  });
  const coldMs = (Bun.nanoseconds() - coldStart) / 1_000_000;

  if (process.env.SAVE_SAMPLE_PATH) {
    await Bun.write(process.env.SAVE_SAMPLE_PATH, samplePng);
  }

  for (let i = 0; i < 10; i++) {
    await renderPlacementCardPng({
      payload: PAYLOAD,
      siteOrigin: SITE_ORIGIN,
      locale: i % 2 === 0 ? "es" : "en",
      now: NOW,
    });
  }

  const iterations = 60;
  const samples = new Float64Array(iterations);
  for (let i = 0; i < iterations; i++) {
    const t0 = Bun.nanoseconds();
    await renderPlacementCardPng({
      payload: PAYLOAD,
      siteOrigin: SITE_ORIGIN,
      locale: i % 2 === 0 ? "es" : "en",
      now: NOW,
    });
    samples[i] = (Bun.nanoseconds() - t0) / 1_000_000;
  }

  samples.sort();
  const meanMs = samples.reduce((acc, v) => acc + v, 0) / iterations;
  const p50Ms = samples[Math.floor(iterations * 0.5)] ?? 0;
  const p95Ms = samples[Math.floor(iterations * 0.95)] ?? 0;
  const p99Ms = samples[Math.floor(iterations * 0.99)] ?? 0;
  const rssEndMb = process.memoryUsage().rss / (1024 * 1024);

  const cpu = os.cpus()[0]?.model ?? "unknown";
  console.log(
    `Machine: ${os.platform()} ${os.arch()} | CPU: ${cpu} | Bun ${Bun.version}`,
  );
  console.log(
    `Cold render: ${coldMs.toFixed(2)} ms | PNG size: ${samplePng.byteLength} B`,
  );
  console.log(
    `Warm renders (${iterations} runs): mean=${meanMs.toFixed(2)} ms  p50=${p50Ms.toFixed(2)} ms  p95=${p95Ms.toFixed(2)} ms  p99=${p99Ms.toFixed(2)} ms  (budget p95 < 150 ms)`,
  );
  console.log(
    `RSS: start=${rssStartMb.toFixed(1)} MiB -> end=${rssEndMb.toFixed(1)} MiB`,
  );
  console.log("Takumi cacheStats:", JSON.stringify(cacheStats()));
}

await main();
