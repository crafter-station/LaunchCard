import { describe, expect, test } from "bun:test";
import {
  getClockDebugState,
  subscribeClock,
  updateClockState,
} from "./clock";

describe("shared clock", () => {
  test("starts a single shared timer only when an active visible subscriber needs ticks and cleans up completely", () => {
    const subA = {
      needsTick: false,
      visible: true,
      onTick: () => {},
      onWake: () => {},
    };
    const subB = {
      needsTick: true,
      visible: false,
      onTick: () => {},
      onWake: () => {},
    };

    const unsubA = subscribeClock(subA);
    const unsubB = subscribeClock(subB);
    expect(getClockDebugState().subscriberCount).toBe(2);
    expect(getClockDebugState().running).toBe(false);

    subB.visible = true;
    updateClockState();
    expect(getClockDebugState().running).toBe(true);

    subB.visible = false;
    updateClockState();
    expect(getClockDebugState().running).toBe(false);

    subA.needsTick = true;
    updateClockState();
    expect(getClockDebugState().running).toBe(true);

    unsubA();
    unsubB();
    expect(getClockDebugState()).toEqual({
      subscriberCount: 0,
      running: false,
      visibilityBound: false,
    });
  });
});

