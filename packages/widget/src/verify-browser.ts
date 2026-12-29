import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { startFixtureServer } from "../../../tests/fixtures/widget-server";

interface PerfReport {
  cls: number;
  maxLongTaskMs: number;
  longTaskCount: number;
  requests: string[];
  pageErrors: string[];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted[mid] ?? 0;
}

async function installPerfObservers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as unknown as {
      __lcCls: number;
      __lcLongTasks: number[];
    };
    win.__lcCls = 0;
    win.__lcLongTasks = [];

    if (typeof PerformanceObserver !== "undefined") {
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & {
              value?: number;
              hadRecentInput?: boolean;
            };
            if (!shift.hadRecentInput && typeof shift.value === "number") {
              win.__lcCls += shift.value;
            }
          }
        }).observe({ type: "layout-shift", buffered: true });
      } catch {}

      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            win.__lcLongTasks.push(entry.duration);
          }
        }).observe({ type: "longtask", buffered: true });
      } catch {}
    }
  });
}

async function measureLateAsyncWidget(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  hostOrigin: string,
  apiOrigin: string,
  path: string,
  selector: string,
): Promise<PerfReport> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  const requests: string[] = [];
  const pageErrors: string[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await page.route("**/v1.js*", (route) => route.abort());
  await page.goto(`${hostOrigin}${path}`, { waitUntil: "load" });
  await page.unroute("**/v1.js*");
  await page.waitForTimeout(250);

  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.pathname !== "/favicon.ico") {
      requests.push(u.pathname);
    }
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const metrics = await page.evaluate(
    async ({ widgetOrigin, sel }) => {
      const longTasks: number[] = [];
      let cls = 0;

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          longTasks.push(entry.duration);
        }
      }).observe({ type: "longtask" });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            value?: number;
            hadRecentInput?: boolean;
          };
          if (!shift.hadRecentInput && typeof shift.value === "number") {
            cls += shift.value;
          }
        }
      }).observe({ type: "layout-shift" });

      await import(`${widgetOrigin}/v1.js`);

      await new Promise<void>((resolve, reject) => {
        const deadline = Date.now() + 10_000;
        const poll = () => {
          const el = document.querySelector(sel);
          if (el?.shadowRoot?.querySelector(".lc-card")) {
            resolve();
            return;
          }
          if (Date.now() > deadline) {
            reject(new Error(`Timeout waiting for ${sel}`));
            return;
          }
          setTimeout(poll, 20);
        };
        poll();
      });

      await new Promise((r) => setTimeout(r, 300));
      return {
        cls,
        maxLongTaskMs: longTasks.length > 0 ? Math.max(...longTasks) : 0,
        longTaskCount: longTasks.length,
      };
    },
    { widgetOrigin: apiOrigin, sel: selector },
  );

  await context.close();
  return { ...metrics, requests, pageErrors };
}

