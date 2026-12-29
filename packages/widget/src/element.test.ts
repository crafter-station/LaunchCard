import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_CARD_STYLE,
  type LaunchPayload,
  type PlacementPayload,
} from "@launch-card/core";
import { Window } from "happy-dom";
import { REFRESH_TTL_MS } from "./carousel";
import { getClockDebugState } from "./clock";
import { clearDismissedMemory } from "./dismiss";
import { registerCrafterLaunch } from "./element";

let domWindow: Window;
let prevGlobals: Record<string, unknown> = {};

const VALID_KEY = "PetdexVertical01";

function makeLaunch(
  now: number,
  overrides: Partial<LaunchPayload> = {},
): LaunchPayload {
  return {
    id: "launch-1",
    slug: "distilled",
    name: "Distilled",
    logoUrl: null,
    coverUrl: null,
    accentColor: "#ff6154",
    priority: 1,
    teaserAt: now - 60_000,
    launchAt: now + 3_600_000,
    liveUntil: now + 90_000_000,
    recapUntil: now + 176_400_000,
    copy: {
      es: { tagline: "Lanzamiento ES", description: null },
      en: { tagline: "Launch EN", description: null },
    },
    href: "https://launchcard.crafter.run/go/petdex/distilled",
    ...overrides,
  };
}

function makePayload(
  overrides: Partial<PlacementPayload> = {},
  launches?: LaunchPayload[],
): PlacementPayload {
  const now = Date.now();
  return {
    version: 1,
    key: VALID_KEY,
    locale: "auto",
    style: { ...DEFAULT_CARD_STYLE, format: "vertical" },
    rotation: { mode: "carousel", intervalMs: 8000 },
    brand: null,
    launches: launches ?? [makeLaunch(now)],
    ...overrides,
  };
}

function wait(ms = 25): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(domWindow.document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
}

beforeEach(() => {
  clearDismissedMemory();
  domWindow = new Window({ url: "https://petdex.example/" });
  const keys = [
    "window",
    "document",
    "HTMLElement",
    "Element",
    "Node",
    "customElements",
    "navigator",
    "location",
    "sessionStorage",
    "CSSStyleSheet",
    "fetch",
  ] as const;

  prevGlobals = {};
  for (const key of keys) {
    prevGlobals[key] = Reflect.get(globalThis, key);
  }

  Object.assign(globalThis, {
    window: domWindow,
    document: domWindow.document,
    HTMLElement: domWindow.HTMLElement,
    Element: domWindow.Element,
    Node: domWindow.Node,
    customElements: domWindow.customElements,
    navigator: domWindow.navigator,
    location: domWindow.location,
    sessionStorage: domWindow.sessionStorage,
    CSSStyleSheet: domWindow.CSSStyleSheet,
  });
});

afterEach(async () => {
  await domWindow.happyDOM.close();
  for (const [key, value] of Object.entries(prevGlobals)) {
    Reflect.set(globalThis, key, value);
  }
});

