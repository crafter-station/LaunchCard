import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
} from "@launch-card/core";
import { Window } from "happy-dom";
import { renderCard } from "./render";

let domWindow: Window;
let prevDocument: typeof globalThis.document | undefined;
let prevWindow: typeof globalThis.window | undefined;

function createLaunch(overrides: Partial<LaunchPayload> = {}): LaunchPayload {
  return {
    id: "l1",
    slug: "distilled",
    name: "Distilled",
    logoUrl: "https://launchcard.muelle.run/logo.png",
    coverUrl: "https://launchcard.muelle.run/cover.png",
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
    href: "https://launchcard.muelle.run/go/petdex/distilled",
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
      logoLightUrl: "https://launchcard.muelle.run/brand/icon-light.svg",
      logoDarkUrl: "https://launchcard.muelle.run/brand/icon-dark.svg",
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
      onDismiss: () => {},
      signal: controller.signal,
    });

    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.root.style.getPropertyValue("--lc-accent")).toBe("");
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
      "https://user:pass@launchcard.muelle.run/go/petdex",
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
});
