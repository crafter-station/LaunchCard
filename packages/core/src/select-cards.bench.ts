import os from "node:os";
import {
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
  type RotationMode,
} from "./contract";
import { selectCards } from "./select-cards";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function buildMixed100(now: number, mode: RotationMode): PlacementPayload {
  const launches: LaunchPayload[] = [];
  for (let i = 0; i < 100; i++) {
    let launchAt: number;
    if (i < 35) {
      launchAt = now - (40 - i) * DAY_MS;
    } else if (i < 42) {
      launchAt = now - 30 * HOUR_MS + (i - 35) * HOUR_MS;
    } else if (i < 46) {
      launchAt = now - 4 * HOUR_MS + (i - 42) * 30 * 60_000;
    } else if (i < 55) {
      launchAt = now + (i - 45) * 6 * HOUR_MS;
    } else {
      launchAt = now + (i - 50) * DAY_MS;
    }
    launches.push({
      id: `launch-${i}`,
      slug: `product-${String(i).padStart(3, "0")}`,
      name: `Product ${i}`,
      logoUrl: null,
      coverUrl: null,
      accentColor: null,
      priority: i % 5,
      teaserAt: launchAt - 3 * DAY_MS,
      launchAt,
      liveUntil: launchAt + DAY_MS,
      recapUntil: launchAt + 2 * DAY_MS,
      copy: {
        es: { tagline: `Tagline ${i}`, description: null },
        en: { tagline: `Tagline ${i}`, description: null },
      },
      href: `https://launchcard.crafter.run/go/bench/product-${i}`,
    });
  }
  return {
    version: 1,
    key: "bench",
    locale: "auto",
    style: DEFAULT_CARD_STYLE,
    rotation: { mode, intervalMs: 8000 },
    brand: null,
    launches,
  };
}

function buildSimultaneousTeasers100(
  now: number,
  mode: RotationMode,
): PlacementPayload {
  const launches: LaunchPayload[] = [];
  for (let i = 0; i < 100; i++) {
    const launchAt = now + 12 * HOUR_MS + (i % 10) * 60_000;
    launches.push({
      id: `launch-${i}`,
      slug: `product-${String(i).padStart(3, "0")}`,
      name: `Product ${i}`,
      logoUrl: null,
      coverUrl: null,
      accentColor: null,
      priority: i % 7,
      teaserAt: now - 12 * HOUR_MS,
      launchAt,
      liveUntil: launchAt + DAY_MS,
      recapUntil: launchAt + 2 * DAY_MS,
      copy: {
        es: { tagline: `Tagline ${i}`, description: null },
        en: { tagline: `Tagline ${i}`, description: null },
      },
      href: `https://launchcard.crafter.run/go/bench/product-${i}`,
    });
  }
  return {
    version: 1,
    key: "bench",
    locale: "auto",
    style: DEFAULT_CARD_STYLE,
    rotation: { mode, intervalMs: 8000 },
    brand: null,
    launches,
  };
}

function runScenario(
  name: string,
  payload: PlacementPayload,
  now: number,
  iterations = 10_000,
) {
  for (let i = 0; i < 1_000; i++) {
    selectCards(payload, now + (i % 60_000));
  }

  const samples = new Float64Array(iterations);
  let checksum = 0;
  for (let i = 0; i < iterations; i++) {
    const t0 = Bun.nanoseconds();
    const res = selectCards(payload, now + (i % 60_000));
    const t1 = Bun.nanoseconds();
    samples[i] = (t1 - t0) / 1_000;
    checksum += res.current.length + (res.changesAt !== null ? 1 : 0);
  }

  samples.sort();
  let sum = 0;
  for (let i = 0; i < iterations; i++) {
    sum += samples[i] ?? 0;
  }
  const mean = sum / iterations;
  const p50 = samples[Math.floor(iterations * 0.5)] ?? 0;
  const p95 = samples[Math.floor(iterations * 0.95)] ?? 0;
  const p99 = samples[Math.floor(iterations * 0.99)] ?? 0;

  console.log(
    `${name.padEnd(36)} mean=${mean.toFixed(2)}us  p50=${p50.toFixed(2)}us  p95=${p95.toFixed(2)}us  p99=${p99.toFixed(2)}us  (chk=${checksum})`,
  );
}

const now = Date.UTC(2027, 1, 6, 12, 0);
const cpu = os.cpus()[0]?.model ?? "unknown";
console.log(
  `Machine: ${os.platform()} ${os.arch()} | CPU: ${cpu} | Bun ${Bun.version}`,
);

runScenario("mixed-100 carousel", buildMixed100(now, "carousel"), now);
runScenario("mixed-100 time_slots", buildMixed100(now, "time_slots"), now);
runScenario("mixed-100 priority", buildMixed100(now, "priority"), now);
runScenario(
  "simultaneous-100-teasers carousel",
  buildSimultaneousTeasers100(now, "carousel"),
  now,
);
runScenario(
  "simultaneous-100-teasers priority",
  buildSimultaneousTeasers100(now, "priority"),
  now,
);