describe("CrafterLaunchElement", () => {
  test("supports double registration without throwing", () => {
    const first = registerCrafterLaunch();
    expect(first).not.toBeNull();
    expect(() => registerCrafterLaunch()).not.toThrow();
    const registered = domWindow.customElements.get("crafter-launch");
    expect(registered !== undefined).toBe(true);
    expect(Object.is(registered, first)).toBe(true);
  });

  test("renders from API payload, updates lang without extra fetch, and cleans up on disconnect", async () => {
    registerCrafterLaunch();
    let fetchCount = 0;
    const payload = makePayload();

    globalThis.fetch = (async () => {
      fetchCount += 1;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const el = domWindow.document.createElement("crafter-launch");
    el.setAttribute("placement", VALID_KEY);
    el.setAttribute("lang", "es");
    domWindow.document.body.appendChild(el);

    await wait();

    expect(fetchCount).toBe(1);
    expect(el.hasAttribute("hidden")).toBe(false);
    expect(el.shadowRoot?.querySelector(".lc-name")?.textContent).toBe(
      "Distilled",
    );
    expect(el.shadowRoot?.querySelector(".lc-tagline")?.textContent).toBe(
      "Lanzamiento ES",
    );
    expect(getClockDebugState().subscriberCount).toBe(1);
    expect(getClockDebugState().running).toBe(true);

    el.setAttribute("lang", "en");
    expect(fetchCount).toBe(1);
    expect(el.shadowRoot?.querySelector(".lc-tagline")?.textContent).toBe(
      "Launch EN",
    );

    el.remove();
    expect(getClockDebugState()).toEqual({
      subscriberCount: 0,
      running: false,
      visibilityBound: false,
    });
  });

  test("hides silently on network failure or malformed JSON", async () => {
    registerCrafterLaunch();

    globalThis.fetch = (async () => {
      throw new Error("Network down");
    }) as unknown as typeof fetch;

    const el1 = domWindow.document.createElement("crafter-launch");
    el1.setAttribute("placement", VALID_KEY);
    domWindow.document.body.appendChild(el1);
    await wait();
    expect(el1.hasAttribute("hidden")).toBe(true);
    expect(el1.shadowRoot?.querySelector(".lc-root")).toBeNull();
    el1.remove();

    globalThis.fetch = (async () =>
      new Response("{invalid json", {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const el2 = domWindow.document.createElement("crafter-launch");
    el2.setAttribute("placement", VALID_KEY);
    domWindow.document.body.appendChild(el2);
    await wait();
    expect(el2.hasAttribute("hidden")).toBe(true);
    expect(el2.shadowRoot?.querySelector(".lc-root")).toBeNull();
    el2.remove();
  });

  test("appears automatically when teaserAt arrives while initially hidden", async () => {
    registerCrafterLaunch();
    const now = Date.now();
    const payload = makePayload({}, [
      makeLaunch(now, {
        teaserAt: now + 120,
        launchAt: now + 60_000,
        liveUntil: now + 120_000,
        recapUntil: now + 180_000,
      }),
    ]);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const el = domWindow.document.createElement("crafter-launch");
    el.setAttribute("placement", VALID_KEY);
    domWindow.document.body.appendChild(el);

    await wait(30);
    expect(el.hasAttribute("hidden")).toBe(true);

    await wait(160);
    expect(el.hasAttribute("hidden")).toBe(false);
    expect(el.shadowRoot?.querySelector(".lc-name")?.textContent).toBe(
      "Distilled",
    );
    el.remove();
  });

  test("reappears automatically when a dismissed launch ends and another launch starts", async () => {
    registerCrafterLaunch();
    const now = Date.now();
    const payload = makePayload(
      { style: { ...DEFAULT_CARD_STYLE, format: "floating" } },
      [
        makeLaunch(now, {
          id: "launch-1",
          slug: "distilled",
          name: "Distilled",
          teaserAt: now - 10_000,
          launchAt: now - 5_000,
          liveUntil: now + 120,
          recapUntil: now + 120,
        }),
        makeLaunch(now, {
          id: "launch-2",
          slug: "openhero",
          name: "openhero",
          teaserAt: now + 120,
          launchAt: now + 60_000,
          liveUntil: now + 120_000,
          recapUntil: now + 180_000,
        }),
      ],
    );

    globalThis.fetch = (async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const el = domWindow.document.createElement("crafter-launch");
    el.setAttribute("placement", VALID_KEY);
    domWindow.document.body.appendChild(el);
    await wait(30);

    const closeBtn = el.shadowRoot?.querySelector(
      ".lc-close",
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();
    closeBtn?.click();

    expect(el.hasAttribute("hidden")).toBe(true);
    expect(domWindow.sessionStorage.getItem(`lc:d:${VALID_KEY}:launch-1`)).toBe(
      "1",
    );

    await wait(160);
    expect(el.hasAttribute("hidden")).toBe(false);
    expect(el.shadowRoot?.querySelector(".lc-name")?.textContent).toBe(
      "openhero",
    );
    el.remove();
  });

  test("refreshes stale payload (>30 min) on visibility wake, skips while hidden, and keeps current card on refresh failure", async () => {
    registerCrafterLaunch();
    const baseNow = Date.now();
    let virtualNow = baseNow;
    const origNow = Date.now;
    Date.now = () => virtualNow;

    let fetchCount = 0;
    let mode: "initial" | "fail" | "updated" = "initial";

    const initialPayload = makePayload({}, [
      makeLaunch(baseNow, { name: "Distilled" }),
    ]);
    const updatedPayload = makePayload({}, [
      makeLaunch(baseNow, {
        id: "launch-2",
        slug: "openhero",
        name: "openhero",
        teaserAt: baseNow - 60_000,
        launchAt: baseNow + REFRESH_TTL_MS + 3_600_000,
        liveUntil: baseNow + REFRESH_TTL_MS + 90_000_000,
        recapUntil: baseNow + REFRESH_TTL_MS + 176_400_000,
      }),
    ]);

    globalThis.fetch = (async () => {
      fetchCount += 1;
      if (mode === "fail") {
        return new Response("Server error", { status: 500 });
      }
      const data = mode === "updated" ? updatedPayload : initialPayload;
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    try {
      const el = domWindow.document.createElement("crafter-launch");
      el.setAttribute("placement", VALID_KEY);
      domWindow.document.body.appendChild(el);
      await wait();

      expect(fetchCount).toBe(1);
      expect(el.shadowRoot?.querySelector(".lc-name")?.textContent).toBe(
        "Distilled",
      );

      setDocumentHidden(true);
      domWindow.document.dispatchEvent(new domWindow.Event("visibilitychange"));
      virtualNow = baseNow + REFRESH_TTL_MS + 5_000;
      await wait();
      expect(fetchCount).toBe(1);

      mode = "fail";
      setDocumentHidden(false);
      domWindow.document.dispatchEvent(new domWindow.Event("visibilitychange"));
      await wait();

      expect(fetchCount).toBe(2);
      expect(el.hasAttribute("hidden")).toBe(false);
      expect(el.shadowRoot?.querySelector(".lc-name")?.textContent).toBe(
        "Distilled",
      );

      mode = "updated";
      virtualNow += REFRESH_TTL_MS + 5_000;
      domWindow.document.dispatchEvent(new domWindow.Event("visibilitychange"));
      await wait();

      expect(fetchCount).toBe(3);
      expect(el.shadowRoot?.querySelector(".lc-name")?.textContent).toBe(
        "openhero",
      );
      el.remove();
    } finally {
      Date.now = origNow;
    }
  });

  test("rejects invalid placement keys without calling fetch", async () => {
    registerCrafterLaunch();
    let fetchCount = 0;

    globalThis.fetch = (async () => {
      fetchCount += 1;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    const el = domWindow.document.createElement("crafter-launch");
    el.setAttribute("placement", "../../secret");
    domWindow.document.body.appendChild(el);
    await wait();

    expect(fetchCount).toBe(0);
    expect(el.hasAttribute("hidden")).toBe(true);
    el.remove();
  });

  test("renders carousel dots, supports keyboard navigation, pauses on hover/focus, and respects prefers-reduced-motion", async () => {
    registerCrafterLaunch();
    const now = Date.now();
    const payload = makePayload(
      {
        style: { ...DEFAULT_CARD_STYLE, format: "vertical" },
        rotation: { mode: "carousel", intervalMs: 4000 },
      },
      [
        makeLaunch(now, {
          id: "l1",
          slug: "distilled",
          name: "Distilled",
          launchAt: now - 10_000,
          liveUntil: now + 3_600_000,
          recapUntil: now + 7_200_000,
        }),
        makeLaunch(now, {
          id: "l2",
          slug: "openhero",
          name: "openhero",
          launchAt: now - 10_000,
          liveUntil: now + 3_600_000,
          recapUntil: now + 7_200_000,
        }),
      ],
    );

    globalThis.fetch = (async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const origMatchMedia = domWindow.matchMedia.bind(domWindow);
    let reduced = false;
    domWindow.matchMedia = ((query: string) => {
      if (query === "(prefers-reduced-motion: reduce)") {
        return {
          matches: reduced,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        } as unknown as MediaQueryList;
      }
      return origMatchMedia(query);
    }) as typeof domWindow.matchMedia;

    const el = domWindow.document.createElement("crafter-launch");
    el.setAttribute("placement", VALID_KEY);
    domWindow.document.body.appendChild(el);
    await wait();

    const dots = el.shadowRoot?.querySelectorAll(".lc-dot-btn");
    expect(dots?.length).toBe(2);
    expect(getClockDebugState().running).toBe(true);

    const firstName = el.shadowRoot?.querySelector(".lc-name")?.textContent;
    const card = el.shadowRoot?.querySelector(".lc-card");
    card?.dispatchEvent(
      new domWindow.KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
      }),
    );
    const secondName = el.shadowRoot?.querySelector(".lc-name")?.textContent;
    expect(secondName).not.toBe(firstName);

    el.dispatchEvent(new domWindow.Event("pointerenter"));
    expect(getClockDebugState().running).toBe(false);

    el.dispatchEvent(new domWindow.Event("pointerleave"));
    expect(getClockDebugState().running).toBe(true);

    el.dispatchEvent(new domWindow.Event("focusin"));
    expect(getClockDebugState().running).toBe(false);

    el.dispatchEvent(new domWindow.Event("focusout"));
    expect(getClockDebugState().running).toBe(true);

    el.remove();

    reduced = true;
    const elReduced = domWindow.document.createElement("crafter-launch");
    elReduced.setAttribute("placement", VALID_KEY);
    domWindow.document.body.appendChild(elReduced);
    await wait();

    expect(elReduced.shadowRoot?.querySelectorAll(".lc-dot-btn").length).toBe(
      2,
    );
    expect(getClockDebugState().running).toBe(false);
    elReduced.remove();
  });
});
