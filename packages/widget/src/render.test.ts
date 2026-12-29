import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
} from "@launch-card/core";
import { Window } from "happy-dom";
import { renderAgenda, renderCard } from "./render";

let domWindow: Window;
let prevDocument: typeof globalThis.document | undefined;
let prevWindow: typeof globalThis.window | undefined;

function createLaunch(overrides: Partial<LaunchPayload> = {}): LaunchPayload {
  return {
    id: "l1",
    slug: "distilled",
    name: "Distilled",
    logoUrl: "https://launchcard.crafter.run/logo.png",
    coverUrl: "https://launchcard.crafter.run/cover.png",
    accentColor: "#ff6154",
    priority: 1,
    teaserAt: 1_000,
    launchAt: 100_000,
    liveUntil: 200_000,
    recapUntil: 300_000,
    copy: {
      es: { tagline: "<img src=x onerror=alert(1)>", description: null },
      en: { tagline: "<b>Safe text</b>", description: null },
    },
    href: "https://launchcard.crafter.run/go/petdex/distilled",
    ...overrides,
  };
}

function createPayload(
  overrides: Partial<PlacementPayload> = {},
  launchOverrides: Partial<LaunchPayload> = {},
): { payload: PlacementPayload; launch: LaunchPayload } {
  const launch = createLaunch(launchOverrides);
  const payload: PlacementPayload = {
    version: 1,
    key: "petdex",
    locale: "auto",
    style: { ...DEFAULT_CARD_STYLE },
    rotation: { mode: "carousel", intervalMs: 8000 },
    brand: {
      name: "Crafter Station",
      url: "https://crafter.run",
      logoLightUrl: "https://launchcard.crafter.run/brand/icon-light.svg",
      logoDarkUrl: "https://launchcard.crafter.run/brand/icon-dark.svg",
    },
    launches: [launch],
    ...overrides,
  };
  return { payload, launch };
}

beforeEach(() => {
  domWindow = new Window();
  prevDocument = globalThis.document;
  prevWindow = globalThis.window;
  Object.assign(globalThis, {
    window: domWindow,
    document: domWindow.document,
  });
});

afterEach(async () => {
  await domWindow.happyDOM.close();
  Object.assign(globalThis, {
    window: prevWindow,
    document: prevDocument,
  });
});

