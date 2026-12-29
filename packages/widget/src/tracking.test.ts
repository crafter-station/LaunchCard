import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { ImpressionEvent } from "@launch-card/core";
import { Window } from "happy-dom";
import {
  isValidImpressionEvent,
  observeImpression,
  resetTrackedImpressions,
  sendImpression,
} from "./tracking";

const VALID_KEY = "PetdexVertical01";
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";

let domWindow: Window;
let prevGlobals: Record<string, unknown> = {};

type ObserverCallback = (entries: IntersectionObserverEntry[]) => void;

class MockIntersectionObserver {
  static lastCallback: ObserverCallback | null = null;
  static disconnectedCount = 0;

  constructor(cb: ObserverCallback) {
    MockIntersectionObserver.lastCallback = cb;
  }

  observe(): void {}

  disconnect(): void {
    MockIntersectionObserver.disconnectedCount += 1;
  }

  static emit(isIntersecting: boolean, intersectionRatio: number): void {
    MockIntersectionObserver.lastCallback?.([
      {
        isIntersecting,
        intersectionRatio,
      } as IntersectionObserverEntry,
    ]);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

beforeEach(() => {
  resetTrackedImpressions();
  MockIntersectionObserver.lastCallback = null;
  MockIntersectionObserver.disconnectedCount = 0;
  domWindow = new Window({ url: "https://petdex.example/" });

  prevGlobals = {
    document: globalThis.document,
    IntersectionObserver: globalThis.IntersectionObserver,
    fetch: globalThis.fetch,
  };

  Object.assign(globalThis, {
    document: domWindow.document,
    IntersectionObserver: MockIntersectionObserver,
  });
});

afterEach(async () => {
  await domWindow.happyDOM.close();
  Object.assign(globalThis, prevGlobals);
});

describe("impression tracking", () => {
  test("validates placement key and launch UUID strictly", () => {
    expect(
      isValidImpressionEvent({ key: VALID_KEY, launchId: VALID_UUID }),
    ).toBe(true);
    expect(
      isValidImpressionEvent({ key: "../bad", launchId: VALID_UUID }),
    ).toBe(false);
    expect(
      isValidImpressionEvent({ key: VALID_KEY, launchId: "not-a-uuid" }),
    ).toBe(false);
  });

  test("sends application/json POST with keepalive and credentials omit", () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({ url: String(url), init });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    const ok = sendImpression("https://launchcard.crafter.run", {
      key: VALID_KEY,
      launchId: VALID_UUID,
    });
    expect(ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://launchcard.crafter.run/api/v1/events");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(calls[0]?.init?.keepalive).toBe(true);
    expect(calls[0]?.init?.credentials).toBe("omit");
    expect(calls[0]?.init?.body).toBe(
      JSON.stringify({ key: VALID_KEY, launchId: VALID_UUID }),
    );
  });

  test("fires only after 50% visible for dwellMs, once per page load, and respects 10% sampling", async () => {
    const sent: ImpressionEvent[] = [];
    const target = domWindow.document.createElement(
      "div",
    ) as unknown as Element;

    const stopNotSampled = observeImpression({
      origin: "https://launchcard.crafter.run",
      key: VALID_KEY,
      launchId: VALID_UUID,
      target,
      dwellMs: 40,
      random: () => 0.5,
      send: (_origin, ev) => {
        sent.push(ev);
        return true;
      },
    });
    MockIntersectionObserver.emit(true, 0.8);
    await wait(60);
    expect(sent).toHaveLength(0);
    stopNotSampled();

    resetTrackedImpressions();

    const stopSampled = observeImpression({
      origin: "https://launchcard.crafter.run",
      key: VALID_KEY,
      launchId: VALID_UUID,
      target,
      dwellMs: 50,
      random: () => 0.05,
      send: (_origin, ev) => {
        sent.push(ev);
        return true;
      },
    });

    MockIntersectionObserver.emit(true, 0.3);
    await wait(70);
    expect(sent).toHaveLength(0);

    MockIntersectionObserver.emit(true, 0.6);
    await wait(20);
    MockIntersectionObserver.emit(false, 0);
    await wait(50);
    expect(sent).toHaveLength(0);

    MockIntersectionObserver.emit(true, 0.75);
    await wait(70);
    expect(sent).toEqual([{ key: VALID_KEY, launchId: VALID_UUID }]);
    expect(MockIntersectionObserver.disconnectedCount).toBe(1);

    const stopDuplicate = observeImpression({
      origin: "https://launchcard.crafter.run",
      key: VALID_KEY,
      launchId: VALID_UUID,
      target,
      dwellMs: 20,
      random: () => 0.01,
      send: (_origin, ev) => {
        sent.push(ev);
        return true;
      },
    });
    await wait(40);
    expect(sent).toHaveLength(1);
    stopSampled();
    stopDuplicate();
  });

  test("cancels pending dwell timer cleanly on disconnect", async () => {
    const sent: ImpressionEvent[] = [];
    const target = domWindow.document.createElement(
      "div",
    ) as unknown as Element;

    const stop = observeImpression({
      origin: "https://launchcard.crafter.run",
      key: VALID_KEY,
      launchId: VALID_UUID,
      target,
      dwellMs: 60,
      random: () => 0.01,
      send: (_origin, ev) => {
        sent.push(ev);
        return true;
      },
    });

    MockIntersectionObserver.emit(true, 1);
    await wait(20);
    stop();
    await wait(70);
    expect(sent).toHaveLength(0);
    expect(MockIntersectionObserver.disconnectedCount).toBe(1);
  });
});