async function measureFullPage(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  hostOrigin: string,
  path: string,
  waitSelector: string | null,
): Promise<PerfReport> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  const requests: string[] = [];
  const pageErrors: string[] = [];

  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.pathname !== path && u.pathname !== "/favicon.ico") {
      requests.push(u.pathname);
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await installPerfObservers(page);
  await page.goto(`${hostOrigin}${path}`, { waitUntil: "networkidle" });

  if (waitSelector) {
    await page.waitForFunction(
      (sel) => {
        const el = document.querySelector(sel);
        return Boolean(el?.shadowRoot?.querySelector(".lc-card"));
      },
      waitSelector,
      { timeout: 10_000 },
    );
  }
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(() => {
    const win = window as unknown as {
      __lcCls: number;
      __lcLongTasks: number[];
    };
    const tasks = win.__lcLongTasks ?? [];
    return {
      cls: win.__lcCls ?? 0,
      maxLongTaskMs: tasks.length > 0 ? Math.max(...tasks) : 0,
      longTaskCount: tasks.length,
    };
  });

  await context.close();
  return { ...metrics, requests, pageErrors };
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runBenchmarkMedian(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  hostOrigin: string,
  apiOrigin: string,
  path: string,
  selector: string,
  runs = 3,
): Promise<PerfReport> {
  const samples: PerfReport[] = [];
  for (let i = 0; i < runs; i += 1) {
    samples.push(
      await measureLateAsyncWidget(
        browser,
        hostOrigin,
        apiOrigin,
        path,
        selector,
      ),
    );
  }
  const last = samples[samples.length - 1];
  return {
    cls: median(samples.map((s) => s.cls)),
    maxLongTaskMs: median(samples.map((s) => s.maxLongTaskMs)),
    longTaskCount: median(samples.map((s) => s.longTaskCount)),
    requests: last ? last.requests : [],
    pageErrors: samples.flatMap((s) => s.pageErrors),
  };
}

async function main() {
  const server = await startFixtureServer();
  const { origin: hostOrigin, apiOrigin } = server;
  assert(
    hostOrigin !== apiOrigin,
    `Expected distinct cross-origin ports, got ${hostOrigin} and ${apiOrigin}`,
  );
  console.log(
    `Cross-origin setup: host=${hostOrigin} | widget+API=${apiOrigin}`,
  );

  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
  });

  const shotsDir = join(tmpdir(), "launch-card-c3-screenshots");
  await mkdir(shotsDir, { recursive: true });

  try {
    console.log(
      "1. Verifying cross-origin plain.html (4 formats, states, countdown, next, dismiss)...",
    );
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await context.newPage();
      const errors: string[] = [];
      const apiRequests: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => {
        if (req.url().startsWith(apiOrigin)) apiRequests.push(req.url());
      });

      await page.goto(`${hostOrigin}/plain.html`, { waitUntil: "networkidle" });
      await page.waitForFunction(() => {
        const ids = [
          "card-vertical",
          "card-horizontal",
          "card-bar",
          "card-floating",
        ];
        return ids.every((id) =>
          Boolean(
            document.getElementById(id)?.shadowRoot?.querySelector(".lc-card"),
          ),
        );
      });

      assert(
        apiRequests.some((u) => u.includes("/v1.js")) &&
          apiRequests.some((u) => u.includes("/api/v1/placements/")),
        "widget must fetch script and placements from cross-origin API server",
      );

      const snapshot = await page.evaluate(() => {
        const read = (id: string) => {
          const sr = document.getElementById(id)?.shadowRoot;
          return {
            format:
              sr?.querySelector(".lc-root")?.getAttribute("data-format") ??
              null,
            phase:
              sr?.querySelector(".lc-root")?.getAttribute("data-phase") ?? null,
            name: sr?.querySelector(".lc-name")?.textContent ?? null,
            badge: sr?.querySelector(".lc-badge")?.textContent ?? null,
            countdown: sr?.querySelector(".lc-countdown")?.textContent ?? null,
            next: sr?.querySelector(".lc-next")?.textContent ?? null,
            hasClose: Boolean(sr?.querySelector(".lc-close")),
          };
        };
        return {
          vertical: read("card-vertical"),
          horizontal: read("card-horizontal"),
          bar: read("card-bar"),
          floating: read("card-floating"),
        };
      });

      assert(
        errors.length === 0,
        `plain.html page errors: ${errors.join(", ")}`,
      );
      assert(
        snapshot.vertical.format === "vertical" &&
          snapshot.vertical.phase === "teaser",
        "vertical teaser",
      );
      assert(Boolean(snapshot.vertical.countdown), "teaser shows countdown");
      assert(
        Boolean(snapshot.vertical.next?.includes("openhero")),
        "shows next line",
      );
      assert(
        snapshot.horizontal.format === "horizontal" &&
          snapshot.horizontal.phase === "live",
        "horizontal live",
      );
      assert(
        snapshot.bar.format === "bar" &&
          snapshot.bar.phase === "recap" &&
          snapshot.bar.hasClose,
        "bar recap",
      );
      assert(
        snapshot.floating.format === "floating" && snapshot.floating.hasClose,
        "floating live",
      );

      await page.screenshot({
        path: join(shotsDir, "formats-overview.png"),
        fullPage: true,
      });

      await page.evaluate(() => {
        const btn = document
          .getElementById("card-floating")
          ?.shadowRoot?.querySelector(".lc-close") as HTMLButtonElement | null;
        btn?.click();
      });
      const dismissedHidden = await page.evaluate(() =>
        document.getElementById("card-floating")?.hasAttribute("hidden"),
      );
      assert(dismissedHidden === true, "floating dismisses on click");
      await context.close();
      console.log("   PASS (cross-origin):", JSON.stringify(snapshot));
    }

    console.log("2. Verifying aggressive-css.html isolation...");
    {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${hostOrigin}/aggressive-css.html`, {
        waitUntil: "networkidle",
      });
      await page.waitForFunction(() =>
        Boolean(
          document
            .getElementById("card-vertical")
            ?.shadowRoot?.querySelector(".lc-root"),
        ),
      );

      const styles = await page.evaluate(() => {
        const vRoot = document
          .getElementById("card-vertical")
          ?.shadowRoot?.querySelector(".lc-root");
        const fRoot = document
          .getElementById("card-floating")
          ?.shadowRoot?.querySelector(".lc-root");
        const vStyle = vRoot ? getComputedStyle(vRoot) : null;
        const fStyle = fRoot ? getComputedStyle(fRoot) : null;
        return {
          fontSize: vStyle?.fontSize ?? null,
          letterSpacing: vStyle?.letterSpacing ?? null,
          textTransform: vStyle?.textTransform ?? null,
          floatingPosition: fStyle?.position ?? null,
        };
      });

      assert(
        errors.length === 0,
        `aggressive-css errors: ${errors.join(", ")}`,
      );
      assert(
        styles.fontSize === "14px",
        `expected 14px font-size, got ${styles.fontSize}`,
      );
      assert(
        styles.letterSpacing === "normal",
        `expected normal letter-spacing, got ${styles.letterSpacing}`,
      );
      assert(
        styles.textTransform === "none",
        `expected none text-transform, got ${styles.textTransform}`,
      );
      assert(
        styles.floatingPosition === "fixed",
        `expected fixed floating, got ${styles.floatingPosition}`,
      );
      await context.close();
      console.log("   PASS:", JSON.stringify(styles));
    }

    console.log(
      "3. Verifying react.html (React 19 StrictMode mount/lang/unmount)...",
    );
    {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors: string[] = [];
      let placementFetches = 0;
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => {
        if (req.url().includes("/api/v1/placements/")) placementFetches += 1;
      });

      await page.goto(`${hostOrigin}/react.html`, { waitUntil: "networkidle" });
      await page.waitForFunction(() =>
        Boolean(
          document
            .getElementById("react-card")
            ?.shadowRoot?.querySelector(".lc-tagline"),
        ),
      );

      const esTagline = await page.evaluate(
        () =>
          document
            .getElementById("react-card")
            ?.shadowRoot?.querySelector(".lc-tagline")?.textContent,
      );
      assert(
        esTagline === "Destila ideas largas en segundos",
        `expected ES tagline, got ${esTagline}`,
      );

      const fetchesBeforeLang = placementFetches;
      await page.click("#toggle-lang");
      const enTagline = await page.evaluate(
        () =>
          document
            .getElementById("react-card")
            ?.shadowRoot?.querySelector(".lc-tagline")?.textContent,
      );
      assert(
        enTagline === "Distill long ideas in seconds",
        `expected EN tagline, got ${enTagline}`,
      );
      assert(
        placementFetches === fetchesBeforeLang,
        "lang toggle must not re-fetch",
      );

      await page.click("#toggle-mount");
      const unmounted = await page.evaluate(
        () => document.getElementById("react-card") === null,
      );
      assert(unmounted, "React unmounted element");
      assert(errors.length === 0, `react.html errors: ${errors.join(", ")}`);
      await context.close();
      console.log(
        "   PASS: React 19 mount/lang-switch/unmount verified with 0 errors",
      );
    }

    console.log("4. Verifying double-load.html and resilience.html...");
    {
      const dup = await measureFullPage(
        browser,
        hostOrigin,
        "/double-load.html",
        "#card-dup",
      );
      assert(
        dup.pageErrors.length === 0,
        `double-load errors: ${dup.pageErrors.join(", ")}`,
      );

      const res = await measureFullPage(
        browser,
        hostOrigin,
        "/resilience.html",
        null,
      );
      assert(
        res.pageErrors.length === 0,
        `resilience errors: ${res.pageErrors.join(", ")}`,
      );
      console.log("   PASS: double-load & resilience 0 uncaught errors");
    }

    console.log(
      "4b. Verifying carousel.html (dots, keyboard, hover pause, reduced-motion)...",
    );
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${hostOrigin}/carousel.html`, {
        waitUntil: "networkidle",
      });
      await page.waitForFunction(() =>
        Boolean(
          document
            .getElementById("card-carousel")
            ?.shadowRoot?.querySelector(".lc-dot-btn"),
        ),
      );

      const initialState = await page.evaluate(() => {
        const sr = document.getElementById("card-carousel")?.shadowRoot;
        return {
          dots: sr?.querySelectorAll(".lc-dot-btn").length ?? 0,
          name: sr?.querySelector(".lc-name")?.textContent ?? null,
        };
      });
      assert(
        initialState.dots === 2,
        `expected 2 dots, got ${initialState.dots}`,
      );

      await page.evaluate(() => {
        const sr = document.getElementById("card-carousel")?.shadowRoot;
        const firstDot = sr?.querySelector(
          ".lc-dot-btn",
        ) as HTMLButtonElement | null;
        firstDot?.focus();
      });
      await page.keyboard.press("ArrowRight");
      const afterKeyName = await page.evaluate(
        () =>
          document
            .getElementById("card-carousel")
            ?.shadowRoot?.querySelector(".lc-name")?.textContent ?? null,
      );
      assert(
        afterKeyName !== initialState.name,
        "ArrowRight should switch carousel slide",
      );
      assert(errors.length === 0, `carousel errors: ${errors.join(", ")}`);
      await context.close();

      const reducedCtx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: "reduce",
      });
      const reducedPage = await reducedCtx.newPage();
      await reducedPage.goto(`${hostOrigin}/carousel.html`, {
        waitUntil: "networkidle",
      });
      await reducedPage.waitForFunction(() =>
        Boolean(
          document
            .getElementById("card-carousel")
            ?.shadowRoot?.querySelector(".lc-name"),
        ),
      );
      const beforeWait = await reducedPage.evaluate(
        () =>
          document
            .getElementById("card-carousel")
            ?.shadowRoot?.querySelector(".lc-name")?.textContent ?? null,
      );
      await reducedPage.waitForTimeout(2500);
      const afterWait = await reducedPage.evaluate(
        () =>
          document
            .getElementById("card-carousel")
            ?.shadowRoot?.querySelector(".lc-name")?.textContent ?? null,
      );
      assert(
        beforeWait === afterWait,
        "prefers-reduced-motion must prevent auto-advance",
      );
      await reducedCtx.close();
      console.log("   PASS: carousel dots, keyboard & reduced-motion verified");
    }

    console.log(
      "4c. Verifying themes.html (all 7 themes dark/light + agenda) and capturing screenshots...",
    );
    {
      const context = await browser.newContext({
        viewport: { width: 820, height: 1400 },
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${hostOrigin}/themes.html`, {
        waitUntil: "networkidle",
      });

      const shotIds = [
        "shot-mono-dark",
        "shot-mono-light",
        "shot-aurora-dark",
        "shot-aurora-light",
        "shot-glass-dark",
        "shot-glass-light",
        "shot-blueprint-dark",
        "shot-blueprint-light",
        "shot-pixel-dark",
        "shot-pixel-light",
        "shot-andes-dark",
        "shot-andes-light",
        "shot-holo-dark",
        "shot-holo-light",
        "shot-agenda-dark",
        "shot-agenda-andes",
      ];

      await page.waitForFunction((ids) => {
        return ids.every((id) => {
          const el = document
            .getElementById(id)
            ?.querySelector("crafter-launch");
          return Boolean(el?.shadowRoot?.querySelector(".lc-card"));
        });
      }, shotIds);

      for (const id of shotIds) {
        const container = page.locator(`#${id}`);
        await container.screenshot({
          path: join(shotsDir, `${id.replace("shot-", "")}.png`),
        });
      }
      await page.screenshot({
        path: join(shotsDir, "themes-grid.png"),
        fullPage: true,
      });

      const agendaRows = await page.evaluate(
        () =>
          document
            .getElementById("shot-agenda-dark")
            ?.querySelector("crafter-launch")
            ?.shadowRoot?.querySelectorAll(".lc-ag-row").length ?? 0,
      );
      assert(agendaRows === 3, `expected 3 agenda rows, got ${agendaRows}`);
      assert(errors.length === 0, `themes.html errors: ${errors.join(", ")}`);
      await context.close();
      console.log(`   PASS: captured 17 screenshots in ${shotsDir}`);
    }

    console.log(
      "4d. Verifying cross-origin sampled impression tracking (50% visible for 1s, once per load)...",
    );
    {
      server.clearReceivedEvents();
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await context.newPage();
      const errors: string[] = [];
      const consoleErrors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      await page.addInitScript(() => {
        Math.random = () => 0.01;
      });
      await page.goto(`${hostOrigin}/cls-floating.html`, {
        waitUntil: "networkidle",
      });
      await page.waitForFunction(() =>
        Boolean(
          document
            .getElementById("card-floating")
            ?.shadowRoot?.querySelector(".lc-card"),
        ),
      );
      await page.waitForTimeout(400);
      assert(
        server.getReceivedEvents().length === 0,
        "impression must not fire before 1s dwell",
      );
      await page.waitForTimeout(900);
      const events = server.getReceivedEvents();
      assert(
        events.length === 1,
        `expected 1 impression event, got ${events.length}`,
      );
      assert(
        events[0]?.key === "PetdexFloating04" &&
          events[0]?.launchId === "11111111-1111-4111-8111-111111111111",
        `unexpected impression payload: ${JSON.stringify(events[0])}`,
      );
      assert(
        errors.length === 0 && consoleErrors.length === 0,
        `impression errors: ${[...errors, ...consoleErrors].join(", ")}`,
      );
      await context.close();
      console.log(
        "   PASS: cross-origin impression verified:",
        JSON.stringify(events[0]),
      );
    }

    console.log(
      "5. Performance benchmarks with CDP 4x CPU throttling (Edge, cross-origin, median of 3 runs)...",
    );
    const floatingPerf = await runBenchmarkMedian(
      browser,
      hostOrigin,
      apiOrigin,
      "/cls-floating.html",
      "#card-floating",
      3,
    );
    const inlineReservedPerf = await runBenchmarkMedian(
      browser,
      hostOrigin,
      apiOrigin,
      "/cls-inline-reserved.html",
      "#card-vertical",
      3,
    );
    const inlineUnreservedPerf = await runBenchmarkMedian(
      browser,
      hostOrigin,
      apiOrigin,
      "/cls-inline-unreserved.html",
      "#card-vertical",
      3,
    );

    console.log("   Floating (4x CPU):         ", JSON.stringify(floatingPerf));
    console.log(
      "   Inline reserved (4x CPU):  ",
      JSON.stringify(inlineReservedPerf),
    );
    console.log(
      "   Inline unreserved (4x CPU):",
      JSON.stringify(inlineUnreservedPerf),
    );

    assert(
      floatingPerf.cls === 0,
      `floating CLS must be 0, got ${floatingPerf.cls}`,
    );
    assert(
      floatingPerf.maxLongTaskMs < 50,
      `floating long task >= 50ms: ${floatingPerf.maxLongTaskMs}`,
    );
    assert(
      inlineReservedPerf.cls < 0.1,
      `inline reserved CLS >= 0.1: ${inlineReservedPerf.cls}`,
    );
    assert(
      inlineReservedPerf.maxLongTaskMs < 50,
      `inline reserved long task >= 50ms: ${inlineReservedPerf.maxLongTaskMs}`,
    );
    assert(
      floatingPerf.requests.filter((r) => r.startsWith("/api/")).length === 1,
      "only 1 JSON request",
    );
    assert(
      floatingPerf.requests.filter((r) => r === "/v1.js").length === 1,
      "only 1 script request",
    );
    assert(
      !floatingPerf.requests.includes("/assets/cover.svg"),
      "floating with showCover=false must not request cover",
    );
    assert(
      !floatingPerf.requests.includes("/brand/icon-light.svg"),
      "dark mode must not request light brand logo",
    );

    console.log("ALL BROWSER CHECKS AND PERFORMANCE BUDGETS PASSED!");
  } finally {
    await browser.close();
    server.stop();
  }
}

await main();