describe("renderCard", () => {
  test("inserts malicious HTML payloads strictly via textContent and ignores invalid colors", () => {
    const { payload, launch } = createPayload(
      {
        style: {
          ...DEFAULT_CARD_STYLE,
          accentColor: "red; background:url(javascript:alert(1))",
        },
        brand: {
          name: "<img src=x onerror=alert(2)>",
          url: "https://crafter.run",
          logoLightUrl: "javascript:alert(3)",
          logoDarkUrl: "https://user:pass@evil.example/logo.svg",
        },
      },
      {
        name: "<img src=x onerror=alert(0)>",
        accentColor: "#fff",
        logoUrl: "javascript:alert(4)",
        coverUrl: "data:image/svg+xml,<svg onload=alert(5)>",
      },
    );
    const controller = new AbortController();

    const result = renderCard({
      payload,
      resolved: { launch, phase: "teaser" },
      next: createLaunch({ name: "<img src=x onerror=alert(6)>" }),
      locale: "es",
      now: 50_000,
      allowLocalhostHttp: false,
      activeAnim: "none",
      onDismiss: () => {},
      signal: controller.signal,
    });

    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.root.style.getPropertyValue("--lc-accent")).toBe("#fafafa");
    expect(result.root.querySelector(".lc-name")?.textContent).toBe(
      "<img src=x onerror=alert(0)>",
    );
    expect(result.root.querySelector(".lc-tagline")?.textContent).toBe(
      "<img src=x onerror=alert(1)>",
    );
    expect(result.root.querySelector(".lc-next")?.textContent).toContain(
      "<img src=x onerror=alert(6)>",
    );
    expect(result.root.querySelectorAll("img")).toHaveLength(0);
    expect(result.countdownEl).not.toBeNull();
    controller.abort();
  });

  test("returns null if href is javascript:, data:, or contains credentials", () => {
    for (const badHref of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://user:pass@launchcard.crafter.run/go/petdex",
    ]) {
      const { payload, launch } = createPayload({}, { href: badHref });
      const controller = new AbortController();
      const result = renderCard({
        payload,
        resolved: { launch, phase: "live" },
        next: null,
        locale: "en",
        now: 150_000,
        allowLocalhostHttp: false,
        activeAnim: "none",
        onDismiss: () => {},
        signal: controller.signal,
      });
      expect(result).toBeNull();
      controller.abort();
    }
  });

  test("omits cover image in bar format and renders close button", () => {
    const { payload, launch } = createPayload({
      style: { ...DEFAULT_CARD_STYLE, format: "bar", colorScheme: "light" },
    });
    const controller = new AbortController();

    const result = renderCard({
      payload,
      resolved: { launch, phase: "live" },
      next: null,
      locale: "es",
      now: 150_000,
      allowLocalhostHttp: false,
      activeAnim: "live",
      onDismiss: () => {},
      signal: controller.signal,
    });

    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.root.querySelector(".lc-cover")).toBeNull();
    expect(result.root.querySelector(".lc-close")).not.toBeNull();
    expect(result.countdownEl).toBeNull();
    controller.abort();
  });

  test("renders only dark or light brand logo based on scheme and sets lazy/async image attributes", () => {
    const { payload, launch } = createPayload({
      style: { ...DEFAULT_CARD_STYLE, format: "vertical", colorScheme: "dark" },
    });
    const controller = new AbortController();

    const result = renderCard({
      payload,
      resolved: { launch, phase: "recap" },
      next: createLaunch({
        id: "l2",
        slug: "openhero",
        name: "openhero",
        launchAt: 400_000,
      }),
      locale: "en",
      now: 250_000,
      allowLocalhostHttp: false,
      activeAnim: "none",
      onDismiss: () => {},
      signal: controller.signal,
    });

    expect(result).not.toBeNull();
    if (!result) return;
    const imgs = result.root.querySelectorAll("img");
    expect(imgs.length).toBe(3);
    for (const img of imgs) {
      expect(img.getAttribute("loading")).toBe("lazy");
      expect(img.getAttribute("decoding")).toBe("async");
      expect(Number(img.getAttribute("width"))).toBeGreaterThan(0);
      expect(Number(img.getAttribute("height"))).toBeGreaterThan(0);
    }
    const brandImg = result.root.querySelector(".lc-brand-logo");
    expect(brandImg?.getAttribute("src")).toContain("icon-dark.svg");
    expect(result.root.querySelector(".lc-next")?.textContent).toContain(
      "openhero",
    );
    controller.abort();
  });

  test("renders agenda format with chronological schedule, highlighted active item, and safe XSS escaping", () => {
    const first = createLaunch({
      id: "l1",
      slug: "distilled",
      name: "Distilled",
      launchAt: Date.UTC(2027, 1, 6, 8, 1),
      liveUntil: Date.UTC(2027, 1, 7, 8, 1),
      recapUntil: Date.UTC(2027, 1, 8, 8, 1),
    });
    const second = createLaunch({
      id: "l2",
      slug: "openhero",
      name: "<img src=x onerror=alert(9)>",
      logoUrl: null,
      accentColor: "#ffc107",
      launchAt: Date.UTC(2027, 1, 7, 8, 1),
      liveUntil: Date.UTC(2027, 1, 8, 8, 1),
      recapUntil: Date.UTC(2027, 1, 9, 8, 1),
    });
    const expired = createLaunch({
      id: "l0",
      slug: "old",
      name: "Expired",
      launchAt: Date.UTC(2027, 0, 1, 8, 1),
      liveUntil: Date.UTC(2027, 0, 2, 8, 1),
      recapUntil: Date.UTC(2027, 0, 3, 8, 1),
    });

    const { payload } = createPayload({
      style: {
        ...DEFAULT_CARD_STYLE,
        format: "agenda",
        theme: "andes",
        backdrop: "dots",
        borderEffect: "gradient",
      },
      launches: [second, expired, first],
    });
    const controller = new AbortController();
    const now = Date.UTC(2027, 1, 6, 12, 0);

    const result = renderAgenda({
      payload,
      selection: {
        current: [{ launch: first, phase: "live" }],
        next: second,
        changesAt: first.liveUntil,
      },
      locale: "es",
      now,
      allowLocalhostHttp: false,
      activeAnim: "live",
      signal: controller.signal,
    });

    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.root.dataset.format).toBe("agenda");
    expect(result.root.dataset.theme).toBe("andes");
    const rows = result.root.querySelectorAll(".lc-ag-row");
    expect(rows.length).toBe(2);
    expect(rows[0]?.getAttribute("data-active")).toBe("true");
    expect(rows[0]?.querySelector(".lc-ag-name")?.textContent).toBe(
      "Distilled",
    );
    expect(rows[1]?.querySelector(".lc-ag-name")?.textContent).toBe(
      "<img src=x onerror=alert(9)>",
    );
    expect(rows[1]?.querySelector("img")).toBeNull();
    const mono = rows[1]?.querySelector(".lc-ag-mono") as HTMLElement | null;
    expect(mono?.textContent).toBe("<");
    expect(mono?.getAttribute("aria-hidden")).toBe("true");
    expect(mono?.style.getPropertyValue("--lc-row-accent")).toBe("#ffc107");
    controller.abort();
  });

  test("renders theme ornaments (beam, backdrop, holo/spotlight fx layer)", () => {
    const { payload, launch } = createPayload({
      style: {
        ...DEFAULT_CARD_STYLE,
        theme: "holo",
        backdrop: "grid",
        borderEffect: "beam",
        cursorEffect: "spotlight",
      },
    });
    const controller = new AbortController();
    const result = renderCard({
      payload,
      resolved: { launch, phase: "live" },
      next: null,
      locale: "en",
      now: 150_000,
      allowLocalhostHttp: false,
      activeAnim: "cursor",
      onDismiss: () => {},
      signal: controller.signal,
    });

    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.root.dataset.theme).toBe("holo");
    expect(result.root.dataset.anim).toBe("cursor");
    expect(result.root.querySelector(".lc-beam")).not.toBeNull();
    expect(result.root.querySelector(".lc-bg")).not.toBeNull();
    expect(result.root.querySelector(".lc-fx")).not.toBeNull();
    controller.abort();
  });
});
